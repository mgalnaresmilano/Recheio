@IsTest
private class RecheioCardexServiceTest {
    @TestSetup
    static void dados() {
        Account grupo = new Account(Name = 'Grupo Teste, Lda.');
        insert grupo;
        insert new Account(Name = 'Restaurante Teste', ParentId = grupo.Id);
        Opportunity o = new Opportunity(Name = 'Renovação teste', AccountId = grupo.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(30));
        insert o;
        insert new Quote(Name = 'Proposta teste', OpportunityId = o.Id, Pricebook2Id = Test.getStandardPricebookId(),
            Recheio_Vigencia_Inicio__c = Date.newInstance(2027, 1, 1), Recheio_Vigencia_Fim__c = Date.newInstance(2027, 12, 31),
            Recheio_Canal__c = 'Masterchef (entrega)');
    }

    private static Contract contrato() {
        Account grupo = [SELECT Id FROM Account WHERE Name = 'Grupo Teste, Lda.'];
        Contract c = new Contract(AccountId = grupo.Id, StartDate = Date.today(), ContractTerm = 12, Status = 'Draft');
        insert c;
        return c;
    }

    @IsTest
    static void criaDataEAtivaOCardex() {
        Quote q = [SELECT Id FROM Quote LIMIT 1];
        RecheioContratoService.contratoSimulado = contrato().Id;

        Test.startTest();
        RecheioCardexService.gerarCardex(new List<Id>{ q.Id, q.Id });
        Test.stopTest();

        Contract c = [SELECT Name, Status, StartDate, ContractTerm, Recheio_Insignia__c, Recheio_Estado_SAP__c
                      FROM Contract WHERE Id = :RecheioContratoService.contratoSimulado];
        Assert.areEqual('Cardex 2027 · Grupo Teste', c.Name);
        Assert.areEqual('Activated', c.Status);
        Assert.areEqual(Date.newInstance(2027, 1, 1), c.StartDate);
        Assert.areEqual(12, c.ContractTerm);
        Assert.areEqual('Masterchef', c.Recheio_Insignia__c);
        Assert.areEqual('Pendente', c.Recheio_Estado_SAP__c);
        Assert.areEqual(c.Id, [SELECT ContractId FROM Quote WHERE Id = :q.Id].ContractId);
        Assert.areEqual(2, [SELECT COUNT() FROM Account WHERE Recheio_Cardex_Vigente__c = :c.Id],
            'Grupo e restaurante ficam com o Cardex novo');
    }

    @IsTest
    static void naoRepeteSeAPropostaJaTemContrato() {
        Contract c = contrato();
        Quote q = [SELECT Id FROM Quote LIMIT 1];
        update new Quote(Id = q.Id, ContractId = c.Id);
        Assert.isNull(RecheioCardexService.criarCardex(q.Id));
    }

    @IsTest
    static void simulaEnvioParaSap() {
        Contract c = contrato();
        Quote q = [SELECT Id FROM Quote LIMIT 1];
        update new Quote(Id = q.Id, ContractId = c.Id);

        Test.startTest();
        RecheioCardexService.marcarSap(c.Id, 'Enviado');
        System.enqueueJob(new RecheioCardexService.AvancarSap(c.Id, 'Confirmado'));
        Test.stopTest();

        Contract depois = [SELECT Recheio_Estado_SAP__c, Recheio_Envio_SAP__c, Recheio_Referencia_SAP__c FROM Contract WHERE Id = :c.Id];
        Assert.areEqual('Confirmado', depois.Recheio_Estado_SAP__c);
        Assert.isNotNull(depois.Recheio_Envio_SAP__c);
        Assert.isTrue(depois.Recheio_Referencia_SAP__c.startsWith('46'));
        Assert.areEqual('Confirmado', [SELECT Recheio_Estado_SAP__c FROM Quote WHERE Id = :q.Id].Recheio_Estado_SAP__c);
    }

    @IsTest
    static void formatos() {
        Assert.areEqual('4600000105', RecheioCardexService.referenciaSap('00000105'));
        Assert.areEqual('Cardex 2027 · Grupo Sabores do Tejo',
            RecheioCardexService.nomeCardex(Date.newInstance(2027, 1, 1), 'Grupo Sabores do Tejo, Lda.'));
    }
}
