// Puerta F8 (1/2): proposta 2027 com preços negociados, aprovada e aceite numa conta TESTE.
// O flow Recheio_Gerar_Cardex põe em fila a criação do Cardex 2027. Limpar com teste_limpar.apex.
Id rtConta = Schema.SObjectType.Account.getRecordTypeInfosByDeveloperName().get('Recheio_Cliente').getRecordTypeId();
Id rtOpp = Schema.SObjectType.Opportunity.getRecordTypeInfosByDeveloperName().get('Recheio_Proposta_Comercial').getRecordTypeId();
Account a = new Account(Name = 'TESTE F8 · Restaurante Ciclo, Lda.', RecordTypeId = rtConta);
insert a;
Opportunity o = new Opportunity(Name = 'TESTE F8 · Renovação 2027', AccountId = a.Id, RecordTypeId = rtOpp,
    StageName = 'Preparação da proposta', CloseDate = Date.today().addDays(20),
    Recheio_Vigencia_Inicio__c = Date.newInstance(2027, 1, 1), Recheio_Vigencia_Fim__c = Date.newInstance(2027, 12, 31));
insert o;
Map<String, Decimal> alvo = new Map<String, Decimal>();
for (Product2 p : [SELECT StockKeepingUnit, Name FROM Product2
                   WHERE Name IN ('Lombo de bovino 5+ Brasil congelado', 'Ovos classe L 15 dúzias', 'Bacalhau postas Masterchef congelado 3 kg')]) {
    alvo.put(p.StockKeepingUnit, p.Name.startsWith('Lombo') ? 31.50 : (p.Name.startsWith('Ovos') ? 34.00 : 50.00));
}
List<RecheioPropostaService.Linha> linhas = new List<RecheioPropostaService.Linha>();
for (String sku : alvo.keySet()) {
    linhas.add(new RecheioPropostaService.Linha(sku, 20, alvo.get(sku)));
}
Id quoteId = RecheioPropostaService.criar(o.Id, 'TESTE F8 · Cardex 2027', linhas);
update new Quote(Id = quoteId, Recheio_Vigencia_Inicio__c = Date.newInstance(2027, 1, 1),
    Recheio_Vigencia_Fim__c = Date.newInstance(2027, 12, 31), Recheio_Canal__c = 'Cash & Carry', Recheio_Loja__c = 'Alfragide',
    RLM_Approval_Status__c = 'Approved');
update new Quote(Id = quoteId, Status = 'Accepted');
for (QuoteLineItem qli : [SELECT Product2.Name, NetUnitPrice FROM QuoteLineItem WHERE QuoteId = :quoteId]) {
    System.debug('F8 linha ' + qli.Product2.Name + ' = ' + qli.NetUnitPrice);
}
System.debug('F8 QUOTE ' + quoteId + ' conta ' + a.Id);
