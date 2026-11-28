// Puerta F8: uma proposta nova da conta, criada com o contrato (Cardex) mais recente, recebe os
// preços do contrato. Compara cada linha com o ContractItemPrice do mesmo artigo.
String CONTA = 'Grupo Sabores do Tejo, Lda.';
Account grupo = [SELECT Id, Recheio_Cardex_Vigente__c FROM Account WHERE Name = :CONTA LIMIT 1];
Id contratoId = grupo.Recheio_Cardex_Vigente__c;
Contract c = [SELECT Id, Name, StartDate FROM Contract WHERE Id = :contratoId];
Map<Id, Decimal> precoContrato = new Map<Id, Decimal>();
List<RecheioPropostaService.Linha> linhas = new List<RecheioPropostaService.Linha>();
for (ContractItemPrice cip : [SELECT ItemId, Price FROM ContractItemPrice
                              WHERE ContractId = :contratoId ORDER BY Price DESC LIMIT 3]) {
    Product2 p = [SELECT StockKeepingUnit FROM Product2 WHERE Id = :cip.ItemId];
    precoContrato.put(cip.ItemId, cip.Price);
    linhas.add(new RecheioPropostaService.Linha(p.StockKeepingUnit, 10, null));
}
Opportunity opp = new Opportunity(Name = 'TESTE F8 · preço de contrato', AccountId = grupo.Id, StageName = 'Identificação',
    CloseDate = Date.today().addDays(30),
    RecordTypeId = Schema.SObjectType.Opportunity.getRecordTypeInfosByDeveloperName().get('Recheio_Proposta_Comercial').getRecordTypeId());
insert opp;
Id quoteId = RecheioPropostaService.criar(opp.Id, 'TESTE F8 · ' + c.Name, linhas, contratoId);
Quote q = [SELECT ContractId, PricingContractId FROM Quote WHERE Id = :quoteId];
System.debug('F8 contrato=' + c.Name + ' quote.ContractId=' + q.ContractId + ' PricingContractId=' + q.PricingContractId);
Integer ok = 0;
for (QuoteLineItem qli : [SELECT Product2Id, Product2.Name, ListPrice, UnitPrice, NetUnitPrice, StartDate, PricingContractId
                          FROM QuoteLineItem WHERE QuoteId = :quoteId]) {
    Decimal esperado = precoContrato.get(qli.Product2Id);
    Boolean igual = qli.NetUnitPrice == esperado;
    if (igual) ok++;
    System.debug('F8 ' + qli.Product2.Name + ' PVP=' + qli.ListPrice + ' unit=' + qli.UnitPrice + ' liquido=' + qli.NetUnitPrice
        + ' contrato=' + esperado + ' inicio=' + qli.StartDate + ' pc=' + qli.PricingContractId + (igual ? ' OK' : ' DIFERENTE'));
}
System.debug('F8 RESULTADO ' + ok + '/' + precoContrato.size());
