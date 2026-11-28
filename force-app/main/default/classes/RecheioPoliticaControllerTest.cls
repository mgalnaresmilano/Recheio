@IsTest
private class RecheioPoliticaControllerTest {
    @TestSetup
    static void dados() {
        insert new List<Recheio_Limiar_Margem__c>{
            new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Mercearia', Verde__c = 17,
                Vermelho__c = 14, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = 'T-MER'),
            new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Mercearia', Subfamilia__c = 'Azeite',
                Verde__c = 17, Vermelho__c = 14, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = 'T-MER-AZ')
        };
        List<Product2> ps = new List<Product2>{
            new Product2(Name = 'Azeite teste', StockKeepingUnit = 'RCH-21', IsActive = true,
                Recheio_Familia__c = 'Mercearia', Recheio_Subfamilia__c = 'Azeite'),
            new Product2(Name = 'Arroz teste', StockKeepingUnit = 'RCH-22', IsActive = true, Recheio_Familia__c = 'Mercearia')
        };
        insert ps;
        List<PricebookEntry> pbes = new List<PricebookEntry>();
        for (Product2 p : ps) {
            pbes.add(new PricebookEntry(Pricebook2Id = Test.getStandardPricebookId(), Product2Id = p.Id, UnitPrice = 25, IsActive = true));
        }
        insert pbes;
        Account a = new Account(Name = 'Cliente teste', Recheio_Canal__c = 'Cash & Carry');
        insert a;
        Opportunity o = new Opportunity(Name = 'Op', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(30), Pricebook2Id = Test.getStandardPricebookId());
        insert o;
        Quote q = new Quote(Name = 'Q', OpportunityId = o.Id, Pricebook2Id = Test.getStandardPricebookId());
        insert q;
        insert new List<QuoteLineItem>{
            new QuoteLineItem(QuoteId = q.Id, Product2Id = ps[0].Id, PricebookEntryId = pbes[0].Id, Quantity = 1, UnitPrice = 20.99, UnitCost = 19.90),
            new QuoteLineItem(QuoteId = q.Id, Product2Id = ps[1].Id, PricebookEntryId = pbes[1].Id, Quantity = 1, UnitPrice = 24, UnitCost = 20)
        };
    }

    @IsTest
    static void listaComOsMarkupsDasLinhasAbertas() {
        List<RecheioPoliticaController.Limiar> ls = RecheioPoliticaController.listar();

        Assert.areEqual(2, ls.size());
        Assert.isNull(ls[0].subfamilia, 'A família vem antes da subfamília');
        Assert.areEqual(1, ls[0].markupsAbertos.size(), 'O arroz fica no limiar da família');
        Assert.areEqual(1, ls[1].markupsAbertos.size(), 'O azeite fica no limiar da subfamília');
        Assert.areEqual(5.5, ls[1].markupsAbertos[0]);
    }

    @IsTest
    static void guardaERecalcula() {
        Recheio_Limiar_Margem__c azeite = [SELECT Id FROM Recheio_Limiar_Margem__c WHERE Subfamilia__c = 'Azeite'];
        RecheioPoliticaController.Alteracao a = new RecheioPoliticaController.Alteracao();
        a.id = azeite.Id;
        a.verde = 6;
        a.vermelho = 4;
        a.descontoMaximo = 10;
        a.ativo = true;

        Test.startTest();
        Integer n = RecheioPoliticaController.guardar(new List<RecheioPoliticaController.Alteracao>{ a });
        Test.stopTest();

        Assert.areEqual(1, n);
        QuoteLineItem l = [SELECT Recheio_Semaforo__c FROM QuoteLineItem WHERE Product2.Name = 'Azeite teste'];
        Assert.areEqual('Amarelo', l.Recheio_Semaforo__c, 'Com o limiar de 4 % o azeite a 5,5 % passa a amarelo');
    }

    @IsTest
    static void validaOsValores() {
        Recheio_Limiar_Margem__c r = [SELECT Id FROM Recheio_Limiar_Margem__c WHERE Subfamilia__c = null];
        RecheioPoliticaController.Alteracao a = new RecheioPoliticaController.Alteracao();
        a.id = r.Id;
        a.verde = 10;
        a.vermelho = 12;
        try {
            RecheioPoliticaController.guardar(new List<RecheioPoliticaController.Alteracao>{ a });
            Assert.fail('Devia recusar vermelho acima do objetivo');
        } catch (AuraHandledException e) {
            Assert.isTrue(e.getMessage().contains('não pode ser superior'));
        }
        Assert.areEqual(0, RecheioPoliticaController.guardar(null));
    }
}
