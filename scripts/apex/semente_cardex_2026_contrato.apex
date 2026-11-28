// Cardex 2026: aceita a proposta, cria o contrato com os preços líquidos (como o flow
// RLM_CreateContractFromQuote, opção Net Unit Price), data-o em 2026 e ativa-o.
// Idempotente: reutiliza o contrato se já existir. Gerado por scripts/gerar_sementes.py.
Opportunity o = [SELECT Id, AccountId FROM Opportunity WHERE Name = 'Cardex 2026 · Grupo Sabores do Tejo' LIMIT 1];
Quote q = [SELECT Id, Status, ContractId FROM Quote WHERE OpportunityId = :o.Id ORDER BY CreatedDate LIMIT 1];
Date inicio = Date.newInstance(2026, 1, 1);
Date fim = Date.newInstance(2026, 12, 31);
List<Contract> existentes = [SELECT Id FROM Contract WHERE SourceQuoteId = :q.Id OR Id = :q.ContractId LIMIT 1];
Id contratoId;
if (existentes.isEmpty()) {
    update new Quote(Id = q.Id, Status = 'Accepted', Recheio_Canal__c = 'Cash & Carry', Recheio_Loja__c = 'Alfragide',
        Recheio_Versao__c = 1, Recheio_Vigencia_Inicio__c = inicio, Recheio_Vigencia_Fim__c = fim,
        Recheio_Modelo_Documento__c = 'Proposta Recheio', Recheio_Estado_SAP__c = 'Confirmado');
    Invocable.Action acao = Invocable.Action.createStandardAction('createContract');
    acao.setInvocationParameter('sourceId', String.valueOf(q.Id));
    acao.setInvocationParameter('contractPriceOption', 'NET_UNIT_PRICE_ONLY');
    Invocable.Action.Result r = acao.invoke()[0];
    if (!r.isSuccess()) {
        throw new IllegalArgumentException(String.valueOf(r.getErrors()));
    }
    contratoId = (Id) r.getOutputParameters().get('contractId');
} else {
    contratoId = existentes[0].Id;
}
Integer linhas = [SELECT COUNT() FROM ContractItemPrice WHERE ContractId = :contratoId];
Contract c = new Contract(Id = contratoId, Name = 'Cardex 2026 · Grupo Sabores do Tejo', StartDate = inicio,
    ContractTerm = 12, SourceQuoteId = q.Id, SourceOpportunityId = o.Id,
    Recheio_Insignia__c = 'Recheio Cash & Carry', Recheio_N_Artigos__c = linhas,
    Recheio_Valor_Anual__c = 179800, Recheio_Estado_SAP__c = 'Confirmado',
    Recheio_Envio_SAP__c = Datetime.newInstance(2025, 12, 16, 10, 12, 0));
update c;
c = [SELECT Id, ContractNumber FROM Contract WHERE Id = :contratoId];
c.Recheio_Referencia_SAP__c = '46' + c.ContractNumber.leftPad(8, '0').right(8);
update c;
List<ContractItemPrice> cips = [SELECT Id FROM ContractItemPrice WHERE ContractId = :contratoId];
for (ContractItemPrice cip : cips) {
    cip.StartDate = Datetime.newInstanceGmt(2026, 1, 1, 0, 0, 0);
    cip.EndDate = Datetime.newInstanceGmt(2026, 12, 31, 23, 59, 59);
}
update cips;
if ([SELECT Status FROM Contract WHERE Id = :contratoId].Status != 'Activated') {
    update new Contract(Id = contratoId, Status = 'Activated');
}
update new Quote(Id = q.Id, ContractId = contratoId);
update new Account(Id = o.AccountId, Recheio_Cardex_Vigente__c = contratoId, Recheio_Fim_Cardex__c = fim);
for (Account filho : [SELECT Id FROM Account WHERE ParentId = :o.AccountId]) {
    update new Account(Id = filho.Id, Recheio_Cardex_Vigente__c = contratoId, Recheio_Fim_Cardex__c = fim);
}
Id renovacaoId = [SELECT Id FROM Opportunity WHERE Name = 'Renovação Cardex 2027 · Grupo Sabores do Tejo' LIMIT 1].Id;
update new Opportunity(Id = renovacaoId, Recheio_Cardex_Anterior__c = contratoId);
// a alerta de renovação já correu (D6): o contrato fica ligado à renovação e a alerta não a repete
update new Contract(Id = contratoId, Recheio_Renovacao__c = renovacaoId);
System.debug('CONTRATO ' + contratoId + ' linhas=' + linhas);
