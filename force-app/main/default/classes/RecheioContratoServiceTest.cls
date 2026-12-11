@IsTest
private class RecheioContratoServiceTest {
    @TestSetup
    static void dados() {
        RecheioAgenteTestDados.criar();
        Quote q = RecheioAgenteTestDados.proposta();
        update new Quote(Id = q.Id, Recheio_Vigencia_Inicio__c = Date.newInstance(2027, 1, 1),
            Recheio_Vigencia_Fim__c = Date.newInstance(2027, 12, 31), Recheio_Loja__c = 'Alfragide');
        Account grupo = [SELECT Id FROM Account WHERE Name = :RecheioAgenteTestDados.GRUPO];
        update new Account(Id = grupo.Id, Recheio_Condicao_Pagamento__c = '30 dias');
    }

    private static Quote proposta() {
        return [SELECT Id, OpportunityId, AccountId, TotalPrice FROM Quote WHERE Name = 'PRO-T · v1' LIMIT 1];
    }

    private static Id rascunho() {
        Contract c = new Contract(AccountId = proposta().AccountId, StartDate = Date.today(), ContractTerm = 12, Status = 'Draft');
        insert c;
        RecheioContratoService.contratoSimulado = c.Id;
        return c.Id;
    }

    private static void aprovar(Quote q) {
        update new Quote(Id = q.Id, RLM_Approval_Status__c = 'Approved');
    }

    @IsTest
    static void exigeAAprovacaoDaComercial() {
        Quote q = proposta();
        update new Quote(Id = q.Id, RLM_Approval_Status__c = 'Pending');
        Assert.areEqual('A proposta aguarda a aprovação da Comercial.', RecheioContratoService.bloqueio(q.Id));
        update new Quote(Id = q.Id, RLM_Approval_Status__c = null);
        Assert.areEqual('A proposta precisa da aprovação da Comercial antes do contrato.', RecheioContratoService.bloqueio(q.Id));
        aprovar(q);
        Assert.isNull(RecheioContratoService.bloqueio(q.Id));
    }

    @IsTest
    static void bloqueiaVersaoAntigaERecusada() {
        Quote q = proposta();
        aprovar(q);
        insert new Quote(Name = 'PRO-T · v2', OpportunityId = q.OpportunityId, Recheio_Versao__c = 2);
        Assert.areEqual('Há uma versão mais recente da proposta (v2).', RecheioContratoService.bloqueio(q.Id));
        update new Quote(Id = q.Id, RLM_Approval_Status__c = 'Rejected');
        Assert.areEqual('A proposta foi recusada.', RecheioContratoService.bloqueio(q.Id));
    }

    @IsTest
    static void criaOContratoComTodosOsCampos() {
        Quote q = proposta();
        aprovar(q);
        Id contratoId = rascunho();
        Contact decisor = [SELECT Id FROM Contact WHERE LastName = 'Sousa'];

        Test.startTest();
        Assert.areEqual(contratoId, RecheioContratoService.criar(q.Id));
        Test.stopTest();

        Contract c = [
            SELECT Name, Status, RecordType.DeveloperName, StartDate, ContractTerm, SourceQuoteId, SourceOpportunityId,
                   Recheio_N_Artigos__c, Recheio_Valor_Anual__c, Recheio_Valor_PVP__c, Recheio_Desconto_Medio__c,
                   Recheio_Restaurantes__c, Recheio_Loja__c, Recheio_Canal__c, Recheio_Proposta_Versao__c, Recheio_Decisor__c,
                   Recheio_Signatario__c, Recheio_Condicao_Pagamento__c, Recheio_Prazo_Pagamento__c, Recheio_Teto_Revisao__c,
                   Recheio_Rappel__c, Recheio_Volume_Rappel__c, Recheio_Estado_Assinatura__c, Recheio_Modelo_Documento__c,
                   Recheio_Insignia__c
            FROM Contract WHERE Id = :contratoId
        ];
        Assert.areEqual('Draft', c.Status);
        Assert.areEqual('ContractLifecycleManagement', c.RecordType.DeveloperName);
        Assert.areEqual('Cardex 2027 · ' + RecheioAgenteTestDados.GRUPO, c.Name);
        Assert.areEqual(Date.newInstance(2027, 1, 1), c.StartDate);
        Assert.areEqual(12, c.ContractTerm);
        Assert.areEqual(q.Id, c.SourceQuoteId);
        Assert.areEqual(q.OpportunityId, c.SourceOpportunityId);
        Assert.areEqual(3, c.Recheio_N_Artigos__c);
        Assert.areEqual(q.TotalPrice, c.Recheio_Valor_Anual__c);
        Assert.isTrue(c.Recheio_Valor_PVP__c > c.Recheio_Valor_Anual__c, 'O PVP é maior que o preço do Cardex');
        Assert.isTrue(c.Recheio_Desconto_Medio__c > 0);
        Assert.areEqual(2, c.Recheio_Restaurantes__c);
        Assert.areEqual('Alfragide', c.Recheio_Loja__c);
        Assert.areEqual('Cash & Carry', c.Recheio_Canal__c);
        Assert.areEqual(1, c.Recheio_Proposta_Versao__c);
        Assert.areEqual(decisor.Id, c.Recheio_Decisor__c);
        Assert.isNotNull(c.Recheio_Signatario__c);
        Assert.areEqual('30 dias da data da fatura', c.Recheio_Condicao_Pagamento__c);
        Assert.areEqual(30, c.Recheio_Prazo_Pagamento__c);
        Assert.areEqual(RecheioContratoService.TETO_REVISAO, c.Recheio_Teto_Revisao__c);
        Assert.areEqual(RecheioContratoService.RAPPEL, c.Recheio_Rappel__c);
        Assert.isNotNull(c.Recheio_Volume_Rappel__c);
        Assert.areEqual('Por enviar', c.Recheio_Estado_Assinatura__c);
        Assert.areEqual(RecheioContratoService.MODELO_CLIENTE, c.Recheio_Modelo_Documento__c);
        Assert.areEqual('Recheio Cash & Carry', c.Recheio_Insignia__c);
        Assert.areEqual(contratoId, [SELECT ContractId FROM Quote WHERE Id = :q.Id].ContractId);
    }

