@IsTest
private class RecheioOportunidadeControllerTest {
    @TestSetup
    static void dados() {
        insert new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Peixaria', Verde__c = 17,
            Vermelho__c = 14, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = 'T-Peixaria');
        List<Product2> ps = new List<Product2>{
            new Product2(Name = 'Bacalhau teste', StockKeepingUnit = 'RCH-1', IsActive = true, Recheio_Familia__c = 'Peixaria'),
            new Product2(Name = 'Polvo teste', StockKeepingUnit = 'RCH-2', IsActive = true, Recheio_Familia__c = 'Peixaria'),
            new Product2(Name = 'Camarão teste', StockKeepingUnit = 'RCH-3', IsActive = true, Recheio_Familia__c = 'Peixaria')
        };
        insert ps;
        CostBook cb = new CostBook(Name = 'Standard Cost Book', EffectiveFrom = Datetime.now().addYears(-1));
        insert cb;
        List<CostBookEntry> custos = new List<CostBookEntry>();
        for (Product2 p : ps) {
            custos.add(new CostBookEntry(CostBookId = cb.Id, ProductId = p.Id, Cost = 10, CurrencyIsoCode = 'EUR',
                EffectiveFrom = Datetime.now().addMonths(-6)));
        }
        insert custos;

        Account a = new Account(Name = 'Grupo Teste', Recheio_Canal__c = 'Cash & Carry', Recheio_Variacao_YoY__c = -4,
            Recheio_Concorrente_Principal__c = 'Makro', Recheio_Risco_Perda__c = 'Médio');
        insert a;
        Contract c = new Contract(AccountId = a.Id, StartDate = Date.today().addMonths(-11), ContractTerm = 12,
            Status = 'Draft', Name = 'Cardex teste');
        insert c;
        Datetime inicio = Datetime.newInstance(c.StartDate, Time.newInstance(0, 0, 0, 0));
        insert new List<ContractItemPrice>{
            new ContractItemPrice(ContractId = c.Id, ItemId = ps[0].Id, Price = 9.90, StartDate = inicio),
            new ContractItemPrice(ContractId = c.Id, ItemId = ps[1].Id, Price = 11.50, StartDate = inicio),
            new ContractItemPrice(ContractId = c.Id, ItemId = ps[2].Id, Price = 12.50, StartDate = inicio)
        };
        Opportunity o = new Opportunity(Name = 'Renovação teste', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(20), Recheio_Cardex_Anterior__c = c.Id, Recheio_Tipo__c = 'Renovação de Cardex');
        insert o;
        insert new Task(Subject = 'Preparar proposta', WhatId = o.Id, ActivityDate = Date.today().addDays(2));
    }

    @IsTest
    static void linhasEmRiscoESaude() {
        Opportunity o = [SELECT Id FROM Opportunity LIMIT 1];

        RecheioOportunidadeController.Insight r = RecheioOportunidadeController.obter(o.Id);

        Assert.areEqual(3, r.totalArtigosCardex);
        Assert.areEqual(1, r.linhasVermelho, 'Bacalhau abaixo do custo');
        Assert.areEqual(1, r.linhasAmarelo, 'Polvo com 15 % abaixo do objetivo de 17 %');
        Assert.areEqual(2, r.linhasRisco.size());
        Assert.areEqual(13.0, r.markupCardex, '33,90 € de venda sobre 30 € de custo');
        Assert.isNull(r.descontoCardex, 'sem PVP na lista de preços');
        Assert.areEqual('Bacalhau teste', r.linhasRisco[0].artigo);
        Assert.areEqual(-1.0, r.linhasRisco[0].markup);
        Assert.areEqual(11.40, r.linhasRisco[0].precoMinimo);
        Assert.areEqual(11.70, r.linhasRisco[0].precoObjetivo);
        Assert.areEqual('1', r.linhasRisco[0].codigoSap);
        Assert.isTrue(r.saude.pontuacao < 100);
        Assert.isFalse(r.saude.fatores.isEmpty());
        Assert.areEqual(1, r.proximosPassos.size());
        Assert.isTrue(r.versoes.isEmpty());
    }

    @IsTest
    static void versoesDaProposta() {
        Opportunity o = [SELECT Id FROM Opportunity LIMIT 1];
        insert new Quote(Name = 'v1', OpportunityId = o.Id, Recheio_Versao__c = 1);
        insert new Quote(Name = 'v2', OpportunityId = o.Id, Recheio_Versao__c = 2, Recheio_Motivo_Versao__c = 'Contraproposta');

        RecheioOportunidadeController.Insight r = RecheioOportunidadeController.obter(o.Id);

        Assert.areEqual(2, r.versoes.size());
        Assert.areEqual('v2', r.versoes[1].nome);
        Assert.areEqual('Contraproposta', r.versoes[1].motivo);
    }

    @IsTest
    static void semCardexAnterior() {
        Account a = [SELECT Id FROM Account LIMIT 1];
        Opportunity o = new Opportunity(Name = 'Nova', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(60));
        insert o;

        RecheioOportunidadeController.Insight r = RecheioOportunidadeController.obter(o.Id);

        Assert.areEqual(0, r.totalArtigosCardex);
        Assert.isNotNull(r.saude.estado);
    }
}
