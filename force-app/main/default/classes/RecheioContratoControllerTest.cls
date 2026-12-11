@IsTest
private class RecheioContratoControllerTest {
    @TestSetup
    static void dados() {
        RecheioAgenteTestDados.criar();
        Quote q = RecheioAgenteTestDados.proposta();
        update new Quote(Id = q.Id, Recheio_Vigencia_Inicio__c = Date.newInstance(2027, 1, 1),
            Recheio_Vigencia_Fim__c = Date.newInstance(2027, 12, 31));
    }

    private static Quote proposta() {
        return [SELECT Id, AccountId FROM Quote WHERE Name = 'PRO-T · v1' LIMIT 1];
    }

    private static Id criar(Quote q) {
        update new Quote(Id = q.Id, RLM_Approval_Status__c = 'Approved');
        Contract c = new Contract(AccountId = q.AccountId, StartDate = Date.today(), ContractTerm = 12, Status = 'Draft');
        insert c;
        RecheioContratoService.contratoSimulado = c.Id;
        return RecheioContratoController.criarContrato(q.Id).id;
    }

    @IsTest
    static void botaoMostraOMotivoEDepoisOContrato() {
        Quote q = proposta();
        RecheioContratoController.EstadoProposta antes = RecheioContratoController.estadoProposta(q.Id);
        Assert.isFalse(antes.podeCriar);
        Assert.areEqual('A proposta precisa da aprovação da Comercial antes do contrato.', antes.motivo);
        Assert.areEqual(3, antes.artigos);
        Assert.areEqual('Requer aprovação', antes.aprovacao);

        Id contratoId = criar(q);
        RecheioContratoController.EstadoProposta depois = RecheioContratoController.estadoProposta(q.Id);
        Assert.isFalse(depois.podeCriar);
        Assert.areEqual(contratoId, depois.contratoId);
        Assert.isNotNull(depois.contratoNumero);
    }

    @IsTest
    static void criarSemAprovacaoDevolveOMotivo() {
        try {
            RecheioContratoController.criarContrato(proposta().Id);
            Assert.fail('Sem aprovação não cria');
        } catch (AuraHandledException e) {
            Assert.areEqual('A proposta precisa da aprovação da Comercial antes do contrato.', e.getMessage());
        }
    }

    @IsTest
    static void painelTemOContratoAsLinhasEAsMargens() {
        Id contratoId = criar(proposta());
        RecheioContratoController.Painel p = RecheioContratoController.painel(contratoId);
        Assert.areEqual(contratoId, p.contrato.id);
        Assert.areEqual('Draft', p.contrato.estado);
        Assert.areEqual(3, p.contrato.artigos);
        Assert.areEqual(2, p.contrato.restaurantes);
        Assert.areEqual('Por enviar', p.contrato.estadoAssinatura);
        Assert.areEqual(3, p.linhas.size());
        Assert.isNotNull(p.linhas[0].custo);
        Assert.isNotNull(p.clausulas);
        Assert.isTrue(p.documentos.isEmpty());

        try {
            RecheioContratoController.enviarAssinatura(contratoId);
            Assert.fail('Sem documento não se envia');
        } catch (AuraHandledException e) {
            Assert.areEqual('Gere primeiro o documento do contrato.', e.getMessage());
        }
        try {
            RecheioContratoController.gerarDocumento(contratoId);
            RecheioContratoController.gerarRevisaoInterna(contratoId);
        } catch (AuraHandledException e) {
            Assert.isTrue(e.getMessage().contains('modelo'), e.getMessage());
        }
    }
}
