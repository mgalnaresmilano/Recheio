@IsTest
private class RecheioPropostaControllerTest {
    @TestSetup
    static void dados() {
        insert new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Mercearia', Verde__c = 17,
            Vermelho__c = 14, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = 'T-Mercearia');
        List<Product2> ps = new List<Product2>{
            new Product2(Name = 'Arroz teste', StockKeepingUnit = 'RCH-11', IsActive = true, Recheio_Familia__c = 'Mercearia'),
            new Product2(Name = 'Azeite teste', StockKeepingUnit = 'RCH-12', IsActive = true, Recheio_Familia__c = 'Mercearia'),
            new Product2(Name = 'Detergente teste', StockKeepingUnit = 'RCH-13', IsActive = true, Recheio_Familia__c = 'Detergentes e higiene')
        };
        insert ps;
        List<PricebookEntry> pbes = new List<PricebookEntry>();
        for (Product2 p : ps) {
            pbes.add(new PricebookEntry(Pricebook2Id = Test.getStandardPricebookId(), Product2Id = p.Id, UnitPrice = 12, IsActive = true));
        }
        insert pbes;
        Account a = new Account(Name = 'Cliente teste', Recheio_Canal__c = 'Cash & Carry');
        insert a;
        Opportunity o = new Opportunity(Name = 'Op', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(30), Pricebook2Id = Test.getStandardPricebookId());
        insert o;
        Quote v1 = new Quote(Name = 'v1', OpportunityId = o.Id, Pricebook2Id = Test.getStandardPricebookId(), Recheio_Versao__c = 1);
        Quote v2 = new Quote(Name = 'v2', OpportunityId = o.Id, Pricebook2Id = Test.getStandardPricebookId(), Recheio_Versao__c = 2,
            Recheio_Motivo_Versao__c = 'Contraproposta');
        insert new List<Quote>{ v1, v2 };
        insert new List<QuoteLineItem>{
            new QuoteLineItem(QuoteId = v1.Id, Product2Id = ps[0].Id, PricebookEntryId = pbes[0].Id, Quantity = 10, UnitPrice = 8.5, UnitCost = 8),
            new QuoteLineItem(QuoteId = v1.Id, Product2Id = ps[1].Id, PricebookEntryId = pbes[1].Id, Quantity = 5, UnitPrice = 11, UnitCost = 8),
            new QuoteLineItem(QuoteId = v2.Id, Product2Id = ps[0].Id, PricebookEntryId = pbes[0].Id, Quantity = 10, UnitPrice = 9.5, UnitCost = 8),
            new QuoteLineItem(QuoteId = v2.Id, Product2Id = ps[2].Id, PricebookEntryId = pbes[2].Id, Quantity = 2, UnitPrice = 11, UnitCost = 8)
        };
    }

    @IsTest
    static void semaforoPorFamiliaEAlertas() {
        Quote v1 = [SELECT Id FROM Quote WHERE Name = 'v1'];

        RecheioPropostaController.Margem r = RecheioPropostaController.obter(v1.Id);

        Assert.areEqual(2, r.totalLinhas);
        Assert.areEqual(1, r.vermelhas, 'Arroz a 8,50 € sobre custo 8 € fica com 6,3 %');
        Assert.areEqual(1, r.verdes);
        Assert.areEqual(1, r.familias.size());
        Assert.areEqual('Mercearia', r.familias[0].nome);
        Assert.areEqual('Vermelho', r.familias[0].semaforo);
        Assert.areEqual('Arroz teste', r.alertas[0].artigo);
        Assert.isNotNull(r.alertas[0].motivo);
        Assert.areEqual('11', r.alertas[0].codigoSap);
        Assert.areEqual(1, r.outrasVersoes.size());
        Assert.isTrue(r.decisoes.isEmpty());
    }

    @IsTest
    static void comparaComAVersaoAnterior() {
        Quote v2 = [SELECT Id FROM Quote WHERE Name = 'v2'];

        RecheioPropostaController.Comparacao c = RecheioPropostaController.comparar(v2.Id, null);

        Assert.areEqual('v1', c.antes.nome);
        Assert.areEqual('v2', c.depois.nome);
        Assert.areEqual(1, c.alteradas);
        Assert.areEqual(1, c.novas);
        Assert.areEqual(1, c.removidas);
        Assert.areEqual('Alterada', c.linhas[0].tipo);
        Assert.areEqual(8.5, c.linhas[0].precoAntes);
        Assert.areEqual(9.5, c.linhas[0].precoDepois);
        Assert.areEqual('Vermelho', c.linhas[0].semaforoAntes);
    }

    @IsTest
    static void semVersaoAnterior() {
        Quote v1 = [SELECT Id FROM Quote WHERE Name = 'v1'];
        Assert.isNull(RecheioPropostaController.comparar(v1.Id, null));
    }
}
