/**
 * @description Cardex: quando uma proposta Recheio é aceite sem contrato, cria-o com os preços
 *              líquidos (RecheioContratoService), ativa-o e acompanha o envio das condições para
 *              SAP/POS (Pendente, Enviado, Confirmado). Também ativa os contratos assinados.
 */
public with sharing class RecheioCardexService {
    @TestVisible
    private static final Integer ATRASO_SAP_MINUTOS = 1;
    private static final String ENVIADO = 'Enviado';
    private static final String CONFIRMADO = 'Confirmado';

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
     * @description Cria o contrato da proposta com todos os campos Recheio (RecheioContratoService),
     *              ativa-o e liga-o à proposta, à conta e aos restaurantes do grupo. Idempotente:
     *              não faz nada se a proposta já tem contrato.
     * @param quoteId proposta aceite
     * @return Id do contrato criado, ou nulo se já existia
     */
    public static Id criarCardex(Id quoteId) {
        if (RecheioContratoService.contratoDe(quoteId) != null) {
            return null;
        }
        Id contratoId = RecheioContratoService.criarRascunho(quoteId);
        ativar(contratoId);
        return contratoId;
    }

    /**
     * @description Ativa o contrato como Cardex vigente: estado SAP pendente no contrato e nas
     *              propostas ligadas, e o Cardex nas contas do grupo até ao fim da vigência.
     * @param contratoId contrato em rascunho ou assinado
     */
    public static void ativar(Id contratoId) {
        update new Contract(Id = contratoId, Status = 'Activated', Recheio_Estado_SAP__c = 'Pendente');
        Contract c = [SELECT AccountId, EndDate FROM Contract WHERE Id = :contratoId LIMIT 1];
        List<Quote> propostas = [SELECT Id FROM Quote WHERE ContractId = :contratoId];
        for (Quote q : propostas) {
            q.Recheio_Estado_SAP__c = 'Pendente';
        }
        update propostas;
        List<Account> contas = new List<Account>();
        for (Account a : [SELECT Id FROM Account WHERE Id = :c.AccountId OR ParentId = :c.AccountId]) {
            contas.add(new Account(Id = a.Id, Recheio_Cardex_Vigente__c = contratoId, Recheio_Fim_Cardex__c = c.EndDate));
        }
        update contas;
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

    /**
     * @description Nome do Cardex: ano de início e nome curto do cliente.
     * @param inicio início da vigência
     * @param conta nome da conta
     * @return nome com até 80 caracteres
     */
    public static String nomeCardex(Date inicio, String conta) {
        String curto = conta == null ? '' : conta.replaceAll(',?\\s+(Lda|S\\.A|SA|Unipessoal)\\.?$', '');
        return ('Cardex ' + inicio.year() + ' · ' + curto).left(80);
    }

    /**
     * @description Insígnia do Cardex: Masterchef para o canal ou modelo Masterchef.
     * @param q proposta com Recheio_Modelo_Documento__c e Recheio_Canal__c
     * @return insígnia
     */
    public static String insignia(Quote q) {
        Boolean masterchef = q.Recheio_Modelo_Documento__c == 'Proposta Masterchef'
            || (q.Recheio_Canal__c != null && q.Recheio_Canal__c.startsWith('Masterchef'));
        return masterchef ? 'Masterchef' : 'Recheio Cash & Carry';
    }

    /**
     * @description Agenda o próximo passo do envio para SAP/POS.
     * @param contratoId contrato
     * @param estado Enviado ou Confirmado
     */
    public static void agendarSap(Id contratoId, String estado) {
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
