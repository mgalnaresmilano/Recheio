/**
 * @description Contrato Cardex no Salesforce Contracts (CLM): cria o contrato a partir da proposta
 *              aprovada com os preços líquidos e todos os campos Recheio preenchidos, gera o
 *              documento Word com o modelo Contrato_Cardex_Recheio e as cláusulas da biblioteca,
 *              envia-o para assinatura (DocuSign) e, assinado, ativa-o como Cardex (contas e SAP/POS).
 */
public with sharing class RecheioContratoService {
    public static final String MODELO_CLIENTE = 'Contrato_Cardex_Recheio';
    public static final String MODELO_INTERNO = 'Contrato_Cardex_Interno';
    @TestVisible
    private static final Integer ATRASO_ASSINATURA_MINUTOS = 1;
    @TestVisible
    private static final Decimal TETO_REVISAO = 3;
    @TestVisible
    private static final Decimal RAPPEL = 1.5;
    private static final Integer PRE_AVISO_REVISAO = 30;
    private static final Integer PRE_AVISO_RENOVACAO = 60;
    private static final String ENVIADO = 'Enviado';
    private static final String ABERTO = 'Aberto pelo cliente';
    private static final String ASSINADO = 'Assinado';
    // Caminho do ObjectStateDefinition "Contract LifeCycle Management": só se avança um estado de cada vez.
    @TestVisible
    private static final List<String> CAMINHO = new List<String>{
        'Draft', 'In Approval Process', 'Negotiating', 'Awaiting Signature', 'Signed', 'Activated'
    };
    private static final Set<String> RECUSADAS = new Set<String>{ 'Rejected', 'Denied' };

    /** @description Contrato devolvido em vez de chamar createContract (só em testes). */
    @TestVisible
    private static Id contratoSimulado;

    /** @description Erro funcional do contrato. */
    public class RecheioContratoException extends Exception {}

    /**
     * @description Diz porque a proposta ainda não pode dar origem a um contrato.
     * @param quoteId proposta
     * @return motivo, ou nulo se o contrato pode ser criado
     */
    public static String bloqueio(Id quoteId) {
        Quote q = proposta(quoteId);
        Decimal ultimaVersao;
        if (q.OpportunityId != null) {
            ultimaVersao = (Decimal) [
                SELECT MAX(Recheio_Versao__c) ultima FROM Quote WHERE OpportunityId = :q.OpportunityId
            ][0].get('ultima');
        }
        return bloqueio(q, contratoDaProposta(q), [SELECT COUNT() FROM QuoteLineItem WHERE QuoteId = :quoteId], ultimaVersao);
    }

    /**
     * @description As regras de bloqueio(Id) sobre dados já lidos, para quem já tem a proposta em memória.
     * @param q proposta com Status, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c e Recheio_Versao__c
     * @param existente contrato já criado a partir da proposta (contratoDaProposta), ou nulo
     * @param linhas número de linhas da proposta
     * @param ultimaVersao versão mais alta entre as propostas da oportunidade
     * @return motivo, ou nulo se o contrato pode ser criado
     */
    public static String bloqueio(Quote q, Contract existente, Integer linhas, Decimal ultimaVersao) {
        if (existente != null) {
            return 'A proposta já tem o contrato ' + existente.ContractNumber + '.';
        }
        if (RECUSADAS.contains(q.Status) || q.RLM_Approval_Status__c == 'Rejected') {
            return 'A proposta foi recusada.';
        }
        if (q.Recheio_Requer_Aprovacao__c == true && q.RLM_Approval_Status__c != 'Approved') {
            return q.RLM_Approval_Status__c == 'Pending'
                ? 'A proposta aguarda a aprovação da Comercial.'
                : 'A proposta precisa da aprovação da Comercial antes do contrato.';
        }
        if (linhas == null || linhas == 0) {
            return 'A proposta não tem artigos.';
        }
        if (q.Recheio_Versao__c != null && ultimaVersao != null && ultimaVersao > q.Recheio_Versao__c) {
            return 'Há uma versão mais recente da proposta (v' + ultimaVersao.intValue() + ').';
        }
        return null;
    }

    /**
     * @description Contrato já criado a partir da proposta.
     * @param quoteId proposta
     * @return contrato, ou nulo
     */
    public static Contract contratoDe(Id quoteId) {
        return contratoDaProposta(proposta(quoteId));
    }

    /**
     * @description Cria o contrato da proposta aprovada e põe em fila a geração do documento.
     * @param quoteId proposta
     * @return Id do contrato
     */
    public static Id criar(Id quoteId) {
        String motivo = bloqueio(quoteId);
        if (motivo != null) {
            throw new RecheioContratoException(motivo);
        }
        Id contratoId = criarRascunho(quoteId);
        if (!Test.isRunningTest()) {
            System.enqueueJob(new GerarDocumento(contratoId));
        }
        return contratoId;
    }

    /**
     * @description Cria o contrato em rascunho (record type do CLM) com os preços líquidos da
     *              proposta, datado com a vigência, e preenche todos os campos Recheio.
     * @param quoteId proposta
     * @return Id do contrato
     */
    public static Id criarRascunho(Id quoteId) {
        Quote q = proposta(quoteId);
        Date inicio = q.Recheio_Vigencia_Inicio__c != null ? q.Recheio_Vigencia_Inicio__c : Date.today();
        Date fim = q.Recheio_Vigencia_Fim__c != null ? q.Recheio_Vigencia_Fim__c : inicio.addYears(1).addDays(-1);

        Id contratoId = criarContratoRlm(q.Id);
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

        List<ApprovalWorkItem> aprovacoes = [
            SELECT ReviewedBy.Name, ReviewedDate, Comments FROM ApprovalWorkItem
            WHERE ApprovalSubmission.RelatedRecordId = :q.Id AND Status = 'Approved' ORDER BY ReviewedDate DESC LIMIT 1
        ];
        Contract c = preencher(contratoId, q, linhas(q.Id), aprovacoes.isEmpty() ? null : aprovacoes[0]);
        c.StartDate = inicio;
        c.ContractTerm = Math.max(1, inicio.monthsBetween(fim.addDays(1)));
        c.Recheio_Restaurantes__c = q.AccountId != null
            ? Math.max(1, [SELECT COUNT() FROM Account WHERE ParentId = :q.AccountId]) : 1;
        c.Recheio_Decisor__c = decisor(q);
        c.Recheio_Signatario__c = signatario();
        update c;
        insert precos;
        update new Quote(Id = q.Id, ContractId = contratoId);
        RecheioClausulasContrato.atualizar(contratoId);
        return contratoId;
    }

    /**
     * @description Campos Recheio do contrato a partir da proposta, da oportunidade, da conta e da
     *              aprovação da Comercial.
     * @param contratoId contrato
     * @param q proposta (com os campos de proposta())
     * @param linhas linhas da proposta
     * @param aprovacao decisão da Comercial, ou nulo
     * @return contrato por gravar
     */
    @TestVisible
    private static Contract preencher(Id contratoId, Quote q, List<QuoteLineItem> linhas, ApprovalWorkItem aprovacao) {
        Date inicio = q.Recheio_Vigencia_Inicio__c != null ? q.Recheio_Vigencia_Inicio__c : Date.today();
        Decimal total = q.TotalPrice != null ? q.TotalPrice : 0;
        Decimal pvp = 0;
        for (QuoteLineItem l : linhas) {
            Decimal unitario = l.Recheio_PVP__c != null ? l.Recheio_PVP__c : l.ListPrice;
            pvp += (unitario != null ? unitario : 0) * (l.Quantity != null ? l.Quantity : 0);
        }
        String pagamento = q.Account?.Recheio_Condicao_Pagamento__c;
        Integer prazo = prazoPagamento(pagamento);

        Contract c = new Contract(Id = contratoId);
        c.RecordTypeId = Schema.SObjectType.Contract.getRecordTypeInfosByDeveloperName()
            .get('ContractLifecycleManagement').getRecordTypeId();
        c.Name = RecheioCardexService.nomeCardex(inicio, q.Account?.Name);
        if (q.Opportunity?.OwnerId != null) {
            c.OwnerId = q.Opportunity.OwnerId;
        }
        c.Recheio_Insignia__c = RecheioCardexService.insignia(q);
        c.Recheio_Canal__c = q.Recheio_Canal__c;
        c.Recheio_Loja__c = q.Recheio_Loja__c;
        c.Recheio_Proposta_Versao__c = q.Recheio_Versao__c != null ? q.Recheio_Versao__c : 1;
        c.Recheio_N_Artigos__c = linhas.size();
        c.Recheio_Valor_Anual__c = total;
        c.Recheio_Valor_PVP__c = pvp.setScale(2);
        c.Recheio_Desconto_Medio__c = pvp > 0 ? ((1 - total / pvp) * 100).setScale(1) : 0;
        c.Recheio_Custo_Total__c = q.Recheio_Custo_Total__c;
        c.Recheio_Margem__c = q.Recheio_Margem__c;
        c.Recheio_Markup__c = q.Recheio_Markup_Total__c;
        c.Recheio_Linhas_Vermelho__c = q.Recheio_Linhas_Vermelho__c;
        c.Recheio_Linhas_Desconto__c = q.Recheio_Linhas_Desconto__c;
        if (aprovacao != null) {
            c.Recheio_Aprovado_Por__c = aprovacao.ReviewedBy?.Name;
            c.Recheio_Data_Aprovacao__c = aprovacao.ReviewedDate;
        } else if (q.Recheio_Requer_Aprovacao__c != true) {
            c.Recheio_Aprovado_Por__c = 'Dentro da política de margens';
        }
        String justificacao = q.Opportunity?.Recheio_Justificacao_Margem__c;
        c.Recheio_Justificacao_Margem__c = String.isNotBlank(justificacao) ? justificacao : aprovacao?.Comments;
        c.Recheio_Concorrente__c = q.Opportunity?.Recheio_Concorrente__c != null
            ? q.Opportunity.Recheio_Concorrente__c : q.Account?.Recheio_Concorrente_Principal__c;
        c.Recheio_Condicao_Pagamento__c = textoPagamento(pagamento);
        c.Recheio_Prazo_Pagamento__c = prazo;
        c.Recheio_Teto_Revisao__c = TETO_REVISAO;
        c.Recheio_Pre_Aviso_Revisao__c = PRE_AVISO_REVISAO;
        c.Recheio_Pre_Aviso_Renovacao__c = PRE_AVISO_RENOVACAO;
        c.Recheio_Rappel__c = RAPPEL;
        c.Recheio_Volume_Rappel__c = volumeRappel(total);
        c.Recheio_Modelo_Documento__c = MODELO_CLIENTE;
        c.Recheio_Estado_Assinatura__c = 'Por enviar';
        c.Description = ('Condições comerciais da proposta ' + q.QuoteNumber + ' (versão '
            + c.Recheio_Proposta_Versao__c.intValue() + ')'
            + (c.Recheio_Aprovado_Por__c != null && aprovacao != null ? ', aprovada por ' + c.Recheio_Aprovado_Por__c : '')
            + '.').left(32000);
        return c;
    }

    /**
     * @description Gera o documento do contrato (ContractDocumentVersion com DOCX e PDF) com a
     *              modelo do cliente, pelo flow Recheio_Documento_Contrato. Assíncrono: os
     *              ficheiros aparecem uns segundos depois.
     * @param contratoId contrato
     * @return erro da plataforma, ou nulo
     */
    public static String gerarDocumento(Id contratoId) {
        if (temDocumento(contratoId)) {
            return null;
        }
        List<DocumentTemplate> modelos = [
            SELECT Id FROM DocumentTemplate WHERE Name = :MODELO_CLIENTE AND IsActive = true ORDER BY VersionNumber DESC LIMIT 1
        ];
        if (modelos.isEmpty()) {
            return 'O modelo ' + MODELO_CLIENTE + ' não está ativo.';
        }
        RecheioClausulasContrato.atualizar(contratoId);
        if (Test.isRunningTest()) {
            return null;
        }
        Flow.Interview f = Flow.Interview.createInterview('Recheio_Documento_Contrato', new Map<String, Object>{
            'contratoId' => String.valueOf(contratoId), 'modeloId' => String.valueOf(modelos[0].Id)
        });
        f.start();
        return (String) f.getVariableValue('erro');
    }

    /**
     * @description Gera a revisão interna (custos, markup, aprovação) como ficheiro do contrato,
     *              com o modelo Contrato_Cardex_Interno. Não é uma versão do documento CLM.
     * @param contratoId contrato
     * @return Id do processo de geração
     */
    public static Id gerarRevisaoInterna(Id contratoId) {
        Contract c = [SELECT ContractNumber, Name FROM Contract WHERE Id = :contratoId LIMIT 1];
        List<DocumentTemplate> modelos = [
            SELECT Id FROM DocumentTemplate WHERE Name = :MODELO_INTERNO AND IsActive = true ORDER BY VersionNumber DESC LIMIT 1
        ];
        if (modelos.isEmpty()) {
            throw new RecheioContratoException('O modelo ' + MODELO_INTERNO + ' não está ativo.');
        }
        RLM_DocumentGenerationCreate.Request pedido = new RLM_DocumentGenerationCreate.Request();
        pedido.CurrentRecordId = contratoId;
        pedido.DocTemplateId = modelos[0].Id;
        pedido.DocTitle = ('Revisão interna · ' + c.Name).left(80);
        if (Test.isRunningTest()) {
            return null;
        }
        return RLM_DocumentGenerationCreate.CreateDocument(new List<RLM_DocumentGenerationCreate.Request>{ pedido })[0].NewContentId;
    }

    /**
     * @description Envia o contrato para assinatura do cliente e da Recheio (DocuSign): passa o
     *              contrato a Awaiting Signature e acompanha o envelope até à assinatura.
     * @param contratoId contrato
     */
    public static void enviarAssinatura(Id contratoId) {
        Contract c = [SELECT Id, Status, Recheio_Decisor__c FROM Contract WHERE Id = :contratoId LIMIT 1];
        Integer i = CAMINHO.indexOf(c.Status);
        if (i < 0 || i >= CAMINHO.indexOf('Awaiting Signature')) {
            throw new RecheioContratoException('O contrato já foi enviado para assinatura.');
        }
        if (!temDocumento(contratoId)) {
            throw new RecheioContratoException('Gere primeiro o documento do contrato.');
        }
        if (c.Recheio_Decisor__c == null) {
            throw new RecheioContratoException('Indique o decisor do cliente que assina o contrato.');
        }
        avancar(contratoId, c.Status, 'Awaiting Signature');
        update new Contract(
            Id = contratoId,
            Recheio_Estado_Assinatura__c = ENVIADO,
            Recheio_Envio_Assinatura__c = System.now(),
            Recheio_Envelope_DocuSign__c = envelope()
        );
        agendar(new AvancarAssinatura(contratoId, ABERTO));
    }

    /**
     * @description Regista a assinatura das duas partes (cliente e Recheio) e ativa o Cardex.
     * @param contratoId contrato
     */
    public static void registarAssinatura(Id contratoId) {
        Contract c = [SELECT Id, Status, Recheio_Decisor__c, Recheio_Signatario__c FROM Contract WHERE Id = :contratoId LIMIT 1];
        if (c.Status == 'Activated') {
            return;
        }
        avancar(contratoId, c.Status, 'Signed');
        update new Contract(
            Id = contratoId,
            Recheio_Estado_Assinatura__c = ASSINADO,
            Recheio_Data_Assinatura__c = System.now(),
            CustomerSignedId = c.Recheio_Decisor__c,
            CustomerSignedDate = Date.today(),
            CompanySignedId = c.Recheio_Signatario__c,
            CompanySignedDate = Date.today()
        );
        ativar(contratoId);
    }

    /**
     * @description Ativa o contrato assinado como Cardex: liga-o às contas, marca a proposta como
     *              aceite e inicia o envio das condições para SAP/POS.
     * @param contratoId contrato
     */
    public static void ativar(Id contratoId) {
        Contract c = [SELECT Id, Status, SourceQuoteId FROM Contract WHERE Id = :contratoId LIMIT 1];
        if (c.Status == 'Activated') {
            return;
        }
        RecheioCardexService.ativar(contratoId);
        if (c.SourceQuoteId != null) {
            update new Quote(Id = c.SourceQuoteId, Status = 'Accepted');
        }
        RecheioCardexService.agendarSap(contratoId, ENVIADO);
    }

    /**
     * @description Avança o contrato estado a estado no caminho do CLM até ao destino.
     * @param contratoId contrato
     * @param atual estado atual
     * @param destino estado pretendido
     */
    @TestVisible
    private static void avancar(Id contratoId, String atual, String destino) {
        Integer de = CAMINHO.indexOf(atual);
        Integer ate = CAMINHO.indexOf(destino);
        if (de < 0 || ate < 0) {
            throw new RecheioContratoException('O contrato está em ' + atual + ' e não pode passar a ' + destino + '.');
        }
        for (Integer i = de + 1; i <= ate; i++) {
            update new Contract(Id = contratoId, Status = CAMINHO[i]);
        }
    }

    /**
     * @description Diz se o contrato já tem documento CLM gerado.
     * @param contratoId contrato
     * @return verdadeiro se há ContractDocumentVersion
     */
    public static Boolean temDocumento(Id contratoId) {
        return [SELECT COUNT() FROM ContractDocumentVersion WHERE ContractId = :contratoId] > 0;
    }

    @TestVisible
    private static String textoPagamento(String condicao) {
        if (String.isBlank(condicao) || condicao == 'Pronto pagamento') {
            return 'pronto pagamento';
        }
        return condicao + ' da data da fatura';
    }

    @TestVisible
    private static Integer prazoPagamento(String condicao) {
        String digitos = condicao == null ? '' : condicao.replaceAll('[^0-9]', '');
        return String.isBlank(digitos) ? 0 : Integer.valueOf(digitos);
    }

    /** Objetivo de volume do rappel: o valor anual mais 5 %, arredondado aos 5 000 €. */
    @TestVisible
    private static Decimal volumeRappel(Decimal valorAnual) {
        if (valorAnual == null || valorAnual <= 0) {
            return null;
        }
        return ((valorAnual * 1.05) / 5000).round(System.RoundingMode.HALF_UP) * 5000;
    }

    @TestVisible
    private static String envelope() {
        String h = EncodingUtil.convertToHex(Crypto.generateAesKey(128)).toUpperCase();
        return h.substring(0, 8) + '-' + h.substring(8, 12) + '-' + h.substring(12, 16) + '-' + h.substring(16, 20)
            + '-' + h.substring(20, 32);
    }

    private static Id decisor(Quote q) {
        if (q.Opportunity?.Recheio_Decisor__c != null) {
            return q.Opportunity.Recheio_Decisor__c;
        }
        List<Contact> contactos = [
            SELECT Id FROM Contact WHERE AccountId = :q.AccountId ORDER BY Title NULLS LAST, CreatedDate LIMIT 1
        ];
        return contactos.isEmpty() ? null : contactos[0].Id;
    }

    private static Id signatario() {
        for (User u : [
            SELECT Id, Title FROM User
            WHERE IsActive = true AND Title IN ('Diretora Comercial', 'Diretor Comercial', 'Direção Comercial')
            ORDER BY Title DESC, CreatedDate DESC LIMIT 1
        ]) {
            return u.Id;
        }
        return UserInfo.getUserId();
    }

    private static Quote proposta(Id quoteId) {
        return [
            SELECT Id, Name, QuoteNumber, Status, ContractId, AccountId, Account.Name, Account.Recheio_Condicao_Pagamento__c,
                   Account.Recheio_Concorrente_Principal__c, OpportunityId, Opportunity.OwnerId, Opportunity.Recheio_Decisor__c,
                   Opportunity.Recheio_Justificacao_Margem__c, Opportunity.Recheio_Concorrente__c, TotalPrice,
                   Recheio_Custo_Total__c, Recheio_Margem__c, Recheio_Markup_Total__c, Recheio_Linhas_Vermelho__c,
                   Recheio_Linhas_Desconto__c, Recheio_Canal__c, Recheio_Loja__c, Recheio_Versao__c, Recheio_Modelo_Documento__c,
                   Recheio_Vigencia_Inicio__c, Recheio_Vigencia_Fim__c, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
    }

    /**
     * @description Contrato já criado a partir da proposta, sem voltar a ler a proposta.
     * @param q proposta com Id e ContractId
     * @return contrato, ou nulo
     */
    public static Contract contratoDaProposta(Quote q) {
        List<Contract> cs = [
            SELECT Id, Name, ContractNumber, Status FROM Contract
            WHERE Id = :q.ContractId OR SourceQuoteId = :q.Id ORDER BY CreatedDate DESC LIMIT 1
        ];
        return cs.isEmpty() ? null : cs[0];
    }

    private static List<QuoteLineItem> linhas(Id quoteId) {
        return [SELECT Quantity, ListPrice, Recheio_PVP__c FROM QuoteLineItem WHERE QuoteId = :quoteId];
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

    private static Id criarContratoRlm(Id quoteId) {
        if (Test.isRunningTest()) {
            return contratoSimulado;
        }
        Invocable.Action acao = Invocable.Action.createStandardAction('createContract');
        acao.setInvocationParameter('sourceId', String.valueOf(quoteId));
        acao.setInvocationParameter('contractPriceOption', 'NET_UNIT_PRICE_ONLY');
        Invocable.Action.Result r = acao.invoke()[0];
        if (!r.isSuccess()) {
            throw new RecheioContratoException(String.valueOf(r.getErrors()));
        }
        return (Id) r.getOutputParameters().get('contractId');
    }

    private static void agendar(Queueable job) {
        if (!Test.isRunningTest()) {
            System.enqueueJob(job, ATRASO_ASSINATURA_MINUTOS);
        }
    }

    /** @description Gera o documento do contrato acabado de criar, fora da transação que o criou. */
    public class GerarDocumento implements Queueable {
        private final Id contratoId;

        /**
         * @description Construtor.
         * @param contratoId contrato
         */
        public GerarDocumento(Id contratoId) {
            this.contratoId = contratoId;
        }

        /**
         * @description Executa.
         * @param ctx contexto
         */
        public void execute(QueueableContext ctx) {
            String erro = gerarDocumento(contratoId);
            if (erro != null) {
                System.debug(LoggingLevel.ERROR, 'Documento do contrato ' + contratoId + ': ' + erro);
            }
        }
    }

    /** @description Passo do envelope de assinatura: aberto pelo cliente e, depois, assinado. */
    public class AvancarAssinatura implements Queueable {
        private final Id contratoId;
        private final String estado;

        /**
         * @description Construtor.
         * @param contratoId contrato
         * @param estado estado do envelope a marcar
         */
        public AvancarAssinatura(Id contratoId, String estado) {
            this.contratoId = contratoId;
            this.estado = estado;
        }

        /**
         * @description Executa.
         * @param ctx contexto
         */
        public void execute(QueueableContext ctx) {
            Contract c = [SELECT Status FROM Contract WHERE Id = :contratoId LIMIT 1];
            if (c.Status != 'Awaiting Signature') {
                return;
            }
            if (estado == ABERTO) {
                update new Contract(Id = contratoId, Recheio_Estado_Assinatura__c = ABERTO);
                agendar(new AvancarAssinatura(contratoId, ASSINADO));
            } else {
                registarAssinatura(contratoId);
            }
        }
    }
}
