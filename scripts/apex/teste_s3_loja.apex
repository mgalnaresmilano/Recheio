// S3: proposta sobre a lista de preços da loja Alfragide via PST.
Id loja = [SELECT Id FROM Pricebook2 WHERE Name = 'PVP Loja Alfragide · Novembro 2026' LIMIT 1].Id;
Account a = [SELECT Id FROM Account WHERE Name = 'TESTE Golden Recheio' LIMIT 1];
List<Opportunity> ops = [SELECT Id FROM Opportunity WHERE Name = 'TESTE S3 Loja' LIMIT 1];
Opportunity o = ops.isEmpty() ? new Opportunity(Name = 'TESTE S3 Loja', AccountId = a.Id, StageName = 'Identificação',
    CloseDate = Date.today().addDays(30), Pricebook2Id = loja, CurrencyIsoCode = 'EUR') : ops[0];
upsert o;
Id quoteId = RecheioPropostaService.criar(o.Id, 'TESTE S3 Loja', new List<RecheioPropostaService.Linha>{
    new RecheioPropostaService.Linha('RCH-868537', 10, 5.19),
    new RecheioPropostaService.Linha('RCH-461168', 2, null)
});
for (QuoteLineItem l : [SELECT Product2.StockKeepingUnit, PricebookEntry.Pricebook2.Name, ListPrice, NetUnitPrice, UnitCost,
        Recheio_Markup__c, Recheio_Semaforo__c FROM QuoteLineItem WHERE QuoteId = :quoteId]) {
    System.debug('LINHA ' + l.Product2.StockKeepingUnit + ' pb=' + l.PricebookEntry.Pricebook2.Name + ' list=' + l.ListPrice
        + ' net=' + l.NetUnitPrice + ' cost=' + l.UnitCost + ' mk=' + l.Recheio_Markup__c + ' sem=' + l.Recheio_Semaforo__c);
}
