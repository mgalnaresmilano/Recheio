// Liga os artigos descontinuados ao seu substituto (idempotente).
Map<String, String> pares = new Map<String, String>{ 'RCH-53376' => 'RCH-1002649' };
Map<String, Id> ids = new Map<String, Id>();
for (Product2 p : [SELECT Id, StockKeepingUnit FROM Product2 WHERE StockKeepingUnit IN :pares.keySet() OR StockKeepingUnit IN :pares.values()]) {
    ids.put(p.StockKeepingUnit, p.Id);
}
List<Product2> upd = new List<Product2>();
for (String d : pares.keySet()) {
    upd.add(new Product2(Id = ids.get(d), Recheio_Substituto__c = ids.get(pares.get(d))));
}
update upd;
System.debug('Substitutos ligados: ' + upd.size());
