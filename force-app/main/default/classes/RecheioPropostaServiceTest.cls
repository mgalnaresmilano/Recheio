@IsTest
private class RecheioPropostaServiceTest {
    @IsTest
    static void descontoParaChegarAoPreco() {
        Assert.areEqual(0.80, RecheioPropostaService.descontoUnitario(5.99, 5.19));
        Assert.areEqual(0, RecheioPropostaService.descontoUnitario(5.99, null));
        Assert.areEqual(0, RecheioPropostaService.descontoUnitario(5.99, 6.50), 'Acima do PVP não há desconto');
    }

    @IsTest
    static void faltaPrecoDoArtigo() {
        Account a = new Account(Name = 'Cliente teste');
        insert a;
        Opportunity o = new Opportunity(Name = 'Op', AccountId = a.Id, StageName = 'Identificação',
            CloseDate = Date.today().addDays(30));
        insert o;
        try {
            RecheioPropostaService.criar(o.Id, 'Q', new List<RecheioPropostaService.Linha>{
                new RecheioPropostaService.Linha('RCH-NAO-EXISTE', 1, null)
            });
            Assert.fail('Devia falhar sem preço');
        } catch (RecheioPropostaService.RecheioPropostaException e) {
            Assert.isTrue(e.getMessage().contains('RCH-NAO-EXISTE'));
        }
    }
}
