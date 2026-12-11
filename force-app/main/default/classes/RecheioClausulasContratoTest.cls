@IsTest
private class RecheioClausulasContratoTest {
    @IsTest
    static void tokensTomamOsValoresDoContrato() {
        RecheioClausulasContrato.Token fusao = new RecheioClausulasContrato.Token();
        fusao.nome = 'Cliente';
        fusao.tipo = 'Merge';
        fusao.valor = 'Grupo & Filhos';
        RecheioClausulasContrato.Token marcador = new RecheioClausulasContrato.Token();
        marcador.nome = 'Foro competente';
        marcador.tipo = 'Placeholder';
        marcador.valor = 'comarca de Lisboa';
        RecheioClausulasContrato.Token vazio = new RecheioClausulasContrato.Token();
        vazio.nome = 'Loja';
        vazio.tipo = 'Merge';
        String html = RecheioClausulasContrato.resolver(
            '<p>{{Cliente}} elege o foro da <<Foro competente>> na loja de {{Loja}}.</p>',
            new List<RecheioClausulasContrato.Token>{ fusao, marcador, vazio }
        );
        Assert.areEqual('<p><b>Grupo &amp; Filhos</b> elege o foro da <b>comarca de Lisboa</b> na loja de <b>—</b>.</p>', html);

        Contract c = new Contract(Name = 'Cardex 2027 · Teste', StartDate = Date.newInstance(2027, 1, 1),
            Recheio_Valor_Anual__c = 181064.46, Recheio_Rappel__c = 1.5, Recheio_N_Artigos__c = 84);
        Map<String, String> v = RecheioClausulasContrato.valores(c);
        Assert.areEqual('181 064,46 €', v.get('ValorAnual'));
        Assert.areEqual('1,5', v.get('Rappel'));
        Assert.areEqual('84', v.get('NumeroArtigos'));
        Assert.areEqual('01/01/2027', v.get('VigenciaInicio'));
        Assert.areEqual('950,00 €', RecheioClausulasContrato.euro(950));
        Assert.areEqual('1 234 567,50 €', RecheioClausulasContrato.euro(1234567.5));
        Assert.areEqual('3,0', RecheioClausulasContrato.decimal1(3));
    }

    @IsTest
    static void htmlNumeraSecoesEClausulas() {
        RecheioClausulasContrato.Clausula a = clausula('1.1', 'Cardex e preços', 'Objeto', '<p>Texto <b>A</b>.</p>');
        RecheioClausulasContrato.Clausula b = clausula('1.2', 'Cardex e preços', 'Preços', 'Texto B.');
        RecheioClausulasContrato.Clausula c = clausula('2.1', 'Pagamento e rappel', 'Pagamento', '<p>Texto C.</p>');
        String html = RecheioClausulasContrato.html(new List<RecheioClausulasContrato.Clausula>{ a, b, c });

        Assert.areEqual(2, html.countMatches('font-size: 13px;'), 'um título por secção');
        Assert.isTrue(html.contains('1.&nbsp;&nbsp;CARDEX E PREÇOS'));
        Assert.isTrue(html.contains('2.&nbsp;&nbsp;PAGAMENTO E RAPPEL'));
        Assert.isTrue(html.contains('>1.2</span>'));
        Assert.isTrue(html.contains('<p style="text-align: justify;"><span style="font-size: 12px;">Texto B.</span></p>'), html);
        Assert.isTrue(html.contains('Texto <b>A</b>.'));
    }

    @IsTest
    static void atualizarGuardaAsClausulasAtivasNoContrato() {
        clausulaAtiva('<p>Pagamento com o cartão Recheio.</p>');
        Contract contrato = contrato();

        Test.startTest();
        RecheioClausulasContrato.atualizar(contrato.Id);
        Test.stopTest();

        Assert.areEqual(1, RecheioClausulasContrato.ativas());
        String html = [SELECT Recheio_Clausulas__c FROM Contract WHERE Id = :contrato.Id].Recheio_Clausulas__c;
        Assert.isTrue(html.contains('PAGAMENTO E RAPPEL'), html);
        Assert.isTrue(html.contains('Pagamento teste'), html);
        Assert.isTrue(html.contains('Pagamento com o cartão Recheio.'), html);
    }

    @IsTest
    static void associaAsClausulasAoModeloEAVersaoDoDocumentoDoCliente() {
        DocumentClause d = clausulaAtiva('<p>Pagamento a 30 dias &amp; rappel <b>anual</b>.</p><p>Segundo parágrafo.</p>');
        Contract contrato = contrato();
        DocumentTemplate modelo = modelo();

        Test.startTest();
        ContractDocumentVersion versao = new ContractDocumentVersion(Name = 'Version 1', ContractId = contrato.Id, Status = 'Draft',
            VersionNumber = 1, DocumentTemplateId = modelo.Id);
        insert versao;
        Test.stopTest();

        List<DocumentAuthoredContent> associadas = [
            SELECT Name, ReferenceObjectRecordType, ContentType, ContentGenerationSource, StandardContentObjectId, Content, IsReviewed
            FROM DocumentAuthoredContent WHERE ReferenceObjectId = :versao.Id
        ];
        Assert.areEqual(1, associadas.size(), 'uma por cláusula ativa');
        DocumentAuthoredContent a = associadas[0];
        Assert.areEqual('1.1 Pagamento teste', a.Name);
        Assert.areEqual(d.Id, a.StandardContentObjectId);
        Assert.areEqual('ContractDocumentVersion', a.ReferenceObjectRecordType);
        Assert.areEqual('StandardDocumentClause', a.ContentType);
        Assert.areEqual('StandardContent', a.ContentGenerationSource);
        Assert.isTrue(a.IsReviewed);
        Assert.isTrue(a.Content.startsWith('Pagamento a 30 dias & rappel anual.'), a.Content);
        Assert.isTrue(a.Content.endsWith('Segundo parágrafo.'), a.Content);
        Assert.isFalse(a.Content.contains('<'), a.Content);

        List<DocumentAuthoredContent> doModelo = [
            SELECT Name, ReferenceObjectRecordType, ContentType, ContentGenerationSource, StandardContentObjectId, IsReviewed
            FROM DocumentAuthoredContent WHERE ReferenceObjectId = :modelo.Id
        ];
        Assert.areEqual(1, doModelo.size(), 'o componente de documento lista as cláusulas do modelo');
        Assert.areEqual('1.1 Pagamento teste', doModelo[0].Name);
        Assert.areEqual(d.Id, doModelo[0].StandardContentObjectId);
        Assert.areEqual('DocumentTemplate', doModelo[0].ReferenceObjectRecordType);
        Assert.areEqual('StandardDocumentClause', doModelo[0].ContentType);
        Assert.areEqual('StandardContent', doModelo[0].ContentGenerationSource);
        Assert.isTrue(doModelo[0].IsReviewed);
        Assert.areEqual(0, RecheioClausulasContrato.associar(new Set<Id>{ versao.Id }), 'o modelo e a versão já têm as cláusulas');
    }

