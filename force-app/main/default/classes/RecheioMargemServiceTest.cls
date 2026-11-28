@IsTest
private class RecheioMargemServiceTest {
    private static Recheio_Limiar_Margem__c limiar(String familia, String subfamilia, Decimal verde, Decimal vermelho) {
        return new Recheio_Limiar_Margem__c(
            Canal__c = 'Cash & Carry', Familia__c = familia, Subfamilia__c = subfamilia,
            Verde__c = verde, Vermelho__c = vermelho, Desconto_Maximo__c = 10, Ativo__c = true,
            Chave__c = 'T-' + familia + '-' + subfamilia
        );
    }

    @IsTest
    static void resolvePrimeiroSubfamilia() {
        List<Recheio_Limiar_Margem__c> ls = new List<Recheio_Limiar_Margem__c>{
            limiar('Mercearia', null, 17, 14), limiar('Mercearia', 'Azeite', 8, 5)
        };
        RecheioMargemService.Limiar a = RecheioMargemService.resolver(ls, 'Cash & Carry', 'Mercearia', 'Azeite');
        RecheioMargemService.Limiar b = RecheioMargemService.resolver(ls, 'Cash & Carry', 'Mercearia', 'Arroz');
        RecheioMargemService.Limiar c = RecheioMargemService.resolver(ls, 'Masterchef (entrega)', 'Bebidas', null);
        Assert.areEqual(5, a.vermelho);
        Assert.areEqual(14, b.vermelho);
        Assert.areEqual(17, c.verde, 'Sem limiar aplica o padrão');
    }

    @IsTest
    static void semaforoPorMarkupEDesconto() {
        QuoteLineItem l = new QuoteLineItem(
            Recheio_Limiar_Verde__c = 17, Recheio_Limiar_Vermelho__c = 14, Recheio_Desconto_Maximo__c = 10
        );
        l.Recheio_Markup__c = 17.2;
        l.Recheio_Desconto_PVP__c = 13.4;
        RecheioMargemService.aplicarSemaforo(l, null);
        Assert.areEqual('Verde', l.Recheio_Semaforo__c);
        Assert.isTrue(l.Recheio_Desconto_Acima__c);

        l.Recheio_Markup__c = 15;
        l.Recheio_Desconto_PVP__c = 5;
        RecheioMargemService.aplicarSemaforo(l, null);
        Assert.areEqual('Amarelo', l.Recheio_Semaforo__c);
        Assert.isFalse(l.Recheio_Desconto_Acima__c);

        l.Recheio_Markup__c = -0.3;
        RecheioMargemService.aplicarSemaforo(l, new Product2(Recheio_Estado_Artigo__c = 'Descontinuado'));
        Assert.areEqual('Vermelho', l.Recheio_Semaforo__c);
        Assert.isTrue(l.Recheio_Motivo_Alerta__c.contains('custo'));

        l.Recheio_Markup__c = 8;
        RecheioMargemService.aplicarSemaforo(l, null);
        Assert.areEqual('Vermelho', l.Recheio_Semaforo__c);
    }

    @IsTest
    static void triggerCalculaLinhaERecalcula() {
        insert limiar('Mercearia', null, 17, 14);
        Product2 p = new Product2(Name = 'Teste', StockKeepingUnit = 'RCH-TESTE', IsActive = true,
            Recheio_Familia__c = 'Mercearia');
        insert p;
        PricebookEntry pbe = new PricebookEntry(Pricebook2Id = Test.getStandardPricebookId(),
            Product2Id = p.Id, UnitPrice = 10, IsActive = true);
        insert pbe;
        Account a = new Account(Name = 'Cliente teste', Recheio_Canal__c = 'Cash & Carry');
        insert a;
        Opportunity o = new Opportunity(Name = 'Op', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(30), Pricebook2Id = Test.getStandardPricebookId());
        insert o;
        Quote q = new Quote(Name = 'Q', OpportunityId = o.Id, Pricebook2Id = Test.getStandardPricebookId());
        insert q;
        QuoteLineItem l = new QuoteLineItem(QuoteId = q.Id, Product2Id = p.Id, PricebookEntryId = pbe.Id,
            Quantity = 1, UnitPrice = 9, UnitCost = 8);
        Test.startTest();
        insert l;
        Recheio_Limiar_Margem__c r = [SELECT Id FROM Recheio_Limiar_Margem__c LIMIT 1];
        r.Vermelho__c = 10;
        update r;
        Test.stopTest();
        QuoteLineItem out = [SELECT Recheio_PVP__c, Recheio_Desconto_PVP__c, Recheio_Markup__c, Recheio_Semaforo__c,
            Recheio_Limiar_Vermelho__c FROM QuoteLineItem WHERE Id = :l.Id];
        Assert.areEqual(10, out.Recheio_PVP__c);
        Assert.areEqual(10, out.Recheio_Limiar_Vermelho__c, 'Recalculado após mudar o limiar');
        Assert.isNotNull(out.Recheio_Markup__c);
    }
}
