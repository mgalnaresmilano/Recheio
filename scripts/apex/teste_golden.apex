// Casos golden G1–G6 da política de margem: cria (ou reutiliza) conta e oportunidade TESTE,
// cria uma proposta via Place Sales Transaction e imprime markup, desconto e semáforo.
Id spb = [SELECT Id FROM Pricebook2 WHERE IsStandard = true LIMIT 1].Id;
List<Account> contas = [SELECT Id FROM Account WHERE Name = 'TESTE Golden Recheio' LIMIT 1];
Account a = contas.isEmpty() ? new Account(Name = 'TESTE Golden Recheio', Recheio_Canal__c = 'Cash & Carry', CurrencyIsoCode = 'EUR') : contas[0];
upsert a;
List<Opportunity> ops = [SELECT Id FROM Opportunity WHERE Name = 'TESTE Golden Recheio' LIMIT 1];
Opportunity o = ops.isEmpty() ? new Opportunity(Name = 'TESTE Golden Recheio', AccountId = a.Id, StageName = 'Identificação',
    CloseDate = Date.today().addDays(30), Pricebook2Id = spb, CurrencyIsoCode = 'EUR') : ops[0];
upsert o;
Id quoteId = RecheioPropostaService.criar(o.Id, 'TESTE Golden ' + System.now().format('HHmmss'), new List<RecheioPropostaService.Linha>{
    new RecheioPropostaService.Linha('RCH-868537', 10, 5.19),
    new RecheioPropostaService.Linha('RCH-542068', 24, 2.17),
    new RecheioPropostaService.Linha('RCH-874060', 4, 46.96),
    new RecheioPropostaService.Linha('RCH-842630', 6, 20.99),
    new RecheioPropostaService.Linha('RCH-461168', 8, 31.90),
    new RecheioPropostaService.Linha('RCH-908791', 3, 6.08)
});
System.debug('QUOTE ' + quoteId);
for (QuoteLineItem l : [SELECT Product2.StockKeepingUnit, ListPrice, UnitPrice, NetUnitPrice, UnitCost, DiscountAmount,
        Recheio_PVP__c, Recheio_Markup__c, Recheio_Desconto_PVP__c, Recheio_Semaforo__c, Recheio_Desconto_Acima__c,
        Recheio_Limiar_Vermelho__c, Recheio_Motivo_Alerta__c FROM QuoteLineItem WHERE QuoteId = :quoteId ORDER BY LineNumber]) {
    System.debug('LINHA ' + l.Product2.StockKeepingUnit + ' list=' + l.ListPrice + ' net=' + l.NetUnitPrice + ' cost=' + l.UnitCost
        + ' disc=' + l.DiscountAmount + ' pvp=' + l.Recheio_PVP__c + ' mk=' + l.Recheio_Markup__c + ' dpvp=' + l.Recheio_Desconto_PVP__c
        + ' sem=' + l.Recheio_Semaforo__c + ' acima=' + l.Recheio_Desconto_Acima__c + ' lv=' + l.Recheio_Limiar_Vermelho__c
        + ' motivo=' + l.Recheio_Motivo_Alerta__c);
}
Quote q = [SELECT Recheio_Linhas_Vermelho__c, Recheio_Linhas_Desconto__c, Recheio_Custo_Total__c, Recheio_Markup_Total__c,
    Recheio_Requer_Aprovacao__c, TotalPrice FROM Quote WHERE Id = :quoteId];
System.debug('QUOTE ' + q);
