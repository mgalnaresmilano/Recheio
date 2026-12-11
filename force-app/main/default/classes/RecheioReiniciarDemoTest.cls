@IsTest
private class RecheioReiniciarDemoTest {
    @TestSetup
    static void ensaio() {
        Id rtConta = Schema.SObjectType.Account.getRecordTypeInfosByDeveloperName().get('Recheio_Cliente').getRecordTypeId();
        Id rtOpp = Schema.SObjectType.Opportunity.getRecordTypeInfosByDeveloperName()
            .get(RecheioAgenteContexto.RT_OPORTUNIDADE).getRecordTypeId();
        Account grupo = new Account(Name = RecheioReiniciarDemo.GRUPO, RecordTypeId = rtConta,
            Recheio_Proxima_Visita__c = Date.today().addDays(-3), Recheio_Markup_Medio__c = 18.2);
        insert grupo;
        insert new Contact(FirstName = 'Pedro', LastName = 'Sousa', AccountId = grupo.Id);
        insert new Contact(FirstName = 'Marta', LastName = 'Sousa', AccountId = grupo.Id);
        Account restaurante = new Account(Name = 'Restaurante ensaio', ParentId = grupo.Id, RecordTypeId = rtConta);
        insert restaurante;
        Contract base = new Contract(AccountId = grupo.Id, Name = RecheioReiniciarDemo.CARDEX_BASE,
            StartDate = Date.newInstance(2026, 1, 1), ContractTerm = 12, Status = 'Draft');
        insert base;
        Opportunity renovacao = new Opportunity(Name = RecheioReiniciarDemo.RENOVACAO, AccountId = grupo.Id, RecordTypeId = rtOpp,
            StageName = 'Em aprovação', CloseDate = Date.today().addDays(5), Recheio_Estado_Aprovacao__c = 'Aprovada',
            Recheio_Resumo_Agente__c = 'Resumo do ensaio', Recheio_Markup_Previsto__c = 16.4);
        Opportunity aberta = new Opportunity(Name = 'Ampliação ensaio', AccountId = restaurante.Id, RecordTypeId = rtOpp,
            StageName = 'Identificação', CloseDate = Date.today().addDays(10));
        Opportunity doAgente = new Opportunity(Name = 'Renovação Cardex 2027 · Restaurante ensaio', AccountId = restaurante.Id,
            RecordTypeId = rtOpp, StageName = 'Identificação', CloseDate = Date.today().addDays(30),
            Description = RecheioAgenteContexto.MARCADOR + ' Renovação aberta no ensaio');
        insert new List<Opportunity>{ renovacao, aberta, doAgente };

        Quote q = new Quote(Name = 'Proposta ensaio', OpportunityId = renovacao.Id, Pricebook2Id = Test.getStandardPricebookId());
        insert q;
        insert new ContentVersion(Title = 'Proposta ensaio', PathOnClient = 'proposta.pdf',
            VersionData = Blob.valueOf('pdf'), FirstPublishLocationId = q.Id);
        Contract daProposta = new Contract(AccountId = grupo.Id, Name = 'Cardex 2027 · Grupo Sabores do Tejo',
            StartDate = Date.newInstance(2027, 1, 1), ContractTerm = 12, Status = 'Draft');
        insert daProposta;
        update new Contract(Id = daProposta.Id, SourceQuoteId = q.Id, Status = 'Awaiting Signature');
        insert new ContentVersion(Title = 'Revisão interna · Cardex 2027', PathOnClient = 'revisao.pdf',
            VersionData = Blob.valueOf('pdf'), FirstPublishLocationId = daProposta.Id);
        Contract ensaio = new Contract(AccountId = grupo.Id, Name = 'Cardex 2027 · Grupo Sabores do Tejo',
            StartDate = Date.newInstance(2027, 1, 1), ContractTerm = 12, Status = 'Draft', Recheio_Insignia__c = 'Recheio Cash & Carry');
        insert ensaio;
        ensaio.Status = 'Activated';
        update ensaio;
        update new List<Account>{
            new Account(Id = grupo.Id, Recheio_Cardex_Vigente__c = ensaio.Id),
            new Account(Id = restaurante.Id, Recheio_Cardex_Vigente__c = ensaio.Id)
        };

        insert new Recheio_Limiar_Margem__c(Canal__c = 'Cash & Carry', Familia__c = 'Mercearia', Subfamilia__c = 'Azeite',
            Verde__c = 5, Vermelho__c = 3, Desconto_Maximo__c = 10, Ativo__c = true, Chave__c = RecheioReiniciarDemo.CHAVE_AZEITE);

        Datetime reuniao = Datetime.newInstance(Date.today().addDays(-3), Time.newInstance(11, 0, 0, 0));
        insert new Event(Subject = RecheioReiniciarDemo.REUNIAO, WhatId = grupo.Id, StartDateTime = reuniao,
            EndDateTime = reuniao.addHours(1));
        insert new List<Task>{
            new Task(Subject = 'Ligar à Marta', WhatId = grupo.Id, ActivityDate = Date.today().addDays(-1), Status = 'Not Started'),
            new Task(Subject = 'Visita do agente', WhatId = restaurante.Id, ActivityDate = Date.today(), Status = 'Not Started',
                Description = RecheioAgenteContexto.MARCADOR + ' Visita agendada no ensaio')
        };
    }