    @IsTest
    static void modeloSegueAsClausulasAtivasDaBiblioteca() {
        DocumentClause ativa = clausulaAtiva('<p>Pagamento com o cartão Recheio.</p>');
        DocumentTemplate modelo = modelo();
        DocumentClauseSet outro = new DocumentClauseSet(Name = 'Recheio rascunho teste', DefaultLanguage = 'pt_BR',
            Category = [SELECT Category FROM DocumentClauseSet WHERE Id = :ativa.DocumentClauseSetId].Category);
        insert outro;
        DocumentClause rascunho = new DocumentClause(Name = 'Rascunho teste', DocumentClauseSetId = outro.Id, Language = 'pt_BR',
            Format = 'Rich_Text', Content = '<p>Rascunho.</p>', Status = 'Draft');
        insert rascunho;
        insert new DocumentAuthoredContent(Name = 'Rascunho teste', ReferenceObjectId = modelo.Id,
            ReferenceObjectRecordType = 'DocumentTemplate', ContentType = 'StandardDocumentClause',
            ContentGenerationSource = 'StandardContent', StandardContentObjectType = 'DocumentClause',
            StandardContentObjectId = rascunho.Id, DocAuthoredContentIdentifier = UUID.randomUUID().toString());

        Assert.areEqual(1, RecheioClausulasContrato.associarAoModelo());
        Assert.areEqual(0, RecheioClausulasContrato.associarAoModelo(), 'idempotente');

        List<DocumentAuthoredContent> doModelo = [
            SELECT StandardContentObjectId FROM DocumentAuthoredContent WHERE ReferenceObjectId = :modelo.Id
        ];
        Assert.areEqual(1, doModelo.size(), 'retira a cláusula que não está ativa');
        Assert.areEqual(ativa.Id, doModelo[0].StandardContentObjectId);
    }

    @IsTest
    static void naoAssociaVersoesDeOutrosModelos() {
        clausulaAtiva('<p>Pagamento com o cartão Recheio.</p>');
        Contract contrato = contrato();
        ContractDocumentVersion versao = new ContractDocumentVersion(Name = 'Version 1', ContractId = contrato.Id, Status = 'Draft',
            VersionNumber = 1);
        insert versao;
        Assert.areEqual(0, [SELECT COUNT() FROM DocumentAuthoredContent WHERE ReferenceObjectId = :versao.Id]);
    }

    private static DocumentClause clausulaAtiva(String conteudo) {
        ClauseCatgConfiguration cat = [SELECT Id FROM ClauseCatgConfiguration WHERE DeveloperName = 'Recheio_Pagamento' LIMIT 1];
        DocumentClauseSet s = new DocumentClauseSet(Name = 'Recheio Pagamento teste', Category = String.valueOf(cat.Id).left(15),
            DefaultLanguage = 'pt_BR');
        insert s;
        DocumentClause d = new DocumentClause(Name = 'Pagamento teste', DocumentClauseSetId = s.Id, Language = 'pt_BR',
            Format = 'Rich_Text', Content = conteudo, Status = 'Draft');
        insert d;
        d.Status = 'Active';
        update d;
        return d;
    }

    private static DocumentTemplate modelo() {
        DocumentTemplate modelo = new DocumentTemplate(Name = 'Recheio_Teste_Clausulas', Type = 'MicrosoftWord',
            TokenMappingType = 'JSON', TokenMappingMethodType = 'OmniDataTransform', UsageType = 'Contract_Lifecycle_Management');
        insert modelo;
        RecheioClausulasContrato.modeloCliente = modelo.Name;
        return modelo;
    }

    private static Contract contrato() {
        Account conta = new Account(Name = 'Restaurante Teste, Lda.');
        insert conta;
        Contract contrato = new Contract(AccountId = conta.Id, Name = 'Cardex 2027 · Teste', StartDate = Date.newInstance(2027, 1, 1),
            ContractTerm = 12, Status = 'Draft');
        insert contrato;
        return contrato;
    }

    private static RecheioClausulasContrato.Clausula clausula(String numero, String categoria, String titulo, String texto) {
        RecheioClausulasContrato.Clausula c = new RecheioClausulasContrato.Clausula();
        c.numero = numero;
        c.categoria = categoria;
        c.titulo = titulo;
        c.texto = texto;
        return c;
    }
}
