// Prova da aprovação (F6): proposta TESTE com uma linha em vermelho e uma com desconto acima do limite.
// Apagar no fim com scripts/apex/teste_limpar.apex.
Account a = [SELECT Id FROM Account WHERE Name = 'Tasca do Zé Manel' LIMIT 1];
Opportunity o = new Opportunity(Name = 'TESTE F6 · aprovação', AccountId = a.Id, StageName = 'Preparação da proposta',
    CloseDate = Date.today().addDays(10),
    RecordTypeId = [SELECT Id FROM RecordType WHERE SobjectType = 'Opportunity' AND DeveloperName = 'Recheio_Proposta_Comercial'].Id,
    Pricebook2Id = [SELECT Id FROM Pricebook2 WHERE Name = 'PVP Loja Alfragide · Novembro 2026'].Id);
insert o;
Id quoteId = RecheioPropostaService.criar(o.Id, 'TESTE F6 · aprovação', new List<RecheioPropostaService.Linha>{
    new RecheioPropostaService.Linha('RCH-542068', 24, 2.17),
    new RecheioPropostaService.Linha([SELECT StockKeepingUnit FROM Product2 WHERE Name LIKE 'Caril%' LIMIT 1].StockKeepingUnit, 12, 5.19)
});
Quote q = [SELECT Id, Recheio_Linhas_Vermelho__c, Recheio_Linhas_Desconto__c, Recheio_Requer_Aprovacao__c FROM Quote WHERE Id = :quoteId];
System.debug('QUOTE ' + q.Id + ' vermelho=' + q.Recheio_Linhas_Vermelho__c + ' desconto=' + q.Recheio_Linhas_Desconto__c + ' requer=' + q.Recheio_Requer_Aprovacao__c);
