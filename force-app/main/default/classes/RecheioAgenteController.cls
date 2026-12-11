/**
 * @description Controlador dos agentes simulados da demo Recheio. Lê o contexto real de cada
 *              página e executa as ações que o agente propõe: agendar visitas, criar renovações,
 *              criar a proposta de renovação a partir do Cardex, substituir e acrescentar linhas,
 *              ajustar preços, criar versões, submeter à Comercial e criar o contrato da proposta aprovada.
 */
public with sharing class RecheioAgenteController {
    private static final String FLUXO_APROVACAO = 'Recheio_Aprovacao_Proposta';
    private static final String ETAPA_PREPARACAO = 'Preparação da proposta';
    private static final String ETAPA_NEGOCIACAO = 'Em negociação';
    private static final Integer MAX_VISITAS_AGENDADAS = 3;

    /** @description Não inicia a orquestração de aprovação (só em testes). */
    @TestVisible
    private static Boolean simularSubmissao = false;

    /** @description Resultado de uma ação do agente. */
    public class Resultado {
        @AuraEnabled public Boolean ok = true;
        @AuraEnabled public String mensagem;
        @AuraEnabled public Id registoId;
        @AuraEnabled public String registoNome;
        @AuraEnabled public String registoTipo;
        @AuraEnabled public List<String> detalhes = new List<String>();
        @AuraEnabled public Integer afetados = 0;
        @AuraEnabled public RecheioAgenteContexto.Contexto contexto;
    }

    /** @description Erro funcional que o agente explica ao utilizador. */
    public class RecheioAgenteException extends Exception {}

    /**
     * @description Contexto real do agente.
     * @param modo territorio, cliente, oportunidade ou proposta
     * @param recordId registo da página
     * @return contexto
     */
    @AuraEnabled
    public static RecheioAgenteContexto.Contexto contexto(String modo, Id recordId) {
        try {
            return RecheioAgenteContexto.obter(modo, recordId);
        } catch (Exception e) {
            AuraHandledException ae = new AuraHandledException(e.getMessage());
            ae.setMessage(e.getMessage());
            throw ae;
        }
    }

    /**
     * @description Executa uma ação do agente. Os erros voltam no resultado, para o agente os explicar.
     * @param modo modo do agente (para devolver o contexto atualizado)
     * @param recordId registo da página
     * @param acao nome da ação
     * @param parametros JSON com os parâmetros da ação
     * @return resultado com o contexto atualizado
     */
    @AuraEnabled
    public static Resultado executar(String modo, Id recordId, String acao, String parametros) {
        Map<String, Object> p = String.isBlank(parametros)
            ? new Map<String, Object>() : (Map<String, Object>) JSON.deserializeUntyped(parametros);
        Resultado r = new Resultado();
        try {
            switch on acao {
                when 'agendarVisitas' {
                    agendarVisitas(r, ids(p.get('contaIds')));
                }
                when 'criarRenovacoes' {
                    criarRenovacoes(r, ids(p.get('contaIds')));
                }
                when 'guardarResumo' {
                    guardarResumo(r, idDe(p.get('oportunidadeId'), recordId), (String) p.get('texto'));
                }
                when 'criarTarefa' {
                    criarTarefa(r, idDe(p.get('registoId'), recordId), (String) p.get('assunto'),
                        (String) p.get('descricao'), p.get('dias') != null ? Integer.valueOf(p.get('dias')) : 0);
                }
                when 'criarProposta' {
                    criarProposta(r, recordId);
                }
                when 'substituirDescontinuados' {
                    substituirDescontinuados(r, recordId);
                }
                when 'adicionarArtigos' {
                    adicionarArtigos(r, recordId, (List<Object>) p.get('artigos'));
                }
                when 'trocarEquivalentes' {
                    trocarEquivalentes(r, recordId, ids(p.get('linhas')));
                }
                when 'ajustarPrecos' {
                    ajustarPrecos(r, recordId, (List<Object>) p.get('linhas'));
                }
                when 'criarVersao' {
                    criarVersao(r, recordId, (List<Object>) p.get('ajustes'), (String) p.get('motivo'));
                }
                when 'submeter' {
                    submeter(r, recordId, (String) p.get('comentario'));
                }
                when 'criarContrato' {
                    criarContrato(r, recordId);
                }
                when else {
                    throw new RecheioAgenteException('Ação desconhecida: ' + acao);
                }
            }
            r.contexto = RecheioAgenteContexto.obter(modo, recordId);
        } catch (Exception e) {
            r.ok = false;
            r.mensagem = mensagemDe(e);
        }
        return r;
    }

    // --- Território -------------------------------------------------------------------------

    private static void agendarVisitas(Resultado r, List<Id> contaIds) {
        if (contaIds.isEmpty()) {
            throw new RecheioAgenteException('Não indicou clientes para visitar.');
        }
        Map<Id, Account> contas = new Map<Id, Account>([SELECT Id, Name FROM Account WHERE Id IN :contaIds]);
        List<Task> tarefas = new List<Task>();
        Date dia = Date.today();
        for (Id contaId : contaIds) {
            Account a = contas.get(contaId);
            if (a == null || tarefas.size() >= MAX_VISITAS_AGENDADAS) {
                continue;
            }
            dia = proximoDiaUtil(dia);
            tarefas.add(new Task(
                Subject = (RecheioAgenteContexto.PREFIXO_VISITA + a.Name).left(255),
                WhatId = a.Id,
                OwnerId = UserInfo.getUserId(),
                ActivityDate = dia,
                Priority = 'High',
                Status = 'Not Started',
                Description = RecheioAgenteContexto.MARCADOR + ' Visita sugerida pelo agente do território.'
            ));
            r.detalhes.add(a.Name + ' · ' + data(dia));
        }
        insert tarefas;
        r.afetados = tarefas.size();
        r.registoTipo = 'Task';
        r.mensagem = contagem(tarefas.size(), 'visita agendada', 'visitas agendadas');
    }

    private static void criarRenovacoes(Resultado r, List<Id> contaIds) {
        Id rt = Schema.SObjectType.Opportunity.getRecordTypeInfosByDeveloperName()
            .get(RecheioAgenteContexto.RT_OPORTUNIDADE).getRecordTypeId();
        Set<Id> comRenovacao = new Set<Id>();
        for (Opportunity o : [
            SELECT AccountId FROM Opportunity
            WHERE AccountId IN :contaIds AND IsClosed = false AND Recheio_Tipo__c = :RecheioAgenteContexto.TIPO_RENOVACAO
        ]) {
            comRenovacao.add(o.AccountId);
        }
        Id lista = RecheioAgenteContexto.listaLoja();
        List<Opportunity> novas = new List<Opportunity>();
        for (Account a : [
            SELECT Id, Name, Recheio_Canal__c, Recheio_Loja__c, Recheio_Fim_Cardex__c, Recheio_Cardex_Vigente__c,
                   Recheio_Faturacao_12M__c
            FROM Account WHERE Id IN :contaIds AND Recheio_Fim_Cardex__c != null
        ]) {
            if (comRenovacao.contains(a.Id)) {
                continue;
            }
            Date fim = a.Recheio_Fim_Cardex__c;
            Date fecho = fim.addDays(-10) > Date.today() ? fim.addDays(-10) : Date.today().addDays(7);
            novas.add(new Opportunity(
                Name = ('Renovação Cardex ' + (fim.year() + 1) + ' · ' + nomeCurto(a.Name)).left(120),
                AccountId = a.Id,
                RecordTypeId = rt,
                StageName = 'Identificação',
                CloseDate = fecho,
                Amount = a.Recheio_Faturacao_12M__c != null
                    ? (a.Recheio_Faturacao_12M__c / 100).round(System.RoundingMode.HALF_UP) * 100 : null,
                Pricebook2Id = lista,
                CurrencyIsoCode = 'EUR',
                Recheio_Tipo__c = RecheioAgenteContexto.TIPO_RENOVACAO,
                Recheio_Origem__c = 'Alerta de renovação',
                Recheio_Canal__c = a.Recheio_Canal__c,
                Recheio_Loja__c = a.Recheio_Loja__c,
                Recheio_Cardex_Anterior__c = a.Recheio_Cardex_Vigente__c,
                Recheio_Vigencia_Inicio__c = fim.addDays(1),
                Recheio_Vigencia_Fim__c = fim.addDays(1).addYears(1).addDays(-1),
                Description = RecheioAgenteContexto.MARCADOR + ' Renovação criada pelo agente do território.'
            ));
            r.detalhes.add(a.Name + ' · fecho ' + data(fecho));
        }
        if (novas.isEmpty()) {
            throw new RecheioAgenteException('Estes clientes já têm a renovação aberta.');
        }
        insert novas;
        r.afetados = novas.size();
        r.registoTipo = 'Opportunity';
        if (novas.size() == 1) {
            r.registoId = novas[0].Id;
            r.registoNome = novas[0].Name;
        }
        r.mensagem = contagem(novas.size(), 'renovação criada', 'renovações criadas');
    }

    // --- Cliente e oportunidade -------------------------------------------------------------

    private static void guardarResumo(Resultado r, Id oportunidadeId, String texto) {
        if (oportunidadeId == null || String.isBlank(texto)) {
            throw new RecheioAgenteException('Falta a oportunidade ou o texto do resumo.');
        }
        Opportunity o = [SELECT Id, Name FROM Opportunity WHERE Id = :oportunidadeId LIMIT 1];
        update new Opportunity(Id = o.Id, Recheio_Resumo_Agente__c = texto.left(32000));
        r.registoId = o.Id;
        r.registoNome = o.Name;
        r.registoTipo = 'Opportunity';
        r.afetados = 1;
        r.mensagem = 'Resumo guardado na oportunidade';
    }

    private static void criarTarefa(Resultado r, Id registoId, String assunto, String descricao, Integer dias) {
        if (registoId == null || String.isBlank(assunto)) {
            throw new RecheioAgenteException('Falta o registo ou o assunto da tarefa.');
        }
        Task t = new Task(
            Subject = assunto.left(255),
            WhatId = registoId,
            OwnerId = UserInfo.getUserId(),
            ActivityDate = Date.today().addDays(dias != null ? dias : 0),
            Priority = 'High',
            Status = 'Not Started',
            Description = (RecheioAgenteContexto.MARCADOR + ' ' + (descricao != null ? descricao : '')).trim()
        );
        insert t;
        r.registoId = t.Id;
        r.registoNome = t.Subject;
        r.registoTipo = 'Task';
        r.afetados = 1;
        r.mensagem = 'Tarefa criada';
    }

    /**
     * @description Cria a v1 da renovação a partir do Cardex anterior: os mesmos artigos, com o
     *              volume da proposta adjudicada e o preço do Cardex como preço pretendido, para o
     *              procedimento recalcular PVP, custo de hoje, markup e semáforo.
     */
    @TestVisible
    private static void criarProposta(Resultado r, Id opportunityId) {
        Opportunity o = [
            SELECT Id, Name, AccountId, Recheio_Cardex_Anterior__c, Recheio_Cardex_Anterior__r.Name, Recheio_Canal__c,
                   Recheio_Loja__c, Recheio_Vigencia_Inicio__c, Recheio_Vigencia_Fim__c, StageName,
                   Account.Recheio_Canal__c, Account.Recheio_Loja__c
            FROM Opportunity WHERE Id = :opportunityId LIMIT 1
        ];
        if (o.Recheio_Cardex_Anterior__c == null) {
            throw new RecheioAgenteException('Esta oportunidade não tem Cardex anterior para renovar.');
        }
        List<Quote> existentes = [SELECT Id, Name FROM Quote WHERE OpportunityId = :o.Id ORDER BY CreatedDate DESC LIMIT 1];
        if (!existentes.isEmpty()) {
            r.registoId = existentes[0].Id;
            r.registoNome = existentes[0].Name;
            r.registoTipo = 'Quote';
            throw new RecheioAgenteException('A renovação já tem a proposta ' + existentes[0].Name
                + '. Abre-a para a rever.');
        }
        List<RecheioPropostaService.Linha> linhas = linhasDoCardex(o.Recheio_Cardex_Anterior__c);
        if (linhas.isEmpty()) {
            throw new RecheioAgenteException('O Cardex ' + o.Recheio_Cardex_Anterior__r.Name + ' não tem artigos.');
        }
        Integer ano = o.Recheio_Vigencia_Inicio__c != null ? o.Recheio_Vigencia_Inicio__c.year() : Date.today().year() + 1;
        String nome = numeroProposta() + ' · Renovação Cardex ' + ano + ' · v1';
        Id quoteId = RecheioPropostaService.criar(o.Id, nome, linhas);

        String canal = String.isNotBlank(o.Recheio_Canal__c) ? o.Recheio_Canal__c : o.Account.Recheio_Canal__c;
        update new Quote(
            Id = quoteId,
            Recheio_Versao__c = 1,
            Recheio_Canal__c = canal,
            Recheio_Loja__c = String.isNotBlank(o.Recheio_Loja__c) ? o.Recheio_Loja__c : o.Account.Recheio_Loja__c,
            Recheio_Vigencia_Inicio__c = o.Recheio_Vigencia_Inicio__c,
            Recheio_Vigencia_Fim__c = o.Recheio_Vigencia_Fim__c,
            Recheio_Modelo_Documento__c = modeloDocumento(canal),
            Recheio_Motivo_Versao__c = 'Renovação do ' + o.Recheio_Cardex_Anterior__r.Name
                + ': os mesmos ' + linhas.size() + ' artigos, com o preço do Cardex e o custo de hoje.'
        );
        if (o.StageName == 'Identificação') {
            update new Opportunity(Id = o.Id, StageName = ETAPA_PREPARACAO);
        }
        resumirProposta(r, quoteId);
        r.mensagem = 'Proposta criada';
    }

    // --- Proposta ---------------------------------------------------------------------------

    private static void substituirDescontinuados(Resultado r, Id quoteId) {
        RecheioAgenteContexto.Proposta p = propostaEditavel(quoteId);
        if (p.descontinuados.isEmpty()) {
            throw new RecheioAgenteException('Esta proposta não tem artigos descontinuados.');
        }
        Set<Id> apagar = new Set<Id>();
        List<RecheioPropostaService.Linha> novas = new List<RecheioPropostaService.Linha>();
        for (RecheioAgenteContexto.Substituicao s : p.descontinuados) {
            if (s.substitutoSku == null || s.substitutoPvp == null) {
                continue;
            }
            apagar.add(s.linhaId);
            novas.add(new RecheioPropostaService.Linha(s.substitutoSku, s.quantidade, s.preco));
            r.detalhes.add(s.artigo + ' → ' + s.substituto);
        }
        if (novas.isEmpty()) {
            throw new RecheioAgenteException('Os substitutos não têm preço na lista da proposta.');
        }
        RecheioPropostaService.substituir(quoteId, apagar, novas);
        r.afetados = novas.size();
        resumirProposta(r, quoteId);
        r.mensagem = contagem(novas.size(), 'artigo substituído', 'artigos substituídos');
    }

    private static void adicionarArtigos(Resultado r, Id quoteId, List<Object> artigos) {
        RecheioAgenteContexto.Proposta p = propostaEditavel(quoteId);
        Map<String, RecheioAgenteContexto.Artigo> sugeridos = new Map<String, RecheioAgenteContexto.Artigo>();
        for (RecheioAgenteContexto.Artigo a : p.detergentes) {
            sugeridos.put(a.sku, a);
        }
        for (RecheioAgenteContexto.Artigo a : p.reforcos) {
            sugeridos.put(a.sku, a);
        }
        List<RecheioPropostaService.Linha> novas = new List<RecheioPropostaService.Linha>();
        if (artigos == null || artigos.isEmpty()) {
            for (RecheioAgenteContexto.Artigo a : p.detergentes) {
                novas.add(new RecheioPropostaService.Linha(a.sku, a.quantidade, a.preco));
                r.detalhes.add(a.nome + ' · ' + a.quantidade + ' un');
            }
        } else {
            for (Object o : artigos) {
                Map<String, Object> m = (Map<String, Object>) o;
                String sku = (String) m.get('sku');
                RecheioAgenteContexto.Artigo a = sugeridos.get(sku);
                if (a == null) {
                    continue;
                }
                Decimal qtd = m.get('quantidade') != null ? Decimal.valueOf(String.valueOf(m.get('quantidade'))) : a.quantidade;
                Decimal preco = m.get('preco') != null ? Decimal.valueOf(String.valueOf(m.get('preco'))) : a.preco;
                novas.add(new RecheioPropostaService.Linha(sku, qtd, preco));
                r.detalhes.add(a.nome + ' · ' + qtd + ' un');
            }
        }
        if (novas.isEmpty()) {
            throw new RecheioAgenteException('Os artigos pedidos já estão na proposta ou não estão disponíveis em Lisboa.');
        }
        RecheioPropostaService.adicionar(quoteId, novas);
        r.afetados = novas.size();
        resumirProposta(r, quoteId);
        r.mensagem = contagem(novas.size(), 'artigo acrescentado', 'artigos acrescentados');
    }

    /**
     * @description Troca linhas fora do limiar pelo equivalente com mais margem que o contexto
     *              calculou, com a mesma quantidade e o preço sugerido (nunca acima do atual).
     */
    private static void trocarEquivalentes(Resultado r, Id quoteId, List<Id> linhaIds) {
        RecheioAgenteContexto.Proposta p = propostaEditavel(quoteId);
        Set<Id> pedidas = new Set<Id>(linhaIds);
        Set<Id> apagar = new Set<Id>();
        List<RecheioPropostaService.Linha> novas = new List<RecheioPropostaService.Linha>();
        for (RecheioAgenteContexto.Equivalente e : p.equivalentes) {
            if (!pedidas.isEmpty() && !pedidas.contains(e.linhaId)) {
                continue;
            }
            apagar.add(e.linhaId);
            novas.add(new RecheioPropostaService.Linha(e.equivalente.sku, e.quantidade, e.equivalente.preco));
            r.detalhes.add(e.artigo + ' → ' + e.equivalente.nome);
        }
        if (novas.isEmpty()) {
            throw new RecheioAgenteException('Estas linhas já não têm um equivalente com mais margem.');
        }
        RecheioPropostaService.substituir(quoteId, apagar, novas);
        r.afetados = novas.size();
        resumirProposta(r, quoteId);
        r.mensagem = contagem(novas.size(), 'artigo trocado', 'artigos trocados');
    }

    private static void ajustarPrecos(Resultado r, Id quoteId, List<Object> linhas) {
        propostaEditavel(quoteId);
        Map<Id, Decimal> precos = new Map<Id, Decimal>();
        for (Object o : linhas != null ? linhas : new List<Object>()) {
            Map<String, Object> m = (Map<String, Object>) o;
            precos.put(Id.valueOf((String) m.get('linhaId')), Decimal.valueOf(String.valueOf(m.get('preco'))));
        }
        if (precos.isEmpty()) {
            throw new RecheioAgenteException('Não há linhas para ajustar.');
        }
        RecheioPropostaService.ajustarPrecos(quoteId, precos);
        r.afetados = precos.size();
        resumirProposta(r, quoteId);
        r.mensagem = contagem(precos.size(), 'preço ajustado', 'preços ajustados');
    }

    /**
     * @description Nova versão da proposta: copia todas as linhas ao preço líquido atual e aplica
     *              os preços pedidos aos artigos indicados.
     */
    @TestVisible
    private static void criarVersao(Resultado r, Id quoteId, List<Object> ajustes, String motivo) {
        Quote q = [
            SELECT Id, Name, OpportunityId, Recheio_Versao__c, Recheio_Canal__c, Recheio_Loja__c,
                   Recheio_Vigencia_Inicio__c, Recheio_Vigencia_Fim__c, Recheio_Modelo_Documento__c,
                   Opportunity.StageName
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
        Map<String, Decimal> novoPreco = new Map<String, Decimal>();
        for (Object o : ajustes != null ? ajustes : new List<Object>()) {
            Map<String, Object> m = (Map<String, Object>) o;
            novoPreco.put((String) m.get('sku'), Decimal.valueOf(String.valueOf(m.get('preco'))));
        }
        List<RecheioPropostaService.Linha> linhas = new List<RecheioPropostaService.Linha>();
        for (QuoteLineItem l : [
            SELECT Product2.StockKeepingUnit, Product2.Name, Quantity, NetUnitPrice, TotalPrice
            FROM QuoteLineItem WHERE QuoteId = :quoteId ORDER BY LineNumber
        ]) {
            String sku = l.Product2.StockKeepingUnit;
            Decimal atual = l.NetUnitPrice != null ? l.NetUnitPrice : (l.TotalPrice / l.Quantity).setScale(2);
            Decimal preco = novoPreco.containsKey(sku) ? novoPreco.get(sku) : atual;
            if (novoPreco.containsKey(sku)) {
                r.detalhes.add(l.Product2.Name + ': ' + euro(atual) + ' → ' + euro(preco));
            }
            linhas.add(new RecheioPropostaService.Linha(sku, l.Quantity, preco));
        }
        Decimal versao = 1;
        for (AggregateResult ar : [
            SELECT MAX(Recheio_Versao__c) v FROM Quote WHERE OpportunityId = :q.OpportunityId
        ]) {
            versao = ar.get('v') != null ? (Decimal) ar.get('v') + 1 : 2;
        }
        String base = q.Name.replaceAll('\\s*·\\s*v\\d+$', '');
        Id novaId = RecheioPropostaService.criar(q.OpportunityId, base + ' · v' + versao.intValue(), linhas);
        update new Quote(
            Id = novaId,
            Recheio_Versao__c = versao,
            Recheio_Canal__c = q.Recheio_Canal__c,
            Recheio_Loja__c = q.Recheio_Loja__c,
            Recheio_Vigencia_Inicio__c = q.Recheio_Vigencia_Inicio__c,
            Recheio_Vigencia_Fim__c = q.Recheio_Vigencia_Fim__c,
            Recheio_Modelo_Documento__c = q.Recheio_Modelo_Documento__c,
            Recheio_Motivo_Versao__c = (String.isNotBlank(motivo) ? motivo : 'Nova versão a partir da ' + q.Name).left(32000)
        );
        if (q.Opportunity?.StageName != null && q.Opportunity.StageName != ETAPA_NEGOCIACAO) {
            update new Opportunity(Id = q.OpportunityId, StageName = ETAPA_NEGOCIACAO);
        }
        r.afetados = novoPreco.size();
        resumirProposta(r, novaId);
        r.mensagem = 'Versão ' + versao.intValue() + ' criada';
    }

    private static void submeter(Resultado r, Id quoteId, String comentario) {
        Quote q = [
            SELECT Id, Name, OpportunityId, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
        r.registoId = q.Id;
        r.registoNome = q.Name;
        r.registoTipo = 'Quote';
        if (q.RLM_Approval_Status__c == 'Pending') {
            throw new RecheioAgenteException('A proposta já está em aprovação na Comercial.');
        }
        if (q.Recheio_Requer_Aprovacao__c != true) {
            r.mensagem = 'Não requer aprovação';
            r.detalhes.add('Todas as linhas cumprem a política: pode enviar a proposta ao cliente.');
            return;
        }
        if (String.isNotBlank(comentario) && q.OpportunityId != null) {
            update new Opportunity(Id = q.OpportunityId, Recheio_Resumo_Agente__c = comentario.left(32000));
        }
        if (!simularSubmissao) {
            RLM_AA_Submit_Approval.svcParameter pedido = new RLM_AA_Submit_Approval.svcParameter();
            pedido.flowName = FLUXO_APROVACAO;
            pedido.recordId = q.Id;
            pedido.comments = comentario != null ? comentario.left(3900) : null;
            RLM_AA_Submit_Approval.callFlow(new List<RLM_AA_Submit_Approval.svcParameter>{ pedido });
        }
        r.afetados = 1;
        r.mensagem = 'Submetida à Comercial';
    }

    private static void criarContrato(Resultado r, Id quoteId) {
        Id contratoId = RecheioContratoService.criar(quoteId);
        Contract c = [
            SELECT Id, Name, ContractNumber, StartDate, EndDate, Recheio_N_Artigos__c, Recheio_Valor_Anual__c
            FROM Contract WHERE Id = :contratoId LIMIT 1
        ];
        Integer artigos = c.Recheio_N_Artigos__c != null ? c.Recheio_N_Artigos__c.intValue() : 0;
        r.registoId = c.Id;
        r.registoNome = c.Name;
        r.registoTipo = 'Contract';
        r.afetados = 1;
        r.mensagem = 'Criei o ' + c.Name + ', contrato n.º ' + c.ContractNumber;
        r.detalhes.add(contagem(artigos, 'artigo', 'artigos') + ' com os preços líquidos da proposta · '
            + euro(c.Recheio_Valor_Anual__c) + ' por ano');
        r.detalhes.add('Vigência de ' + data(c.StartDate) + ' a ' + data(c.EndDate));
        r.detalhes.add(contagem(RecheioClausulasContrato.ativas(), 'cláusula', 'cláusulas')
            + ' da biblioteca CLM com os valores do contrato');
        r.detalhes.add('Documento Word e PDF com a marca Recheio a gerar');
    }

    // --- Utilitários ------------------------------------------------------------------------

    private static RecheioAgenteContexto.Proposta propostaEditavel(Id quoteId) {
        RecheioAgenteContexto.Proposta p = RecheioAgenteContexto.obter('proposta', quoteId).proposta;
        if (!p.editavel) {
            throw new RecheioAgenteException('A ' + p.nome + ' já foi submetida à Comercial (' + estadoLegivel(p)
                + '), por isso já não a altero.');
        }
        return p;
    }

    private static String estadoLegivel(RecheioAgenteContexto.Proposta p) {
        if (p.aprovacao == 'Pending') {
            return 'em aprovação';
        }
        return p.aprovacao == 'Approved' ? 'aprovada' : (p.estado != null ? p.estado : 'fechada');
    }

    private static void resumirProposta(Resultado r, Id quoteId) {
        Quote q = [
            SELECT Id, Name, TotalPrice, Recheio_Margem__c, Recheio_Markup_Total__c, Recheio_Linhas_Vermelho__c,
                   Recheio_Linhas_Desconto__c, Recheio_Requer_Aprovacao__c, LineItemCount
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
        r.registoId = q.Id;
        r.registoNome = q.Name;
        r.registoTipo = 'Quote';
        r.detalhes.add(q.LineItemCount + ' linhas · ' + euro(q.TotalPrice != null ? q.TotalPrice : 0)
            + ' · margem ' + pct(q.Recheio_Margem__c) + ' · markup ' + pct(q.Recheio_Markup_Total__c));
        r.detalhes.add((q.Recheio_Linhas_Vermelho__c != null ? q.Recheio_Linhas_Vermelho__c.intValue() : 0) + ' linhas em vermelho · '
            + (q.Recheio_Linhas_Desconto__c != null ? q.Recheio_Linhas_Desconto__c.intValue() : 0) + ' com desconto acima do limite'
            + (q.Recheio_Requer_Aprovacao__c == true ? ' · requer aprovação' : ''));
    }

    @TestVisible
    private static List<RecheioPropostaService.Linha> linhasDoCardex(Id contratoId) {
        Map<Id, Decimal> precos = new Map<Id, Decimal>();
        for (ContractItemPrice cip : [SELECT ItemId, Price FROM ContractItemPrice WHERE ContractId = :contratoId]) {
            precos.put(cip.ItemId, cip.Price);
        }
        Map<Id, String> skus = new Map<Id, String>();
        for (Product2 p : [SELECT Id, StockKeepingUnit FROM Product2 WHERE Id IN :precos.keySet()]) {
            skus.put(p.Id, p.StockKeepingUnit);
        }
        List<RecheioPropostaService.Linha> out = new List<RecheioPropostaService.Linha>();
        Set<Id> feitos = new Set<Id>();
        // a ordem e o volume da proposta adjudicada que deu origem ao Cardex
        for (QuoteLineItem l : [
            SELECT Product2Id, Quantity FROM QuoteLineItem
            WHERE Quote.ContractId = :contratoId AND Quote.Status = 'Accepted' ORDER BY LineNumber
        ]) {
            if (precos.containsKey(l.Product2Id) && skus.containsKey(l.Product2Id) && feitos.add(l.Product2Id)) {
                out.add(new RecheioPropostaService.Linha(skus.get(l.Product2Id), l.Quantity, precos.get(l.Product2Id)));
            }
        }
        for (Id produtoId : precos.keySet()) {
            if (skus.containsKey(produtoId) && feitos.add(produtoId)) {
                out.add(new RecheioPropostaService.Linha(skus.get(produtoId), 1, precos.get(produtoId)));
            }
        }
        return out;
    }

    @TestVisible
    private static String numeroProposta() {
        Integer n = [SELECT COUNT() FROM Quote WHERE CreatedDate = THIS_YEAR] + 150;
        return 'PRO-' + Date.today().year() + '-' + String.valueOf(n).leftPad(4, '0');
    }

    @TestVisible
    private static String modeloDocumento(String canal) {
        return canal != null && canal.startsWith('Masterchef') ? 'Proposta Masterchef' : 'Proposta Recheio';
    }

    @TestVisible
    private static Date proximoDiaUtil(Date depois) {
        Date d = depois.addDays(1);
        // 1 de janeiro de 1900 foi uma segunda-feira
        while (Math.mod(Date.newInstance(1900, 1, 1).daysBetween(d), 7) >= 5) {
            d = d.addDays(1);
        }
        return d;
    }

    private static String nomeCurto(String conta) {
        return conta == null ? '' : conta.replaceAll(',?\\s+(Lda|S\\.A|SA|Unipessoal)\\.?$', '');
    }

    private static List<Id> ids(Object valor) {
        List<Id> out = new List<Id>();
        if (valor instanceof List<Object>) {
            for (Object o : (List<Object>) valor) {
                if (o != null) {
                    out.add(Id.valueOf(String.valueOf(o)));
                }
            }
        }
        return out;
    }

    private static Id idDe(Object valor, Id porDefeito) {
        return valor != null && String.isNotBlank(String.valueOf(valor)) ? Id.valueOf(String.valueOf(valor)) : porDefeito;
    }

    private static String mensagemDe(Exception e) {
        String m = e.getMessage();
        if (e instanceof DmlException) {
            m = ((DmlException) e).getDmlMessage(0);
        }
        return String.isNotBlank(m) ? m.abbreviate(600) : 'Revenue Cloud não respondeu.';
    }

    private static String contagem(Integer n, String um, String varios) {
        return n + ' ' + (n == 1 ? um : varios);
    }

    // Formatos pt-PT fixos: o locale do utilizador da demo pode ser inglês.
    @TestVisible
    private static String euro(Decimal v) {
        if (v == null) {
            return '—';
        }
        Decimal d = v.setScale(2, System.RoundingMode.HALF_UP);
        Long centimos = (d.abs() * 100).longValue();
        String inteiro = String.valueOf(centimos / 100);
        String grupos = '';
        if (inteiro.length() > 4) {
            while (inteiro.length() > 3) {
                grupos = '\u00A0' + inteiro.right(3) + grupos;
                inteiro = inteiro.left(inteiro.length() - 3);
            }
        }
        return (d < 0 ? '−' : '') + inteiro + grupos + ',' + String.valueOf(Math.mod(centimos, 100)).leftPad(2, '0') + ' €';
    }

    @TestVisible
    private static String pct(Decimal v) {
        return v == null ? '—' : v.setScale(1, System.RoundingMode.HALF_UP).toPlainString().replace('.', ',') + ' %';
    }

    @TestVisible
    private static String data(Date d) {
        return d == null ? '' : String.valueOf(d.day()).leftPad(2, '0') + '/' + String.valueOf(d.month()).leftPad(2, '0') + '/' + d.year();
    }
}
