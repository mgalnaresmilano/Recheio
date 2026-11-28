/**
 * @description Cardex: quando uma proposta Recheio é aceite, cria o contrato com os preços
 *              líquidos (ContractItemPrice, como o flow RLM_CreateContractFromQuote com Net Unit
 *              Price), data-o com a vigência da proposta, ativa-o e simula o envio das condições
 *              para SAP/POS (Pendente, Enviado, Confirmado).
 */
public with sharing class RecheioCardexService {
    @TestVisible
    private static final Integer ATRASO_SAP_MINUTOS = 1;
    private static final String ENVIADO = 'Enviado';
    private static final String CONFIRMADO = 'Confirmado';

    /** @description Contrato devolvido em vez de chamar createContract (só em testes). */
    @TestVisible
    private static Id contratoSimulado;

    /** @description Erro ao criar o Cardex. */
    public class RecheioCardexException extends Exception {}

    /**
     * @description Ponto de entrada do flow Recheio_Gerar_Cardex: põe em fila a criação do
     *              Cardex de cada proposta aceite, fora da transação que a aceitou.
     * @param quoteIds propostas aceites
     */
    @InvocableMethod(label='Recheio · Gerar Cardex da proposta aceite' category='Recheio'
        description='Cria e ativa o contrato Cardex com os preços líquidos da proposta e simula o envio para SAP/POS.')
    public static void gerarCardex(List<Id> quoteIds) {
        for (Id quoteId : new Set<Id>(quoteIds)) {
            System.enqueueJob(new GerarCardex(quoteId));
        }
    }

    /**
     * @description Cria, data e ativa o Cardex da proposta e liga-o à proposta, à conta e aos
     *              restaurantes do grupo. Idempotente: não faz nada se a proposta já tem contrato.
     * @param quoteId proposta aceite
     * @return Id do contrato criado, ou nulo se já existia
     */
    public static Id criarCardex(Id quoteId) {
        Quote q = [
            SELECT Id, ContractId, AccountId, Account.Name, OpportunityId, TotalPrice, Recheio_Canal__c, Recheio_Modelo_Documento__c,
                   Recheio_Vigencia_Inicio__c, Recheio_Vigencia_Fim__c
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
        if (q.ContractId != null || ![SELECT Id FROM Contract WHERE SourceQuoteId = :quoteId LIMIT 1].isEmpty()) {
            return null;
        }
        Date inicio = q.Recheio_Vigencia_Inicio__c != null ? q.Recheio_Vigencia_Inicio__c : Date.today();
        Date fim = q.Recheio_Vigencia_Fim__c != null ? q.Recheio_Vigencia_Fim__c : inicio.addYears(1).addDays(-1);

        Id contratoId = criarContrato(q.Id);
        update new Contract(Id = contratoId, SourceQuoteId = q.Id, SourceOpportunityId = q.OpportunityId);

        // createContract começa o contrato hoje e a plataforma não deixa adiar o início de um
        // contrato com ContractItemPrice: os preços saem, o contrato muda de datas e voltam a entrar.
        List<ContractItemPrice> originais = Database.query(
            'SELECT ' + String.join(camposPreco(), ', ') + ' FROM ContractItemPrice WHERE ContractId = :contratoId'
        );
        List<ContractItemPrice> precos = new List<ContractItemPrice>();
        for (ContractItemPrice cip : originais) {
            ContractItemPrice novo = cip.clone(false, true, false, false);
            novo.StartDate = Datetime.newInstanceGmt(inicio.year(), inicio.month(), inicio.day(), 0, 0, 0);
            novo.EndDate = Datetime.newInstanceGmt(fim.year(), fim.month(), fim.day(), 23, 59, 59);
            precos.add(novo);
        }
        delete originais;
        update new Contract(
            Id = contratoId,
            Name = nomeCardex(inicio, q.Account.Name),
            StartDate = inicio,
            ContractTerm = Math.max(1, inicio.monthsBetween(fim.addDays(1))),
            Recheio_Insignia__c = insignia(q),
            Recheio_N_Artigos__c = precos.size(),
            Recheio_Valor_Anual__c = q.TotalPrice,
            Recheio_Estado_SAP__c = 'Pendente'
        );
        insert precos;
        update new Contract(Id = contratoId, Status = 'Activated');
        update new Quote(Id = q.Id, ContractId = contratoId, Recheio_Estado_SAP__c = 'Pendente');

        List<Account> contas = new List<Account>();
        for (Account a : [SELECT Id FROM Account WHERE Id = :q.AccountId OR ParentId = :q.AccountId]) {
            contas.add(new Account(Id = a.Id, Recheio_Cardex_Vigente__c = contratoId, Recheio_Fim_Cardex__c = fim));
        }
        update contas;
        return contratoId;
    }

    /**
     * @description Avança o estado SAP/POS do contrato e das propostas ligadas. Ao confirmar,
     *              atribui a referência do acordo de condições no SAP.
     * @param contratoId contrato
     * @param estado Enviado ou Confirmado
     */
    public static void marcarSap(Id contratoId, String estado) {
        Contract c = [SELECT Id, ContractNumber FROM Contract WHERE Id = :contratoId LIMIT 1];
        c.Recheio_Estado_SAP__c = estado;
        if (estado == ENVIADO) {
            c.Recheio_Envio_SAP__c = System.now();
        } else if (estado == CONFIRMADO) {
            c.Recheio_Referencia_SAP__c = referenciaSap(c.ContractNumber);
        }
        update c;
        List<Quote> propostas = [SELECT Id FROM Quote WHERE ContractId = :contratoId];
        for (Quote q : propostas) {
            q.Recheio_Estado_SAP__c = estado;
        }
        update propostas;
    }

    /**
     * @description Referência simulada do acordo de condições SAP (série 46).
     * @param numeroContrato ContractNumber
     * @return referência com 10 dígitos
     */
    @TestVisible
    private static String referenciaSap(String numeroContrato) {
        String digitos = numeroContrato == null ? '' : numeroContrato.replaceAll('[^0-9]', '');
        return '46' + digitos.leftPad(8, '0').right(8);
    }

    @TestVisible
    private static String nomeCardex(Date inicio, String conta) {
        String curto = conta == null ? '' : conta.replaceAll(',?\\s+(Lda|S\\.A|SA|Unipessoal)\\.?$', '');
        return ('Cardex ' + inicio.year() + ' · ' + curto).left(80);
    }

    private static List<String> camposPreco() {
        List<String> campos = new List<String>();
        for (Schema.SObjectField f : Schema.SObjectType.ContractItemPrice.fields.getMap().values()) {
            Schema.DescribeFieldResult d = f.getDescribe();
            if (d.isCreateable()) {
                campos.add(d.getName());
            }
        }
        return campos;
    }

    private static String insignia(Quote q) {
        Boolean masterchef = q.Recheio_Modelo_Documento__c == 'Proposta Masterchef'
            || (q.Recheio_Canal__c != null && q.Recheio_Canal__c.startsWith('Masterchef'));
        return masterchef ? 'Masterchef' : 'Recheio Cash & Carry';
    }

    private static Id criarContrato(Id quoteId) {
        if (Test.isRunningTest()) {
            return contratoSimulado;
        }
        Invocable.Action acao = Invocable.Action.createStandardAction('createContract');
        acao.setInvocationParameter('sourceId', String.valueOf(quoteId));
        acao.setInvocationParameter('contractPriceOption', 'NET_UNIT_PRICE_ONLY');
        Invocable.Action.Result r = acao.invoke()[0];
        if (!r.isSuccess()) {
            throw new RecheioCardexException(String.valueOf(r.getErrors()));
        }
        return (Id) r.getOutputParameters().get('contractId');
    }

    private static void agendarSap(Id contratoId, String estado) {
        if (!Test.isRunningTest()) {
            System.enqueueJob(new AvancarSap(contratoId, estado), ATRASO_SAP_MINUTOS);
        }
    }

    /** @description Cria o Cardex de uma proposta e inicia o envio para SAP/POS. */
    public class GerarCardex implements Queueable {
        private final Id quoteId;

        /**
         * @description Construtor.
         * @param quoteId proposta aceite
         */
        public GerarCardex(Id quoteId) {
            this.quoteId = quoteId;
        }

        /**
         * @description Executa.
         * @param ctx contexto
         */
        public void execute(QueueableContext ctx) {
            Id contratoId = criarCardex(quoteId);
            if (contratoId != null) {
                agendarSap(contratoId, ENVIADO);
            }
        }
    }

    /** @description Passo da simulação SAP/POS. */
    public class AvancarSap implements Queueable {
        private final Id contratoId;
        private final String estado;

        /**
         * @description Construtor.
         * @param contratoId contrato
         * @param estado estado a marcar
         */
        public AvancarSap(Id contratoId, String estado) {
            this.contratoId = contratoId;
            this.estado = estado;
        }

        /**
         * @description Executa.
         * @param ctx contexto
         */
        public void execute(QueueableContext ctx) {
            marcarSap(contratoId, estado);
            if (estado == ENVIADO) {
                agendarSap(contratoId, CONFIRMADO);
            }
        }
    }
}