    @IsTest
    static void naoCriaDoisContratosParaAMesmaProposta() {
        Quote q = proposta();
        aprovar(q);
        Id contratoId = rascunho();
        RecheioContratoService.criar(q.Id);
        Assert.isTrue(RecheioContratoService.bloqueio(q.Id).startsWith('A proposta já tem o contrato'));
        Assert.areEqual(contratoId, RecheioContratoService.contratoDe(q.Id).Id);
        try {
            RecheioContratoService.criar(q.Id);
            Assert.fail('Devia recusar o segundo contrato');
        } catch (RecheioContratoService.RecheioContratoException e) {
            Assert.isTrue(e.getMessage().contains('já tem o contrato'));
        }
    }

    @IsTest
    static void assinaturaAtivaOCardex() {
        Quote q = proposta();
        aprovar(q);
        Id contratoId = rascunho();
        RecheioContratoService.criar(q.Id);

        Test.startTest();
        RecheioContratoService.avancar(contratoId, 'Draft', 'Awaiting Signature');
        Assert.areEqual('Awaiting Signature', [SELECT Status FROM Contract WHERE Id = :contratoId].Status);
        System.enqueueJob(new RecheioContratoService.AvancarAssinatura(contratoId, 'Assinado'));
        Test.stopTest();

        Contract c = [
            SELECT Status, Recheio_Estado_Assinatura__c, Recheio_Data_Assinatura__c, CustomerSignedId, CompanySignedId,
                   CustomerSignedDate, Recheio_Estado_SAP__c, Recheio_Decisor__c, Recheio_Signatario__c
            FROM Contract WHERE Id = :contratoId
        ];
        Assert.areEqual('Activated', c.Status);
        Assert.areEqual('Assinado', c.Recheio_Estado_Assinatura__c);
        Assert.isNotNull(c.Recheio_Data_Assinatura__c);
        Assert.areEqual(c.Recheio_Decisor__c, c.CustomerSignedId);
        Assert.areEqual(c.Recheio_Signatario__c, c.CompanySignedId);
        Assert.areEqual(Date.today(), c.CustomerSignedDate);
        Assert.areEqual('Pendente', c.Recheio_Estado_SAP__c);
        Assert.areEqual('Accepted', [SELECT Status FROM Quote WHERE Id = :q.Id].Status);
        Assert.areEqual(3, [SELECT COUNT() FROM Account WHERE Recheio_Cardex_Vigente__c = :contratoId],
            'Grupo e restaurantes ficam com o Cardex novo');
    }

    @IsTest
    static void envioPedeODocumento() {
        Quote q = proposta();
        aprovar(q);
        Id contratoId = rascunho();
        RecheioContratoService.criar(q.Id);
        try {
            RecheioContratoService.enviarAssinatura(contratoId);
            Assert.fail('Sem documento não se envia');
        } catch (RecheioContratoService.RecheioContratoException e) {
            Assert.areEqual('Gere primeiro o documento do contrato.', e.getMessage());
        }
        try {
            RecheioContratoService.avancar(contratoId, 'Rascunho', 'Signed');
            Assert.fail('Estado desconhecido');
        } catch (RecheioContratoService.RecheioContratoException e) {
            Assert.isTrue(e.getMessage().contains('não pode passar'));
        }
        String erro = RecheioContratoService.gerarDocumento(contratoId);
        Assert.isTrue(erro == null || erro.contains(RecheioContratoService.MODELO_CLIENTE));
    }

    @IsTest
    static void formatos() {
        Assert.areEqual('pronto pagamento', RecheioContratoService.textoPagamento('Pronto pagamento'));
        Assert.areEqual('pronto pagamento', RecheioContratoService.textoPagamento(null));
        Assert.areEqual('60 dias da data da fatura', RecheioContratoService.textoPagamento('60 dias'));
        Assert.areEqual(0, RecheioContratoService.prazoPagamento('Pronto pagamento'));
        Assert.areEqual(90, RecheioContratoService.prazoPagamento('90 dias'));
        Assert.areEqual(190000, RecheioContratoService.volumeRappel(181064.46));
        Assert.isNull(RecheioContratoService.volumeRappel(0));
        Assert.isTrue(Pattern.matches('[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}', RecheioContratoService.envelope()));
        Assert.areEqual(6, RecheioContratoService.CAMINHO.size());
    }
}
