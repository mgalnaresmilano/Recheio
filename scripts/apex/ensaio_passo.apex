// Passos do ensaio completo que na demo se fazem com cliques fora do agente.
// O script scripts/dev/ensaio_completo.sh substitui __PASSO__ e __QUOTE__ antes de correr.
//   aprovar     aprova o work item pendente da proposta (o que faz a Comercial no Approvals)
//   pdf         gera o PDF da proposta com a plantilha do Recheio_Modelo_Documento__c (assíncrono)
//   apresentar  marca a proposta como apresentada ao cliente (path da proposta)
//   aceitar     marca a proposta como aceite: o flow Recheio_Gerar_Cardex cria o Cardex 2027 (plano B)
//   contrato    verifica o contrato criado a partir da proposta: campos, cláusulas e documento
//   assinar     envia o contrato para assinatura (DocuSign): assinado e ativado ao fim de 2 minutos
//   cardex      verifica o Cardex 2027, os preços de contrato e as contas ligadas
//   preco       cria uma proposta nova com o Cardex vigente e compara com os preços de contrato
String PASSO = '__PASSO__';
Id QUOTE = '__QUOTE__';
String GRUPO = 'Grupo Sabores do Tejo, Lda.';

if (PASSO == 'aprovar') {
    List<ApprovalWorkItem> ws = [SELECT Id FROM ApprovalWorkItem
                                 WHERE Status = 'Assigned' AND ApprovalSubmission.RelatedRecordId = :QUOTE LIMIT 1];
    if (ws.isEmpty()) {
        System.debug('ENSAIO FALHA sem work item pendente');
        return;
    }
    Invocable.Action a = Invocable.Action.createStandardAction('reviewApprovalWorkItem');
    a.setInvocationParameter('approvalWorkItemId', String.valueOf(ws[0].Id));
    a.setInvocationParameter('approvalDecision', 'Approve');
    a.setInvocationParameter('comments', 'Aprovado pela Comercial no ensaio.');
    Invocable.Action.Result r = a.invoke()[0];
    System.debug('ENSAIO ' + (r.isSuccess() ? 'OK aprovada' : 'FALHA ' + r.getErrors()));
} else if (PASSO == 'pdf') {
    // O mesmo que a ação Create Proposal: RLM_DocumentGenerationCreate com a plantilha da insígnia.
    Quote q = [SELECT Name, Recheio_Modelo_Documento__c FROM Quote WHERE Id = :QUOTE];
    String modelo = q.Recheio_Modelo_Documento__c == 'Proposta Masterchef' ? 'Proposta_Masterchef' : 'Proposta_Recheio';
    RLM_DocumentGenerationCreate.Request pedido = new RLM_DocumentGenerationCreate.Request();
    pedido.CurrentRecordId = QUOTE;
    pedido.DocTemplateId = [SELECT Id FROM DocumentTemplate WHERE Name = :modelo AND IsActive = true LIMIT 1].Id;
    pedido.DocTitle = q.Name;
    Id processo = RLM_DocumentGenerationCreate.CreateDocument(new List<RLM_DocumentGenerationCreate.Request>{ pedido })[0].NewContentId;
    System.debug('ENSAIO OK pedido de PDF ' + modelo + ' · processo ' + processo);
} else if (PASSO == 'apresentar') {
    update new Quote(Id = QUOTE, Status = 'Presented');
    Quote q = [SELECT Status, Opportunity.StageName FROM Quote WHERE Id = :QUOTE];
    System.debug('ENSAIO OK ' + q.Status + ' · oportunidade ' + q.Opportunity.StageName);
} else if (PASSO == 'aceitar') {
    update new Quote(Id = QUOTE, Status = 'Accepted');
    Quote q = [SELECT Status, Opportunity.StageName FROM Quote WHERE Id = :QUOTE];
    System.debug('ENSAIO OK ' + q.Status + ' · oportunidade ' + q.Opportunity.StageName);
} else if (PASSO == 'contrato') {
    Contract existente = RecheioContratoService.contratoDe(QUOTE);
    if (existente == null) {
        System.debug('ENSAIO FALHA a proposta não tem contrato');
        return;
    }
    Contract c = [SELECT ContractNumber, Name, Status, RecordType.DeveloperName, StartDate, EndDate, Recheio_N_Artigos__c,
                         Recheio_Valor_Anual__c, Recheio_Margem__c, Recheio_Decisor__r.Name, Recheio_Aprovado_Por__c,
                         Recheio_Condicao_Pagamento__c, Recheio_Clausulas__c, Recheio_Estado_Assinatura__c
                  FROM Contract WHERE Id = :existente.Id];
    Integer precos = [SELECT COUNT() FROM ContractItemPrice WHERE ContractId = :c.Id];
    Boolean documento = RecheioContratoService.temDocumento(c.Id);
    Boolean ok = c.RecordType.DeveloperName == 'ContractLifecycleManagement' && c.Recheio_N_Artigos__c > 0
        && precos == c.Recheio_N_Artigos__c && c.Recheio_Decisor__c != null && String.isNotBlank(c.Recheio_Clausulas__c)
        && documento;
    System.debug('ENSAIO ' + (ok ? 'OK ' : 'FALHA ') + c.ContractNumber + ' ' + c.Name + ' · ' + c.Status + ' · '
        + c.Recheio_N_Artigos__c + ' artigos / ' + precos + ' preços · ' + c.Recheio_Valor_Anual__c + ' € · margem '
        + c.Recheio_Margem__c + ' % · ' + String.valueOf(c.StartDate) + ' a ' + String.valueOf(c.EndDate)
        + ' · decisor ' + c.Recheio_Decisor__r?.Name
        + ' · aprovado por ' + c.Recheio_Aprovado_Por__c + ' · ' + c.Recheio_Condicao_Pagamento__c + ' · cláusulas '
        + (String.isNotBlank(c.Recheio_Clausulas__c) ? 'sim' : 'não') + ' · documento ' + (documento ? 'sim' : 'não')
        + ' · assinatura ' + c.Recheio_Estado_Assinatura__c);
} else if (PASSO == 'assinar') {
    Contract existente = RecheioContratoService.contratoDe(QUOTE);
    if (existente == null) {
        System.debug('ENSAIO FALHA a proposta não tem contrato');
        return;
    }
    RecheioContratoService.enviarAssinatura(existente.Id);
    Contract c = [SELECT Status, Recheio_Estado_Assinatura__c, Recheio_Envelope_DocuSign__c FROM Contract WHERE Id = :existente.Id];
    System.debug('ENSAIO OK ' + c.Status + ' · DocuSign ' + c.Recheio_Estado_Assinatura__c + ' · envelope '
        + c.Recheio_Envelope_DocuSign__c);
} else if (PASSO == 'cardex') {
    Account g = [SELECT Recheio_Cardex_Vigente__c, Recheio_Cardex_Vigente__r.Name, Recheio_Fim_Cardex__c
                 FROM Account WHERE Name = :GRUPO LIMIT 1];
    Contract c = [SELECT Name, Status, StartDate, EndDate, Recheio_Estado_SAP__c, Recheio_Estado_Assinatura__c, SourceQuoteId
                  FROM Contract WHERE Id = :g.Recheio_Cardex_Vigente__c];
    Integer precos = [SELECT COUNT() FROM ContractItemPrice WHERE ContractId = :c.Id];
    Boolean ok = c.Name.startsWith('Cardex 2027') && c.Status == 'Activated' && c.SourceQuoteId == QUOTE && precos > 0;
    System.debug('ENSAIO ' + (ok ? 'OK ' : 'FALHA ') + c.Name + ' · ' + c.Status + ' · ' + precos
        + ' preços · assinatura ' + c.Recheio_Estado_Assinatura__c + ' · SAP ' + c.Recheio_Estado_SAP__c
        + ' · fim ' + g.Recheio_Fim_Cardex__c);
} else if (PASSO == 'preco') {
    Quote origem = [SELECT OpportunityId FROM Quote WHERE Id = :QUOTE];
    Id contratoId = [SELECT Recheio_Cardex_Vigente__c FROM Account WHERE Name = :GRUPO LIMIT 1].Recheio_Cardex_Vigente__c;
    Map<Id, Decimal> precoContrato = new Map<Id, Decimal>();
    List<RecheioPropostaService.Linha> linhas = new List<RecheioPropostaService.Linha>();
    for (ContractItemPrice cip : [SELECT ItemId, Price FROM ContractItemPrice
                                  WHERE ContractId = :contratoId ORDER BY Price DESC LIMIT 3]) {
        precoContrato.put(cip.ItemId, cip.Price);
    }
    for (Product2 p : [SELECT StockKeepingUnit FROM Product2 WHERE Id IN :precoContrato.keySet()]) {
        linhas.add(new RecheioPropostaService.Linha(p.StockKeepingUnit, 10, null));
    }
    Id quoteId = RecheioPropostaService.criar(origem.OpportunityId, 'Pedido extra · preço do Cardex 2027', linhas, contratoId);
    Integer iguais = 0;
    for (QuoteLineItem qli : [SELECT Product2Id, Product2.Name, ListPrice, NetUnitPrice FROM QuoteLineItem WHERE QuoteId = :quoteId]) {
        Decimal esperado = precoContrato.get(qli.Product2Id);
        if (qli.NetUnitPrice == esperado) {
            iguais++;
        }
        System.debug('ENSAIO linha ' + qli.Product2.Name + ' PVP ' + qli.ListPrice + ' líquido ' + qli.NetUnitPrice + ' contrato ' + esperado);
    }
    System.debug('ENSAIO ' + (iguais == precoContrato.size() ? 'OK ' : 'FALHA ') + iguais + '/' + precoContrato.size()
        + ' linhas com o preço do Cardex 2027');
} else {
    System.debug('ENSAIO FALHA passo desconhecido ' + PASSO);
}
