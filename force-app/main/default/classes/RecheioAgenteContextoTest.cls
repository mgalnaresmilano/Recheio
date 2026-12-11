@IsTest
private class RecheioAgenteContextoTest {
    @TestSetup
    static void dados() {
        RecheioAgenteTestDados.criar();
    }

    @IsTest
    static void territorioComVisitasCardexEFugas() {
        RecheioAgenteContexto.Contexto c = RecheioAgenteController.contexto('territorio', null);

        RecheioAgenteContexto.Territorio t = c.territorio;
        Assert.areEqual(2, t.clientes, 'Só as contas de topo contam como clientes');
        Assert.areEqual(1, t.emRisco);
        Assert.areEqual(2, t.cardex.size());
        Assert.areEqual('Restaurante Risco Teste', t.cardex[0].conta, 'O Cardex mais próximo do fim vem primeiro');
        Assert.isTrue(t.cardex[0].semProposta);
        Assert.isNotNull(t.cardex[1].renovacaoId);
        Assert.isFalse(t.visitas.isEmpty());
        Assert.areEqual('Restaurante Risco Teste', t.visitas[0].conta);
        Assert.isTrue(t.visitas[0].motivo.contains('Cardex'));
        Assert.isFalse(t.fugas.isEmpty());
        Assert.isTrue(t.margemEmRisco > 0);
        Boolean temCardex = false;
        for (RecheioAgenteContexto.Fuga f : t.fugas) {
            temCardex |= f.tipo == 'Cardex';
        }
        Assert.isTrue(temCardex, 'A renovação sem proposta tem linhas abaixo do mínimo');
        Assert.areEqual(1, t.agenda.size(), 'A reunião de hoje está na agenda');
    }

    @IsTest
    static void clienteComCardexESugestoes() {
        Account grupo = [SELECT Id FROM Account WHERE Name = :RecheioAgenteTestDados.GRUPO];

        RecheioAgenteContexto.Cliente c = RecheioAgenteController.contexto('cliente', grupo.Id).cliente;

        Assert.isNotNull(c.conta);
        Assert.areEqual(3, c.topCardex.size());
        Assert.isTrue(c.linhasVermelho >= 1, 'Bacalhau e azeite ficam abaixo do mínimo');
        Assert.isFalse(c.sugestoes.isEmpty(), 'O grupo não compra detergentes');
        RecheioAgenteContexto.Artigo d = c.sugestoes[0];
        Assert.areEqual('RCH-T5', d.sku);
        Assert.areEqual(24, d.quantidade, '12 por restaurante × 2 restaurantes');
        Assert.isTrue(d.markup >= 17);
    }

    @IsTest
    static void renovacaoComDescontinuadosEPedido() {
        Opportunity o = [SELECT Id FROM Opportunity WHERE Name = 'Renovação Cardex teste'];

        RecheioAgenteContexto.Renovacao r = RecheioAgenteController.contexto('oportunidade', o.Id).renovacao;

        Assert.areEqual(3, r.insight.totalArtigosCardex);
        Assert.areEqual(1, r.descontinuados.size());
        Assert.areEqual('RCH-T4', r.descontinuados[0].substitutoSku);
        Assert.areEqual(2.6, r.descontinuados[0].substitutoPvp);
        Assert.areEqual(1, r.abaixoCusto, 'O bacalhau está abaixo do custo');
        Assert.isNotNull(r.pedido);
        Assert.areEqual(2, r.pedido.artigos.size());
        Assert.areEqual('Marta Sousa', r.contacto);
        Assert.areEqual('Reunião de renovação', r.reuniao);
        Assert.areEqual(2, r.restaurantes);
        Assert.isFalse(r.sugestoes.isEmpty());
        Assert.areEqual(0, r.propostas);
    }

