// G5 a 25,00 € via PST e limiar do Azeite baixado pela Direção Comercial (o recálculo é assíncrono).
Quote q = [SELECT Id FROM Quote WHERE Name LIKE 'TESTE Golden%' ORDER BY CreatedDate DESC LIMIT 1];
QuoteLineItem lombo = [SELECT Id FROM QuoteLineItem WHERE QuoteId = :q.Id AND Product2.StockKeepingUnit = 'RCH-461168' LIMIT 1];
RecheioPropostaService.ajustarPrecos(q.Id, new Map<Id, Decimal>{ lombo.Id => 25.00 });
Recheio_Limiar_Margem__c azeite = [SELECT Id, Verde__c, Vermelho__c FROM Recheio_Limiar_Margem__c WHERE Chave__c = 'RCH-LIM-CC-MER-AZEITE'];
azeite.Verde__c = 5;
azeite.Vermelho__c = 3;
update azeite;
for (QuoteLineItem l : [SELECT Product2.StockKeepingUnit, NetUnitPrice, Recheio_Markup__c, Recheio_Semaforo__c
        FROM QuoteLineItem WHERE QuoteId = :q.Id AND Product2.StockKeepingUnit IN ('RCH-461168', 'RCH-842630')]) {
    System.debug('LINHA ' + l.Product2.StockKeepingUnit + ' net=' + l.NetUnitPrice + ' mk=' + l.Recheio_Markup__c + ' sem=' + l.Recheio_Semaforo__c);
}
