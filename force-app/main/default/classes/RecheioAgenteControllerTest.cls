@IsTest
private class RecheioAgenteControllerTest {
    @TestSetup
    static void dados() {
        RecheioAgenteTestDados.criar();
    }

    @IsTest
    static void agendaVisitasEmDiasUteis() {
        Account a = [SELECT Id FROM Account WHERE Name = 'Restaurante Risco Teste'];

        RecheioAgenteController.Resultado r = RecheioAgenteController.executar('territorio', null, 'agendarVisitas',
            JSON.serialize(new Map<String, Object>{ 'contaIds' => new List<Id>{ a.Id } }));

        Assert.isTrue(r.ok, r.mensagem);
        Assert.areEqual(1, r.afetados);
        Task t = [SELECT Subject, Description, ActivityDate FROM Task WHERE WhatId = :a.Id];
        Assert.isTrue(t.Description.contains(RecheioAgenteContexto.MARCADOR));
        Assert.isTrue(t.ActivityDate > Date.today());
        Assert.isTrue(r.contexto.territorio.visitas[0].agendada, 'A visita agendada fica marcada');
    }

    @IsTest
    static void criaRenovacaoSoQuandoFalta() {
        Account risco = [SELECT Id FROM Account WHERE Name = 'Restaurante Risco Teste'];
        Account grupo = [SELECT Id FROM Account WHERE Name = :RecheioAgenteTestDados.GRUPO];

        RecheioAgenteController.Resultado r = RecheioAgenteController.executar('territorio', null, 'criarRenovacoes',
            JSON.serialize(new Map<String, Object>{ 'contaIds' => new List<Id>{ risco.Id, grupo.Id } }));

        Assert.isTrue(r.ok, r.mensagem);
        Assert.areEqual(1, r.afetados, 'O grupo já tem a renovação aberta');
        Opportunity o = [SELECT Name, Recheio_Tipo__c, StageName, Description FROM Opportunity WHERE Id = :r.registoId];
        Assert.areEqual(RecheioAgenteContexto.TIPO_RENOVACAO, o.Recheio_Tipo__c);
        Assert.isTrue(o.Description.contains(RecheioAgenteContexto.MARCADOR));

        RecheioAgenteController.Resultado outra = RecheioAgenteController.executar('territorio', null, 'criarRenovacoes',
            JSON.serialize(new Map<String, Object>{ 'contaIds' => new List<Id>{ risco.Id } }));
        Assert.isFalse(outra.ok);
    }

    @IsTest
    static void guardaResumoECriaTarefa() {
        Opportunity o = [SELECT Id, AccountId FROM Opportunity WHERE Name = 'Renovação Cardex teste'];

        RecheioAgenteController.Resultado r = RecheioAgenteController.executar('oportunidade', o.Id, 'guardarResumo',
            JSON.serialize(new Map<String, Object>{ 'texto' => 'Resumo do agente' }));
        RecheioAgenteController.Resultado t = RecheioAgenteController.executar('cliente', o.AccountId, 'criarTarefa',
            JSON.serialize(new Map<String, Object>{ 'assunto' => 'Levar amostras', 'descricao' => 'Detergentes', 'dias' => 0 }));

        Assert.isTrue(r.ok, r.mensagem);
        Assert.areEqual('Resumo do agente', [SELECT Recheio_Resumo_Agente__c FROM Opportunity WHERE Id = :o.Id].Recheio_Resumo_Agente__c);
        Assert.isTrue(t.ok, t.mensagem);
        Assert.areEqual('Levar amostras', [SELECT Subject FROM Task WHERE Id = :t.registoId].Subject);

        RecheioAgenteController.Resultado vazio = RecheioAgenteController.executar('oportunidade', o.Id, 'guardarResumo', '{}');
        Assert.isFalse(vazio.ok);
    }

    @IsTest
    static void naoDuplicaAPropostaDaRenovacao() {
        Quote q = RecheioAgenteTestDados.proposta();

        RecheioAgenteController.Resultado r = RecheioAgenteController.executar('oportunidade', q.OpportunityId, 'criarProposta', null);

        Assert.isFalse(r.ok);
        Assert.areEqual(q.Id, r.registoId, 'Devolve a proposta existente para a abrir');
        Assert.isTrue(r.mensagem.contains('já tem a proposta'));
    }

    @IsTest
    static void naoMexeNumaPropostaEmAprovacao() {
        Quote q = RecheioAgenteTestDados.proposta();
        update new Quote(Id = q.Id, RLM_Approval_Status__c = 'Pending');

        RecheioAgenteController.Resultado sub = RecheioAgenteController.executar('proposta', q.Id, 'substituirDescontinuados', null);
        RecheioAgenteController.Resultado adi = RecheioAgenteController.executar('proposta', q.Id, 'adicionarArtigos', null);
        RecheioAgenteController.Resultado aju = RecheioAgenteController.executar('proposta', q.Id, 'ajustarPrecos', '{"linhas":[]}');
        RecheioAgenteController.Resultado env = RecheioAgenteController.executar('proposta', q.Id, 'submeter', null);

        Assert.isFalse(sub.ok);
        Assert.isTrue(sub.mensagem.contains('nova versão'));
        Assert.isFalse(adi.ok);
        Assert.isFalse(aju.ok);
        Assert.isFalse(env.ok, 'Já está em aprovação');
    }

