@IsTest
private class RecheioPainelControllerTest {
    @IsTest
    static void devolveContasRenovacoesECardex() {
        Id rt = Schema.SObjectType.Account.getRecordTypeInfosByDeveloperName().get('Recheio_Cliente').getRecordTypeId();
        Account a = new Account(Name = 'Grupo Teste', RecordTypeId = rt);
        insert a;
        Contract c = new Contract(AccountId = a.Id, StartDate = Date.today().addMonths(-11), ContractTerm = 12,
            Status = 'Draft', Recheio_Insignia__c = 'Recheio Cash & Carry', Recheio_N_Artigos__c = 41,
            Recheio_Valor_Anual__c = 179800);
        insert c;
        c.Status = 'Activated';
        update c;
        Opportunity o = new Opportunity(Name = 'Renovação', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(20), Recheio_Tipo__c = 'Renovação de Cardex');
        insert o;

        RecheioPainelController.Registos r = RecheioPainelController.registos();

        Assert.areEqual(a.Id, r.contas.get('Grupo Teste'));
        Assert.areEqual(o.Id, r.renovacoes.get('Grupo Teste'));
        Assert.areEqual(1, r.cardex.size());
        Assert.areEqual(o.Id, r.cardex[0].renovacaoId);
        Assert.areEqual(41, r.cardex[0].artigos);
        Assert.areEqual(0, r.cardex[0].propostasRenovacao);
        Assert.isTrue(r.cardex[0].dias >= 0);
    }
}
