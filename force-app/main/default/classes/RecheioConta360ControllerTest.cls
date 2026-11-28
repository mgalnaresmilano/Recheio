@IsTest
private class RecheioConta360ControllerTest {
    @TestSetup
    static void dados() {
        Account grupo = new Account(Name = 'Grupo Teste, Lda.', Recheio_Faturacao_12M__c = 90000,
            Recheio_Objetivo_Anual__c = 100000, Recheio_Variacao_YoY__c = -4, Recheio_Markup_Medio__c = 18.2,
            Recheio_Ultima_Compra__c = Date.today().addDays(-3), Recheio_Limite_Credito__c = 20000,
            Recheio_Credito_Utilizado__c = 5000);
        insert grupo;
        Account restaurante = new Account(Name = 'Restaurante Teste', ParentId = grupo.Id);
        insert restaurante;

        Contract c = new Contract(AccountId = grupo.Id, StartDate = Date.today().addMonths(-11), ContractTerm = 12,
            Status = 'Draft', Name = 'Cardex teste', Recheio_N_Artigos__c = 40, Recheio_Valor_Anual__c = 180000);
        insert c;
        update new Account(Id = grupo.Id, Recheio_Cardex_Vigente__c = c.Id);

        Date mes = Date.today().toStartOfMonth();
        insert new List<Recheio_Venda_Mensal__c>{
            new Recheio_Venda_Mensal__c(Conta__c = grupo.Id, Mes__c = mes, Familia__c = 'Mercearia', Faturacao__c = 1200, Custo__c = 1000, Chave__c = 'T1'),
            new Recheio_Venda_Mensal__c(Conta__c = restaurante.Id, Mes__c = mes, Familia__c = 'Mercearia', Faturacao__c = 600, Custo__c = 500, Chave__c = 'T2'),
            new Recheio_Venda_Mensal__c(Conta__c = restaurante.Id, Mes__c = mes.addMonths(-1), Familia__c = 'Bebidas', Faturacao__c = 330, Custo__c = 300, Chave__c = 'T3')
        };

        insert new Opportunity(Name = 'Renovação teste', AccountId = grupo.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(20));
        insert new Contact(LastName = 'Ferreira', FirstName = 'Joana', AccountId = restaurante.Id, Title = 'Chefe');
        insert new Task(Subject = 'Ligar ao chefe', WhatId = restaurante.Id, ActivityDate = Date.today().addDays(-1), Priority = 'High');
        insert new Event(Subject = 'Visita', WhatId = grupo.Id, StartDateTime = Datetime.now().addDays(2), DurationInMinutes = 60);
    }

    @IsTest
    static void somaGrupoERestaurantes() {
        Account grupo = [SELECT Id FROM Account WHERE Name = 'Grupo Teste, Lda.'];

        RecheioConta360Controller.Conta360 r = RecheioConta360Controller.obter(grupo.Id);

        Assert.areEqual(90.0, r.ficha.cumprimento);
        Assert.areEqual(15000, r.ficha.creditoDisponivel);
        Assert.areEqual(25, r.ficha.creditoPct);
        Assert.areEqual(3, r.ficha.diasSemComprar);
        Assert.areEqual(1, r.ficha.restaurantes.size());
        Assert.areEqual(2, r.meses.size());
        Assert.areEqual(1800, r.meses[1].faturacao, 'O mês corrente soma grupo e restaurante');
        Assert.areEqual(20.0, r.meses[1].markup);
        Assert.areEqual('Mercearia', r.familias[0].nome, 'Ordenado por faturação');
        Assert.areEqual(8, r.familiasAusentes.size());
        Assert.areEqual('Cardex teste', r.cardex.nome);
        Assert.areEqual(1, r.oportunidades.size());
        Assert.areEqual(1, r.contactos.size());
        Assert.areEqual(2, r.acoes.size());
        Boolean atrasada = false;
        for (RecheioConta360Controller.Acao a : r.acoes) {
            atrasada = atrasada || a.atrasada;
        }
        Assert.isTrue(atrasada, 'A tarefa de ontem aparece atrasada');
    }

    @IsTest
    static void restauranteHerdaCardexDoGrupo() {
        Account restaurante = [SELECT Id FROM Account WHERE Name = 'Restaurante Teste'];

        RecheioConta360Controller.Conta360 r = RecheioConta360Controller.obter(restaurante.Id);

        Assert.areEqual('Grupo Teste, Lda.', r.ficha.grupo);
        Assert.areEqual('Cardex teste', r.cardex.nome);
        Assert.isNull(r.ficha.cumprimento);
    }
}