    @IsTest
    static void propostaComLinhasDescontinuadosEDetergentes() {
        Quote q = RecheioAgenteTestDados.proposta();

        RecheioAgenteContexto.Proposta p = RecheioAgenteController.contexto('proposta', q.Id).proposta;

        Assert.areEqual(3, p.linhas.size());
        Assert.isTrue(p.editavel);
        Assert.areEqual(1, p.descontinuados.size());
        Assert.isNotNull(p.descontinuados[0].linhaId);
        Assert.areEqual(1, p.detergentes.size());
        Assert.isNotNull(p.pedido);
        Assert.areEqual(2, p.pedido.linhas.size(), 'Os dois artigos do email estão na proposta');
        Assert.isTrue(p.nVermelho >= 1);
        Assert.isNotNull(p.markup);
        Assert.areEqual('Cardex teste', p.cardex, 'Sem contrato, o Cardex é o da oportunidade');
        RecheioAgenteContexto.Linha bacalhau = p.pedido.linhas[0];
        Assert.areEqual(53.70, bacalhau.precoMinimo);
        Assert.areEqual(46.96, bacalhau.precoCardex, 'O Preço Cardex vem do Cardex anterior da oportunidade');
    }

    @IsTest
    static void propostaComMargemEquivalentesEReforcos() {
        Quote q = RecheioAgenteTestDados.proposta();
        RecheioAgenteTestDados.equivalente(q.Id);

        RecheioAgenteContexto.Proposta p = RecheioAgenteController.contexto('proposta', q.Id).proposta;

        Assert.areEqual(22, p.margemObjetivo.intValue(), 'Objetivo do Cash & Carry');
        Assert.areEqual(RecheioAgenteContexto.margem(p.total, p.custo), p.margem);
        Assert.areEqual(1, p.equivalentes.size(), 'O bacalhau e o azeite estão em negociação');
        RecheioAgenteContexto.Equivalente e = p.equivalentes[0];
        Assert.areEqual('RCH-T6', e.sku);
        Assert.areEqual('RCH-T7', e.equivalente.sku);
        Assert.areEqual(1.28, e.equivalente.preco, '8 % sobre o PVP de 1,39 €');
        Assert.areEqual(100, e.equivalente.quantidade, 'Mantém a quantidade da linha');
        Assert.areEqual(70.00, e.ganho, '(1,28 − 0,96) − (2,17 − 2,55) por unidade');
        Assert.areEqual(-89.00, e.variacao, 'O cliente paga menos');

        Set<String> skus = new Set<String>();
        for (RecheioAgenteContexto.Artigo a : p.reforcos) {
            Assert.isTrue(a.margem > p.margem, a.nome + ' sobe a margem');
            skus.add(a.sku);
        }
        Assert.isTrue(skus.contains('RCH-T5'), 'O detergente sobe a margem');
        Assert.isFalse(skus.contains('RCH-T4'), 'O substituto do descontinuado entra pela troca');
        Assert.isFalse(skus.contains('RCH-T7'), 'O equivalente entra pela troca');
    }

    @IsTest
    static void regrasAuxiliares() {
        Assert.areEqual('leite condensado', RecheioAgenteContexto.tipoArtigo('Leite condensado cozido Nestlé 397 g'));
        Assert.areEqual('café grão', RecheioAgenteContexto.tipoArtigo('Café em grão Delta Lote Chávena 1 kg'));
        Assert.areNotEqual(RecheioAgenteContexto.tipoArtigo('Mostarda Dona Sarah 4,75 kg'),
            RecheioAgenteContexto.tipoArtigo('Ketchup Dona Sarah 4,75 kg'));
        Assert.isNull(RecheioAgenteContexto.tipoArtigo(null));
        Assert.areEqual(20.0, RecheioAgenteContexto.margem(100, 80));
        Assert.isNull(RecheioAgenteContexto.margem(0, 80));
        Assert.isTrue(RecheioAgenteContexto.editavel('Draft', null));
        Assert.isTrue(RecheioAgenteContexto.editavel('Draft', 'Rejected'));
        Assert.isFalse(RecheioAgenteContexto.editavel('Draft', 'Pending'));
        Assert.isFalse(RecheioAgenteContexto.editavel('Approved', 'Approved'));
        Assert.areEqual(0, RecheioAgenteContexto.lacunaMargem(1000, 18, 17));
        Assert.areEqual(15, RecheioAgenteContexto.lacunaMargem(1000, 15, 17));
        List<String> artigos = RecheioAgenteContexto.artigosDoTexto('Olá\n- Um artigo\n-sem espaço\n - Outro\nFim');
        Assert.areEqual(new List<String>{ 'Um artigo', 'Outro' }, artigos);
        Assert.isTrue(RecheioAgenteContexto.artigosDoTexto(null).isEmpty());
    }
}
