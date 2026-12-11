/**
 * @description Cláusulas do contrato Cardex a partir da biblioteca de cláusulas do Salesforce
 *              Contracts (CLM): cláusulas ativas das categorias Recheio, com os merge tokens
 *              resolvidos com os valores do contrato e os placeholders com o valor por omissão.
 *              O texto resolvido fica em Contract.Recheio_Clausulas__c, que o documento do cliente
 *              imprime com o token {{RTB_Clausulas}}: a geração no servidor não resolve os tokens
 *              de cláusula {{CL_...}} em modelos com Data Mapper. Pela mesma razão, também não
 *              associa as cláusulas ao documento; associar() liga-as ao modelo e à versão.
 */
public with sharing class RecheioClausulasContrato {
    /** Ordem das secções do contrato. */
    @TestVisible
    private static final List<String> ORDEM_CATEGORIAS = new List<String>{
        'Recheio_Cardex_Precos', 'Recheio_Pagamento', 'Recheio_Abastecimento', 'Recheio_Vigencia_Juridico'
    };
    private static final String IDIOMA = 'pt_BR';
    private static final String VERDE = 'rgb(0, 119, 61)';
    private static final String VERSAO_DOCUMENTO = 'ContractDocumentVersion';
    private static final String MODELO = 'DocumentTemplate';
    private static final String CLAUSULA_BIBLIOTECA = 'StandardDocumentClause';

    @TestVisible
    private static String modeloCliente = RecheioContratoService.MODELO_CLIENTE;

    /** @description Cláusula da biblioteca com os valores deste contrato. */
    public class Clausula {
        @AuraEnabled public Id id;
        @AuraEnabled public String numero;
        @AuraEnabled public String titulo;
        @AuraEnabled public String categoria;
        @AuraEnabled public String conjunto;
        @AuraEnabled public Boolean alternativa;
        @AuraEnabled public Decimal versao;
        @AuraEnabled public String identificador;
        @AuraEnabled public String texto;
        @AuraEnabled public List<Token> tokens = new List<Token>();
        /** Conteúdo da biblioteca, com os tokens por resolver. */
        public String conteudo;
    }

    /** @description Token inteligente de uma cláusula e o valor que toma neste contrato. */
    public class Token {
        @AuraEnabled public String nome;
        @AuraEnabled public String tipo;
        @AuraEnabled public String valor;
    }

    /**
     * @description Recalcula o texto das cláusulas do contrato com a última versão ativa da biblioteca.
     * @param contratoId contrato
     */
    public static void atualizar(Id contratoId) {
        Contract c = contratos(new Set<Id>{ contratoId })[0];
        update new Contract(Id = contratoId, Recheio_Clausulas__c = html(clausulas(valores(c))));
    }

    /**
     * @description Associa as cláusulas da biblioteca ao documento do cliente: ao modelo de cada versão
     *              (associarAoModelo) e à própria versão, com o texto resolvido para o contrato. As
     *              versões já associadas ficam como estão.
     * @param versoes ContractDocumentVersion
     * @return cláusulas associadas de novo
     */
    public static Integer associar(Set<Id> versoes) {
        Set<Id> jaAssociadas = new Set<Id>();
        for (DocumentAuthoredContent a : [SELECT ReferenceObjectId FROM DocumentAuthoredContent WHERE ReferenceObjectId IN :versoes]) {
            jaAssociadas.add(a.ReferenceObjectId);
        }
        Set<Id> modelos = new Set<Id>();
        Map<Id, Id> contratoPorVersao = new Map<Id, Id>();
        for (ContractDocumentVersion v : [
            SELECT Id, ContractId, DocumentTemplateId FROM ContractDocumentVersion
            WHERE Id IN :versoes AND DocumentTemplate.Name = :modeloCliente
        ]) {
            modelos.add(v.DocumentTemplateId);
            if (!jaAssociadas.contains(v.Id)) {
                contratoPorVersao.put(v.Id, v.ContractId);
            }
        }
        Integer n = associarAoModelo(modelos);
        if (contratoPorVersao.isEmpty()) {
            return n;
        }
        Map<Id, Contract> porId = new Map<Id, Contract>(contratos(new Set<Id>(contratoPorVersao.values())));
        List<DocumentAuthoredContent> novas = new List<DocumentAuthoredContent>();
        for (Id versao : contratoPorVersao.keySet()) {
            for (Clausula c : clausulas(valores(porId.get(contratoPorVersao.get(versao))))) {
                novas.add(associada(c, versao, VERSAO_DOCUMENTO, textoSimples(c.texto)));
            }
        }
        insert novas;
        return n + novas.size();
    }

    /**
     * @description Associa as cláusulas da biblioteca a todas as versões do modelo do cliente.
     * @return cláusulas associadas de novo
     */
    public static Integer associarAoModelo() {
        return associarAoModelo(new Map<Id, DocumentTemplate>([SELECT Id FROM DocumentTemplate WHERE Name = :modeloCliente]).keySet());
    }

    /**
     * @description Associated Clauses do documento: nas versões geradas a partir de um modelo, o
     *              componente de documento do CLM lista as cláusulas associadas ao modelo, não à versão.
     *              Deixa em cada modelo um DocumentAuthoredContent por cláusula ativa da biblioteca, pela
     *              ordem do documento, e retira as que deixaram de estar ativas.
     * @param modelos DocumentTemplate
     * @return cláusulas associadas de novo
     */
    public static Integer associarAoModelo(Set<Id> modelos) {
        if (modelos.isEmpty()) {
            return 0;
        }
        List<Clausula> biblioteca = clausulas(new Map<String, String>());
        Set<Id> ativas = new Set<Id>();
        for (Clausula c : biblioteca) {
            ativas.add(c.id);
        }
        Map<Id, Map<Id, DocumentAuthoredContent>> porModelo = new Map<Id, Map<Id, DocumentAuthoredContent>>();
        for (Id m : modelos) {
            porModelo.put(m, new Map<Id, DocumentAuthoredContent>());
        }
        List<DocumentAuthoredContent> obsoletas = new List<DocumentAuthoredContent>();
        for (DocumentAuthoredContent a : [
            SELECT Id, Name, ReferenceObjectId, StandardContentObjectId FROM DocumentAuthoredContent
            WHERE ReferenceObjectId IN :modelos AND ContentType = :CLAUSULA_BIBLIOTECA ORDER BY CreatedDate
        ]) {
            Map<Id, DocumentAuthoredContent> doModelo = porModelo.get(a.ReferenceObjectId);
            if (!ativas.contains(a.StandardContentObjectId) || doModelo.containsKey(a.StandardContentObjectId)) {
                obsoletas.add(a);
            } else {
                doModelo.put(a.StandardContentObjectId, a);
            }
        }
        List<DocumentAuthoredContent> novas = new List<DocumentAuthoredContent>();
        List<DocumentAuthoredContent> renomeadas = new List<DocumentAuthoredContent>();
        for (Id m : modelos) {
            Map<Id, DocumentAuthoredContent> doModelo = porModelo.get(m);
            for (Clausula c : biblioteca) {
                DocumentAuthoredContent a = doModelo.get(c.id);
                if (a == null) {
                    novas.add(associada(c, m, MODELO, textoSimples(c.conteudo)));
                } else if (a.Name != nome(c)) {
                    renomeadas.add(new DocumentAuthoredContent(Id = a.Id, Name = nome(c)));
                }
            }
        }
        delete obsoletas;
        update renomeadas;
        insert novas;
        return novas.size();
    }

    private static DocumentAuthoredContent associada(Clausula c, Id referencia, String tipoReferencia, String conteudo) {
        return new DocumentAuthoredContent(
            Name = nome(c),
            ReferenceObjectId = referencia,
            ReferenceObjectRecordType = tipoReferencia,
            ContentType = CLAUSULA_BIBLIOTECA,
            ContentGenerationSource = 'StandardContent',
            StandardContentObjectType = 'DocumentClause',
            StandardContentObjectId = c.id,
            DocAuthoredContentIdentifier = UUID.randomUUID().toString(),
            Content = conteudo.left(32000),
            IsReviewed = true
        );
    }

    private static String nome(Clausula c) {
        return (c.numero + ' ' + c.titulo).left(80);
    }

    private static List<Contract> contratos(Set<Id> ids) {
        return [
            SELECT Id, Name, Account.Name, Account.Recheio_NIF__c, StartDate, EndDate, Recheio_N_Artigos__c,
                   Recheio_Restaurantes__c, Recheio_Loja__c, Recheio_Canal__c, Recheio_Teto_Revisao__c,
                   Recheio_Pre_Aviso_Revisao__c, Recheio_Pre_Aviso_Renovacao__c, Recheio_Condicao_Pagamento__c,
                   Recheio_Volume_Rappel__c, Recheio_Rappel__c, Recheio_Valor_Anual__c
            FROM Contract WHERE Id IN :ids
        ];
    }

    @TestVisible
    private static String textoSimples(String html) {
        String t = html == null ? '' : html.replace('</p>', '</p>\n').replace('<br>', '\n').replace('<br/>', '\n');
        return t.stripHtmlTags().unescapeHtml4().trim();
    }

    /**
     * @description Número de cláusulas ativas nas categorias Recheio.
     * @return total
     */
    public static Integer ativas() {
        if (nAtivas == null) {
            nAtivas = fonte().size();
        }
        return nAtivas;
    }

    private static Integer nAtivas;

    /**
     * @description Valores dos merge tokens, com o mesmo formato do documento.
     * @param c contrato com os campos de atualizar()
     * @return token para valor
     */
    public static Map<String, String> valores(Contract c) {
        return new Map<String, String>{
            'CardexNome' => c.Name,
            'Cliente' => c.Account?.Name,
            'NIF' => c.Account?.Recheio_NIF__c,
            'NumeroArtigos' => inteiro(c.Recheio_N_Artigos__c),
            'Restaurantes' => inteiro(c.Recheio_Restaurantes__c),
            'VigenciaInicio' => data(c.StartDate),
            'VigenciaFim' => data(c.EndDate),
            'Loja' => c.Recheio_Loja__c,
            'Canal' => c.Recheio_Canal__c,
            'TetoRevisao' => decimal1(c.Recheio_Teto_Revisao__c),
            'PreAvisoRevisao' => inteiro(c.Recheio_Pre_Aviso_Revisao__c),
            'CondicaoPagamento' => c.Recheio_Condicao_Pagamento__c,
            'VolumeRappel' => euro(c.Recheio_Volume_Rappel__c),
            'Rappel' => decimal1(c.Recheio_Rappel__c),
            'ValorAnual' => euro(c.Recheio_Valor_Anual__c),
            'PreAvisoRenovacao' => inteiro(c.Recheio_Pre_Aviso_Renovacao__c)
        };
    }

    /**
     * @description Cláusulas ativas por secção (categoria) e conjunto, numeradas como no documento.
     * @param valores valores dos merge tokens
     * @return cláusulas resolvidas
     */
    public static List<Clausula> clausulas(Map<String, String> valores) {
        Map<String, String> rotulos = new Map<String, String>();
        Map<String, Integer> ordem = new Map<String, Integer>();
        for (ClauseCatgConfiguration cat : [SELECT Id, DeveloperName, MasterLabel FROM ClauseCatgConfiguration WHERE DeveloperName IN :ORDEM_CATEGORIAS]) {
            String chave = String.valueOf(cat.Id).left(15);
            rotulos.put(chave, cat.MasterLabel.contains(' · ') ? cat.MasterLabel.substringAfter(' · ') : cat.MasterLabel);
            ordem.put(chave, ORDEM_CATEGORIAS.indexOf(cat.DeveloperName));
        }
        Map<Integer, List<DocumentClause>> porSecao = new Map<Integer, List<DocumentClause>>();
        for (DocumentClause d : fonte()) {
            Integer secao = ordem.get(categoria(d));
            if (secao == null) {
                continue;
            }
            if (!porSecao.containsKey(secao)) {
                porSecao.put(secao, new List<DocumentClause>());
            }
            porSecao.get(secao).add(d);
        }
        List<Integer> secoes = new List<Integer>(porSecao.keySet());
        secoes.sort();
        List<DocumentClause> ordenadas = new List<DocumentClause>();
        for (Integer s : secoes) {
            ordenadas.addAll(porSecao.get(s));
        }
        Map<Id, List<Token>> tokens = tokensPorClausula(new Map<Id, DocumentClause>(ordenadas).keySet(), valores);
        List<Clausula> out = new List<Clausula>();
        Integer n = 0;
        for (Integer s : secoes) {
            n++;
            Integer m = 0;
            for (DocumentClause d : porSecao.get(s)) {
                m++;
                Clausula c = new Clausula();
                c.id = d.Id;
                c.numero = n + '.' + m;
                c.titulo = d.Name;
                c.conjunto = d.DocumentClauseSet?.Name;
                c.categoria = rotulos.get(categoria(d));
                c.alternativa = d.IsAlternateClause;
                c.versao = d.Version;
                c.identificador = d.LatestClauseTemplateIdentifier;
                c.tokens = tokens.containsKey(d.Id) ? tokens.get(d.Id) : new List<Token>();
                c.conteudo = d.Content;
                c.texto = resolver(d.Content, c.tokens);
                out.add(c);
            }
        }
        return out;
    }

    /**
     * @description HTML das cláusulas para o token {{RTB_Clausulas}}: título da secção, número e
     *              título da cláusula a verde Recheio e o texto justificado.
     * @param clausulas cláusulas resolvidas
     * @return HTML
     */
    public static String html(List<Clausula> clausulas) {
        String out = '';
        String secao;
        for (Clausula c : clausulas) {
            String n = c.numero.substringBefore('.');
            if (n != secao) {
                secao = n;
                out += '<p><b><span style="color: ' + VERDE + '; font-size: 13px;">' + n + '.&nbsp;&nbsp;'
                    + (c.categoria == null ? '' : escapar(c.categoria.toUpperCase())) + '</span></b></p>';
            }
            out += '<p><b><span style="color: ' + VERDE + '; font-size: 12.5px;">' + c.numero + '</span>'
                + '<span style="font-size: 12.5px;">&nbsp;&nbsp;' + escapar(c.titulo) + '</span></b></p>'
                + corpo(c.texto);
        }
        return out;
    }

    @TestVisible
    private static String resolver(String conteudo, List<Token> tokens) {
        String texto = conteudo == null ? '' : conteudo;
        for (Token t : tokens) {
            String valor = String.isBlank(t.valor) ? '—' : escapar(t.valor);
            String marca = t.tipo == 'Merge' ? '{{' + t.nome + '}}' : '<<' + t.nome + '>>';
            texto = texto.replace(marca, '<b>' + valor + '</b>');
        }
        return texto;
    }

    /** Escapa só o que o HTML exige: os acentos ficam em claro para o rich text e o DocGen. */
    private static String escapar(String texto) {
        return texto == null ? '' : texto.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;');
    }

    private static String corpo(String texto) {
        String t = texto == null ? '' : texto.trim();
        if (!t.startsWith('<p')) {
            t = '<p>' + t + '</p>';
        }
        return t.replace('<p>', '<p style="text-align: justify;"><span style="font-size: 12px;">').replace('</p>', '</span></p>');
    }

    private static List<DocumentClause> fonte() {
        Set<String> categorias = new Set<String>();
        for (ClauseCatgConfiguration cat : [SELECT Id FROM ClauseCatgConfiguration WHERE DeveloperName IN :ORDEM_CATEGORIAS]) {
            categorias.add(String.valueOf(cat.Id).left(15));
        }
        List<DocumentClause> out = new List<DocumentClause>();
        for (DocumentClause d : [
            SELECT Id, Name, Content, IsAlternateClause, Version, LatestClauseTemplateIdentifier, DocumentClauseSet.Name,
                   DocumentClauseSet.Category
            FROM DocumentClause WHERE Status = 'Active' AND Language = :IDIOMA
            ORDER BY DocumentClauseSet.Name, External_Id__c NULLS LAST, CreatedDate
        ]) {
            if (categorias.contains(categoria(d))) {
                out.add(d);
            }
        }
        return out;
    }

    private static String categoria(DocumentClause d) {
        return d.DocumentClauseSet?.Category == null ? null : String.valueOf(d.DocumentClauseSet.Category).left(15);
    }

    private static Map<Id, List<Token>> tokensPorClausula(Set<Id> ids, Map<String, String> valores) {
        Map<Id, List<Token>> out = new Map<Id, List<Token>>();
        // DocumentClauseContentToken só existe a partir da API 68: consulta dinâmica para não prender a classe.
        List<SObject> fonte = Database.query(
            'SELECT Name, TokenType, DefaultValue, DocumentClauseId FROM DocumentClauseContentToken WHERE DocumentClauseId IN :ids ORDER BY Name'
        );
        for (SObject s : fonte) {
            Id clausula = (Id) s.get('DocumentClauseId');
            Token t = new Token();
            t.nome = (String) s.get('Name');
            t.tipo = (String) s.get('TokenType');
            t.valor = t.tipo == 'Merge' ? valores.get(t.nome) : (String) s.get('DefaultValue');
            if (!out.containsKey(clausula)) {
                out.put(clausula, new List<Token>());
            }
            out.get(clausula).add(t);
        }
        return out;
    }

    /**
     * @description Valor em euros no formato português (1 234,50 €).
     * @param v valor
     * @return texto
     */
    public static String euro(Decimal v) {
        if (v == null) {
            return null;
        }
        Decimal r = v.setScale(2, System.RoundingMode.HALF_UP);
        String inteiro = String.valueOf(r.abs().intValue());
        String grupos = '';
        while (inteiro.length() > 3) {
            grupos = ' ' + inteiro.right(3) + grupos;
            inteiro = inteiro.left(inteiro.length() - 3);
        }
        String centimos = String.valueOf(r.abs()).substringAfter('.').rightPad(2, '0');
        return (r < 0 ? '-' : '') + inteiro + grupos + ',' + centimos + ' €';
    }

    @TestVisible
    private static String decimal1(Decimal v) {
        return v == null ? null : String.valueOf(v.setScale(1, System.RoundingMode.HALF_UP)).replace('.', ',');
    }

    private static String inteiro(Decimal v) {
        return v == null ? null : String.valueOf(v.intValue());
    }

    private static String data(Date d) {
        return d == null ? null : String.valueOf(d.day()).leftPad(2, '0') + '/' + String.valueOf(d.month()).leftPad(2, '0') + '/' + d.year();
    }
}
