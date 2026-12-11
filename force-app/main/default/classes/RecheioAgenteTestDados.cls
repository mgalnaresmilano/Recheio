/**
 * @description Dados de teste dos agentes: um grupo com dois restaurantes e Cardex a expirar, a
 *              renovação com email do cliente, artigos (um descontinuado com substituto e
 *              detergentes) e uma proposta com linhas.
 */
@IsTest
public class RecheioAgenteTestDados {
    public static final String GRUPO = 'Grupo Agente Teste';

    /** @description Cria o cenário completo. */
    public static void criar() {
        Id rtConta = Schema.SObjectType.Account.getRecordTypeInfosByDeveloperName().get('Recheio_Cliente').getRecordTypeId();
        Id rtOpp = Schema.SObjectType.Opportunity.getRecordTypeInfosByDeveloperName()
            .get(RecheioAgenteContexto.RT_OPORTUNIDADE).getRecordTypeId();
        insert new List<Recheio_Limiar_Margem__c>{
            new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Mercearia', Verde__c = 17,
                Vermelho__c = 14, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = 'T-AG-Mercearia'),
            new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Detergentes e higiene', Verde__c = 17,
                Vermelho__c = 14, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = 'T-AG-Detergentes')
        };
        Product2 novo = new Product2(Name = 'Cogumelos teste (novo código)', StockKeepingUnit = 'RCH-T4', IsActive = true,
            Recheio_Familia__c = 'Mercearia', Recheio_Estado_Artigo__c = 'Novidade', Recheio_Disponivel_Lisboa__c = true);
        insert novo;
        List<Product2> ps = new List<Product2>{
            new Product2(Name = 'Bacalhau teste', StockKeepingUnit = 'RCH-T1', IsActive = true, Recheio_Familia__c = 'Mercearia',
                Recheio_Estado_Artigo__c = 'Ativo', Recheio_Disponivel_Lisboa__c = true),
            new Product2(Name = 'Azeite teste', StockKeepingUnit = 'RCH-T2', IsActive = true, Recheio_Familia__c = 'Mercearia',
                Recheio_Estado_Artigo__c = 'Ativo', Recheio_Disponivel_Lisboa__c = true),
            new Product2(Name = 'Cogumelos teste', StockKeepingUnit = 'RCH-T3', IsActive = true, Recheio_Familia__c = 'Mercearia',
                Recheio_Estado_Artigo__c = 'Descontinuado', Recheio_Substituto__c = novo.Id, Recheio_Disponivel_Lisboa__c = true),
            new Product2(Name = 'Detergente loiça teste', StockKeepingUnit = 'RCH-T5', IsActive = true,
                Recheio_Familia__c = 'Detergentes e higiene', Recheio_Subfamilia__c = 'Loiça manual', Recheio_Marca_Propria__c = true,
                Recheio_Estado_Artigo__c = 'Ativo', Recheio_Disponivel_Lisboa__c = true)
        };
        insert ps;
        ps.add(novo);

        Id spb = Test.getStandardPricebookId();
        Map<String, Decimal> pvp = new Map<String, Decimal>{
            'RCH-T1' => 55, 'RCH-T2' => 21, 'RCH-T3' => 2.5, 'RCH-T4' => 2.6, 'RCH-T5' => 20
        };
        Map<String, Decimal> custo = new Map<String, Decimal>{
            'RCH-T1' => 47.10, 'RCH-T2' => 19.90, 'RCH-T3' => 1.50, 'RCH-T4' => 1.55, 'RCH-T5' => 12
        };
        List<PricebookEntry> pbes = new List<PricebookEntry>();
        for (Product2 p : ps) {
            pbes.add(new PricebookEntry(Pricebook2Id = spb, Product2Id = p.Id, UnitPrice = pvp.get(p.StockKeepingUnit),
                IsActive = true, CurrencyIsoCode = 'EUR'));
        }
        insert pbes;
        CostBook cb = new CostBook(Name = 'Standard Cost Book', EffectiveFrom = Datetime.now().addYears(-1));
        insert cb;
        List<CostBookEntry> custos = new List<CostBookEntry>();
        for (Product2 p : ps) {
            custos.add(new CostBookEntry(CostBookId = cb.Id, ProductId = p.Id, Cost = custo.get(p.StockKeepingUnit),
                CurrencyIsoCode = 'EUR', EffectiveFrom = Datetime.now().addMonths(-1)));
        }
        insert custos;

        Account grupo = new Account(Name = GRUPO, RecordTypeId = rtConta, Recheio_Canal__c = 'Cash & Carry',
            Recheio_Estado_Cliente__c = 'Ativo', Recheio_Risco_Perda__c = 'Médio', Recheio_Faturacao_12M__c = 180000,
            Recheio_Markup_Medio__c = 18.2, Recheio_Variacao_YoY__c = -4, Recheio_Ultima_Compra__c = Date.today().addDays(-2),
            Recheio_Proxima_Visita__c = Date.today(), Recheio_Fim_Cardex__c = Date.today().addDays(33),
            CurrencyIsoCode = 'EUR');
        Account risco = new Account(Name = 'Restaurante Risco Teste', RecordTypeId = rtConta, Recheio_Canal__c = 'Cash & Carry',
            Recheio_Estado_Cliente__c = 'Em risco', Recheio_Risco_Perda__c = 'Alto', Recheio_Faturacao_12M__c = 58000,
            Recheio_Markup_Medio__c = 15.7, Recheio_Variacao_YoY__c = -31, Recheio_Ultima_Compra__c = Date.today().addDays(-19),
            Recheio_Fim_Cardex__c = Date.today().addDays(18), Recheio_Concorrente_Principal__c = 'Makro', CurrencyIsoCode = 'EUR');
        insert new List<Account>{ grupo, risco };
        insert new List<Account>{
            new Account(Name = 'Restaurante A', ParentId = grupo.Id, RecordTypeId = rtConta, Recheio_Canal__c = 'Cash & Carry'),
            new Account(Name = 'Restaurante B', ParentId = grupo.Id, RecordTypeId = rtConta, Recheio_Canal__c = 'Cash & Carry')
        };
        insert new Contact(LastName = 'Sousa', FirstName = 'Marta', Title = 'Diretora de Compras', AccountId = grupo.Id);

        Contract c = new Contract(AccountId = grupo.Id, StartDate = Date.today().addMonths(-11), ContractTerm = 12,
            Status = 'Draft', Name = 'Cardex teste');
        insert c;
        update new Account(Id = grupo.Id, Recheio_Cardex_Vigente__c = c.Id);
        Datetime inicio = Datetime.newInstance(c.StartDate, Time.newInstance(0, 0, 0, 0));
        insert new List<ContractItemPrice>{
            new ContractItemPrice(ContractId = c.Id, ItemId = ps[0].Id, Price = 46.96, StartDate = inicio),
            new ContractItemPrice(ContractId = c.Id, ItemId = ps[1].Id, Price = 20.99, StartDate = inicio),
            new ContractItemPrice(ContractId = c.Id, ItemId = ps[2].Id, Price = 1.79, StartDate = inicio)
        };

        Opportunity ren = new Opportunity(Name = 'Renovação Cardex teste', AccountId = grupo.Id, RecordTypeId = rtOpp,
            StageName = 'Identificação', CloseDate = Date.today().addDays(20), Pricebook2Id = spb, CurrencyIsoCode = 'EUR',
            Recheio_Cardex_Anterior__c = c.Id, Recheio_Tipo__c = RecheioAgenteContexto.TIPO_RENOVACAO,
            Recheio_Canal__c = 'Cash & Carry', Amount = 186400);
        Opportunity pontual = new Opportunity(Name = 'Pedido pontual teste', AccountId = risco.Id, RecordTypeId = rtOpp,
            StageName = 'Em aprovação', CloseDate = Date.today().addDays(5), Amount = 38900, CurrencyIsoCode = 'EUR',
            Recheio_Tipo__c = 'Pedido pontual', Recheio_Markup_Previsto__c = 13.7, Recheio_Linhas_Abaixo_Limiar__c = 5);
        insert new List<Opportunity>{ ren, pontual };
        insert new EmailMessage(RelatedToId = ren.Id, Incoming = true, Subject = 'Pedido de revisão de preços',
            FromName = 'Marta Sousa', FromAddress = 'marta@teste.pt', MessageDate = Datetime.now().addDays(-6), Status = '0',
            TextBody = 'Bom dia Rui,\nGostaríamos de rever:\n- Bacalhau teste\n- Azeite teste\nObrigada');
        insert new Event(Subject = 'Reunião de renovação', WhatId = grupo.Id, StartDateTime = Datetime.now().addHours(1),
            DurationInMinutes = 60);
    }

    /** @description Proposta da renovação com as três linhas do Cardex ao preço do Cardex. */
    public static Quote proposta() {
        Opportunity ren = [SELECT Id FROM Opportunity WHERE Name = 'Renovação Cardex teste' LIMIT 1];
        Quote q = new Quote(Name = 'PRO-T · v1', OpportunityId = ren.Id, Pricebook2Id = Test.getStandardPricebookId(),
            Recheio_Versao__c = 1, Recheio_Canal__c = 'Cash & Carry');
        insert q;
        Map<String, PricebookEntry> pbes = new Map<String, PricebookEntry>();
        for (PricebookEntry e : [SELECT Id, Product2Id, Product2.StockKeepingUnit, UnitPrice FROM PricebookEntry
                                 WHERE Pricebook2Id = :Test.getStandardPricebookId()]) {
            pbes.put(e.Product2.StockKeepingUnit, e);
        }
        insert new List<QuoteLineItem>{
            linha(q.Id, pbes.get('RCH-T1'), 84, 46.96, 47.10),
            linha(q.Id, pbes.get('RCH-T2'), 216, 20.99, 19.90),
            linha(q.Id, pbes.get('RCH-T3'), 2430, 1.79, 1.50)
        };
        return q;
    }

    /**
     * @description Junta à proposta uma linha em vermelho (leite condensado de marca, abaixo do
     *              custo) que tem no catálogo um equivalente Masterchef com mais margem.
     */
    public static void equivalente(Id quoteId) {
        Product2 marca = new Product2(Name = 'Leite condensado cozido teste', StockKeepingUnit = 'RCH-T6', IsActive = true,
            Recheio_Familia__c = 'Mercearia', Recheio_Subfamilia__c = 'Sobremesas', Recheio_Estado_Artigo__c = 'Ativo',
            Recheio_Disponivel_Lisboa__c = true);
        Product2 propria = new Product2(Name = 'Leite condensado Masterchef teste', StockKeepingUnit = 'RCH-T7', IsActive = true,
            Recheio_Familia__c = 'Mercearia', Recheio_Subfamilia__c = 'Sobremesas', Recheio_Marca_Propria__c = true,
            Recheio_Estado_Artigo__c = 'Ativo', Recheio_Disponivel_Lisboa__c = true);
        insert new List<Product2>{ marca, propria };
        Id spb = Test.getStandardPricebookId();
        PricebookEntry e = new PricebookEntry(Pricebook2Id = spb, Product2Id = marca.Id, UnitPrice = 2.17, IsActive = true,
            CurrencyIsoCode = 'EUR');
        insert new List<PricebookEntry>{
            e,
            new PricebookEntry(Pricebook2Id = spb, Product2Id = propria.Id, UnitPrice = 1.39, IsActive = true, CurrencyIsoCode = 'EUR')
        };
        Id cb = [SELECT Id FROM CostBook WHERE Name = 'Standard Cost Book' LIMIT 1].Id;
        insert new List<CostBookEntry>{
            new CostBookEntry(CostBookId = cb, ProductId = marca.Id, Cost = 2.55, CurrencyIsoCode = 'EUR',
                EffectiveFrom = Datetime.now().addMonths(-1)),
            new CostBookEntry(CostBookId = cb, ProductId = propria.Id, Cost = 0.96, CurrencyIsoCode = 'EUR',
                EffectiveFrom = Datetime.now().addMonths(-1))
        };
        insert linha(quoteId, e, 100, 2.17, 2.55);
    }

    private static QuoteLineItem linha(Id quoteId, PricebookEntry e, Decimal qtd, Decimal preco, Decimal custo) {
        return new QuoteLineItem(QuoteId = quoteId, Product2Id = e.Product2Id, PricebookEntryId = e.Id, Quantity = qtd,
            UnitPrice = preco, UnitCost = custo);
    }
}