    @IsTest
    static void submeteAComercial() {
        Quote q = RecheioAgenteTestDados.proposta();
        RecheioAgenteController.simularSubmissao = true;

        RecheioAgenteController.Resultado r = RecheioAgenteController.executar('proposta', q.Id, 'submeter',
            JSON.serialize(new Map<String, Object>{ 'comentario' => 'Resumo para a Comercial' }));

        Assert.isTrue(r.ok, r.mensagem);
        Quote depois = [SELECT Recheio_Requer_Aprovacao__c, Opportunity.Recheio_Resumo_Agente__c FROM Quote WHERE Id = :q.Id];
        if (depois.Recheio_Requer_Aprovacao__c) {
            Assert.areEqual('Submetida à Comercial', r.mensagem);
            Assert.areEqual('Resumo para a Comercial', depois.Opportunity.Recheio_Resumo_Agente__c);
        } else {
            Assert.areEqual('Não requer aprovação', r.mensagem);
        }
    }

    @IsTest
    static void acoesComPlaceSalesTransactionDevolvemResultado() {
        Quote q = RecheioAgenteTestDados.proposta();
        Opportunity semProposta = [SELECT Id FROM Opportunity WHERE Name = 'Pedido pontual teste'];
        String ajustes = JSON.serialize(new Map<String, Object>{
            'ajustes' => new List<Object>{ new Map<String, Object>{ 'sku' => 'RCH-T2', 'preco' => 20.70 } },
            'motivo' => 'Pedido da Marta'
        });

        List<RecheioAgenteController.Resultado> rs = new List<RecheioAgenteController.Resultado>{
            RecheioAgenteController.executar('proposta', q.Id, 'substituirDescontinuados', null),
            RecheioAgenteController.executar('proposta', q.Id, 'adicionarArtigos', null),
            RecheioAgenteController.executar('proposta', q.Id, 'ajustarPrecos',
                JSON.serialize(new Map<String, Object>{ 'linhas' => new List<Object>{
                    new Map<String, Object>{ 'linhaId' => [SELECT Id FROM QuoteLineItem LIMIT 1].Id, 'preco' => 50 } } })),
            RecheioAgenteController.executar('proposta', q.Id, 'criarVersao', ajustes),
            RecheioAgenteController.executar('oportunidade', semProposta.Id, 'criarProposta', null),
            RecheioAgenteController.executar('proposta', q.Id, 'inexistente', null)
        };

        for (RecheioAgenteController.Resultado r : rs) {
            Assert.isNotNull(r);
            Assert.isTrue(r.ok || String.isNotBlank(r.mensagem), 'Um erro vem sempre explicado');
        }
        Assert.isFalse(rs[4].ok, 'Sem Cardex anterior não há renovação');
        Assert.isFalse(rs[5].ok);
    }

    @IsTest
    static void auxiliares() {
        Contract c = [SELECT Id FROM Contract LIMIT 1];
        List<RecheioPropostaService.Linha> linhas = RecheioAgenteController.linhasDoCardex(c.Id);
        Assert.areEqual(3, linhas.size());
        Assert.areEqual(1, linhas[0].quantidade, 'Sem proposta adjudicada, cada artigo entra com 1 unidade');

        Assert.areEqual('Proposta Masterchef', RecheioAgenteController.modeloDocumento('Masterchef (entrega)'));
        Assert.areEqual('Proposta Recheio', RecheioAgenteController.modeloDocumento('Cash & Carry'));
        Assert.isTrue(RecheioAgenteController.numeroProposta().startsWith('PRO-' + Date.today().year() + '-'));
        // 28/11/2026 é sábado: o próximo dia útil é segunda, 30/11
        Assert.areEqual(Date.newInstance(2026, 11, 30), RecheioAgenteController.proximoDiaUtil(Date.newInstance(2026, 11, 27)));
        Assert.areEqual(Date.newInstance(2026, 11, 30), RecheioAgenteController.proximoDiaUtil(Date.newInstance(2026, 11, 28)));
        Assert.areEqual(Date.newInstance(2026, 12, 1), RecheioAgenteController.proximoDiaUtil(Date.newInstance(2026, 11, 30)));
    }

    @IsTest
    static void formataEmPortugues() {
        Assert.areEqual('20,50 €', RecheioAgenteController.euro(20.5));
        Assert.areEqual('3684,00 €', RecheioAgenteController.euro(3684));
        Assert.areEqual('181\u00A0724,40 €', RecheioAgenteController.euro(181724.4));
        Assert.areEqual('−1,05 €', RecheioAgenteController.euro(-1.05));
        Assert.areEqual('26,6 %', RecheioAgenteController.pct(26.55));
        Assert.areEqual('05/01/2027', RecheioAgenteController.data(Date.newInstance(2027, 1, 5)));
    }
}