    @IsTest
    static void detetaOEnsaio() {
        RecheioReiniciarDemo.Estado e = RecheioReiniciarDemo.estado();

        Assert.isFalse(e.pronta);
        Map<String, Boolean> ok = new Map<String, Boolean>();
        for (RecheioReiniciarDemo.Verificacao v : e.verificacoes) {
            ok.put(v.id, v.ok);
        }
        Assert.areEqual(new Set<String>{ 'renovacao', 'aprovacao', 'cardex', 'azeite', 'agente', 'agenda' }, ok.keySet());
        Assert.isFalse(ok.values().contains(true), 'Todas as verificações falham no ensaio: ' + ok);
    }

    @IsTest
    static void voltaAoPontoDePartida() {
        Test.startTest();
        RecheioReiniciarDemo.Resultado r = RecheioReiniciarDemo.reiniciar();
        Test.stopTest();

        Assert.isTrue(r.estado.pronta, String.valueOf(r.estado.verificacoes));
        Assert.isFalse(r.passos.isEmpty());

        Opportunity o = [SELECT StageName, Amount, CloseDate, Recheio_Estado_Aprovacao__c, Recheio_Resumo_Agente__c,
                         Recheio_Markup_Previsto__c, Recheio_Linhas_Abaixo_Limiar__c, Recheio_Decisor__r.Name,
                         Recheio_Justificacao_Margem__c, Recheio_Resposta_Ate__c, Recheio_Pedidos_Cliente__c, Recheio_Motivo_Perda__c
                         FROM Opportunity WHERE Name = :RecheioReiniciarDemo.RENOVACAO];
        Assert.areEqual('Identificação', o.StageName);
        Assert.areEqual(186400, o.Amount);
        Assert.areEqual(Date.today().addDays(22), o.CloseDate);
        Assert.isNull(o.Recheio_Resumo_Agente__c);
        Assert.areEqual(18.2, o.Recheio_Markup_Previsto__c, 'Sem Cardex com custos, o markup médio do Grupo');
        Assert.areEqual(0, o.Recheio_Linhas_Abaixo_Limiar__c);
        Assert.areEqual(RecheioReiniciarDemo.DECISOR, o.Recheio_Decisor__r.Name);
        Assert.areEqual(RecheioReiniciarDemo.JUSTIFICACAO, o.Recheio_Justificacao_Margem__c);
        Assert.areEqual(Date.today().addDays(RecheioReiniciarDemo.DIAS_RESPOSTA), o.Recheio_Resposta_Ate__c);
        Assert.areEqual(RecheioReiniciarDemo.PEDIDOS, o.Recheio_Pedidos_Cliente__c);
        Assert.areEqual(RecheioReiniciarDemo.MOTIVO_RISCO, o.Recheio_Motivo_Perda__c);
        Assert.areEqual(0, [SELECT COUNT() FROM Quote]);
        Assert.areEqual(0, [SELECT COUNT() FROM ContentDocument], 'Apaga o PDF da proposta e a revisão interna do contrato');
        Assert.isTrue(r.passos.contains('2 Cardex de ensaio arquivados'), String.valueOf(r.passos));
        Assert.isTrue(r.passos.contains('2 documentos gerados apagados'), String.valueOf(r.passos));
        Assert.areEqual(0, [SELECT COUNT() FROM Opportunity WHERE Name LIKE 'Renovação Cardex 2027 · Restaurante%']);
        Assert.areEqual(1, [SELECT COUNT() FROM Task], 'Só a tarefa do agente é apagada');

        Contract base = [SELECT Id, Recheio_Renovacao__c FROM Contract WHERE Name = :RecheioReiniciarDemo.CARDEX_BASE];
        Assert.areEqual(o.Id, base.Recheio_Renovacao__c);
        Assert.areEqual(2, [SELECT COUNT() FROM Account WHERE Recheio_Cardex_Vigente__c = :base.Id]);
        Contract arquivado = [SELECT Name, Recheio_Insignia__c FROM Contract WHERE Id != :base.Id];
        Assert.areEqual('Arquivo · Cardex 2027 · Grupo Sabores do Tejo', arquivado.Name);
        Assert.isNull(arquivado.Recheio_Insignia__c);

        Recheio_Limiar_Margem__c l = [SELECT Verde__c, Vermelho__c FROM Recheio_Limiar_Margem__c];
        Assert.areEqual(17, l.Verde__c);
        Assert.areEqual(14, l.Vermelho__c);

        Event reuniao = [SELECT StartDateTime FROM Event WHERE Subject = :RecheioReiniciarDemo.REUNIAO];
        Assert.areEqual(Date.today(), reuniao.StartDateTime.date());
        Assert.areEqual(Date.today().addDays(2), [SELECT ActivityDate FROM Task].ActivityDate);
        Assert.areEqual(Date.today(), [SELECT Recheio_Proxima_Visita__c FROM Account WHERE ParentId = null].Recheio_Proxima_Visita__c);
        Assert.areEqual(Date.today().addDays(13), [SELECT CloseDate FROM Opportunity WHERE Name = 'Ampliação ensaio'].CloseDate);
    }

    @IsTest
    static void eIdempotente() {
        RecheioReiniciarDemo.reiniciar();
        RecheioReiniciarDemo.Resultado r = RecheioReiniciarDemo.reiniciar();

        Assert.isTrue(r.estado.pronta);
        Assert.areEqual(2, r.passos.size(), 'Na segunda vez só repõe a renovação e o Cardex: ' + r.passos);
    }

    @IsTest
    static void avisaSemDadosDaDemo() {
        delete [SELECT Id FROM Opportunity];
        try {
            RecheioReiniciarDemo.estado();
            Assert.fail('Devia avisar que falta a renovação');
        } catch (AuraHandledException e) {
            Assert.isTrue(e.getMessage().contains(RecheioReiniciarDemo.RENOVACAO), e.getMessage());
        }
    }
}
