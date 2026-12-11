/**
 * @description Dados e ações do botão Criar contrato da proposta (recheioCriarContrato) e do
 *              painel do contrato Cardex (recheioContrato360).
 */
public with sharing class RecheioContratoController {
    /** @description O que o botão Criar contrato mostra antes de criar. */
    public class EstadoProposta {
        @AuraEnabled public Boolean podeCriar = false;
        @AuraEnabled public String motivo;
        @AuraEnabled public Id contratoId;
        @AuraEnabled public String contratoNome;
        @AuraEnabled public String contratoNumero;
        @AuraEnabled public String proposta;
        @AuraEnabled public Decimal versao;
        @AuraEnabled public String conta;
        @AuraEnabled public Decimal total;
        @AuraEnabled public Decimal margem;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Integer artigos;
        @AuraEnabled public Date inicio;
        @AuraEnabled public Date fim;
        @AuraEnabled public String aprovacao;
        @AuraEnabled public String decisor;
        @AuraEnabled public Integer clausulas;
    }

    /** @description Contrato criado. */
    public class Criado {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public String numero;
    }

    /** @description Painel do contrato. */
    public class Painel {
        @AuraEnabled public Cabecalho contrato;
        @AuraEnabled public List<Linha> linhas = new List<Linha>();
        @AuraEnabled public List<RecheioClausulasContrato.Clausula> clausulas = new List<RecheioClausulasContrato.Clausula>();
        @AuraEnabled public List<Documento> documentos = new List<Documento>();
        @AuraEnabled public Datetime documentoGerado;
        @AuraEnabled public String documentoEstado;
    }

    /** @description Campos do contrato. */
    public class Cabecalho {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public String numero;
        @AuraEnabled public String estado;
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public String nif;
        @AuraEnabled public String cartao;
        @AuraEnabled public String insignia;
        @AuraEnabled public String canal;
        @AuraEnabled public String loja;
        @AuraEnabled public Decimal restaurantes;
        @AuraEnabled public Date inicio;
        @AuraEnabled public Date fim;
        @AuraEnabled public Integer termo;
        @AuraEnabled public Decimal diasFim;
        @AuraEnabled public Id propostaId;
        @AuraEnabled public String proposta;
        @AuraEnabled public String propostaNumero;
        @AuraEnabled public Decimal versao;
        @AuraEnabled public Id oportunidadeId;
        @AuraEnabled public String oportunidade;
        @AuraEnabled public String comercial;
        @AuraEnabled public Id decisorId;
        @AuraEnabled public String decisor;
        @AuraEnabled public String decisorCargo;
        @AuraEnabled public String decisorEmail;
        @AuraEnabled public Id signatarioId;
        @AuraEnabled public String signatario;
        @AuraEnabled public String signatarioCargo;
        @AuraEnabled public Decimal valorAnual;
        @AuraEnabled public Decimal valorPvp;
        @AuraEnabled public Decimal poupanca;
        @AuraEnabled public Decimal descontoMedio;
        @AuraEnabled public Decimal custo;
        @AuraEnabled public Decimal margemValor;
        @AuraEnabled public Decimal margem;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal artigos;
        @AuraEnabled public Decimal linhasVermelho;
        @AuraEnabled public Decimal linhasDesconto;
        @AuraEnabled public String aprovadoPor;
        @AuraEnabled public Datetime dataAprovacao;
        @AuraEnabled public String justificacao;
        @AuraEnabled public String concorrente;
        @AuraEnabled public String condicaoPagamento;
        @AuraEnabled public Decimal prazoPagamento;
        @AuraEnabled public Decimal tetoRevisao;
        @AuraEnabled public Decimal preAvisoRevisao;
        @AuraEnabled public Decimal preAvisoRenovacao;
        @AuraEnabled public Decimal rappel;
        @AuraEnabled public Decimal volumeRappel;
        @AuraEnabled public String modelo;
        @AuraEnabled public String estadoAssinatura;
        @AuraEnabled public Datetime envioAssinatura;
        @AuraEnabled public Datetime dataAssinatura;
        @AuraEnabled public String envelope;
        @AuraEnabled public String clienteAssinou;
        @AuraEnabled public Date clienteAssinouEm;
        @AuraEnabled public String recheioAssinou;
        @AuraEnabled public Date recheioAssinouEm;
        @AuraEnabled public String estadoSap;
        @AuraEnabled public Datetime envioSap;
        @AuraEnabled public String referenciaSap;
        @AuraEnabled public Datetime ativadoEm;
        @AuraEnabled public Datetime criadoEm;
    }

    /** @description Linha do Cardex com o preço, o custo e a margem. */
    public class Linha {
        @AuraEnabled public Id id;
        @AuraEnabled public Id produtoId;
        @AuraEnabled public String codigo;
        @AuraEnabled public String artigo;
        @AuraEnabled public String familia;
        @AuraEnabled public String unidade;
        @AuraEnabled public String imagem;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal pvp;
        @AuraEnabled public Decimal preco;
        @AuraEnabled public Decimal desconto;
        @AuraEnabled public Decimal total;
        @AuraEnabled public Decimal custo;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public String semaforo;
    }

    /** @description Ficheiro do documento do contrato. */
    public class Documento {
        @AuraEnabled public Id id;
        @AuraEnabled public String titulo;
        @AuraEnabled public String extensao;
        @AuraEnabled public Integer tamanho;
        @AuraEnabled public Datetime criado;
        @AuraEnabled public Boolean interno = false;
    }

    /**
     * @description Estado da proposta para o botão Criar contrato.
     * @param quoteId proposta
     * @return estado
     */
    @AuraEnabled
    public static EstadoProposta estadoProposta(Id quoteId) {
        try {
            Quote q = [
                SELECT Name, Recheio_Versao__c, Account.Name, TotalPrice, Recheio_Margem__c, Recheio_Markup_Total__c,
                       Recheio_Vigencia_Inicio__c, Recheio_Vigencia_Fim__c, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c,
                       Opportunity.Recheio_Decisor__r.Name
                FROM Quote WHERE Id = :quoteId LIMIT 1
            ];
            EstadoProposta e = new EstadoProposta();
            e.proposta = q.Name;
            e.versao = q.Recheio_Versao__c;
            e.conta = q.Account?.Name;
            e.total = q.TotalPrice;
            e.margem = q.Recheio_Margem__c;
            e.markup = q.Recheio_Markup_Total__c;
            e.artigos = [SELECT COUNT() FROM QuoteLineItem WHERE QuoteId = :quoteId];
            e.inicio = q.Recheio_Vigencia_Inicio__c;
            e.fim = q.Recheio_Vigencia_Fim__c;
            e.aprovacao = q.RLM_Approval_Status__c == 'Approved' ? 'Aprovada pela Comercial'
                : (q.Recheio_Requer_Aprovacao__c == true ? 'Requer aprovação' : 'Dentro da política de margens');
            e.decisor = q.Opportunity?.Recheio_Decisor__r?.Name;
            e.clausulas = RecheioClausulasContrato.ativas();
            Contract c = RecheioContratoService.contratoDe(quoteId);
            if (c != null) {
                e.contratoId = c.Id;
                e.contratoNome = c.Name;
                e.contratoNumero = c.ContractNumber;
            }
            e.motivo = RecheioContratoService.bloqueio(quoteId);
            e.podeCriar = e.motivo == null;
            return e;
        } catch (Exception ex) {
            throw erro(ex);
        }
    }

    /**
     * @description Cria o contrato da proposta aprovada.
     * @param quoteId proposta
     * @return contrato criado
     */
    @AuraEnabled
    public static Criado criarContrato(Id quoteId) {
        try {
            Id contratoId = RecheioContratoService.criar(quoteId);
            Contract c = [SELECT Name, ContractNumber FROM Contract WHERE Id = :contratoId LIMIT 1];
            Criado r = new Criado();
            r.id = contratoId;
            r.nome = c.Name;
            r.numero = c.ContractNumber;
            return r;
        } catch (Exception ex) {
            throw erro(ex);
        }
    }

    /**
     * @description Dados do painel do contrato.
     * @param contratoId contrato
     * @return painel
     */
    @AuraEnabled(cacheable=true)
    public static Painel painel(Id contratoId) {
        try {
            Contract c = contrato(contratoId);
            Painel p = new Painel();
            p.contrato = cabecalho(c);
            if (c.SourceQuoteId != null) {
                for (QuoteLineItem l : [
                    SELECT Id, Product2Id, Product2.Name, Product2.DisplayUrl, Product2.StockKeepingUnit, Recheio_Codigo_SAP__c,
                           Recheio_Familia__c, Recheio_Unidade__c, Quantity, Recheio_PVP__c, ListPrice, NetUnitPrice, UnitPrice,
                           TotalPrice, UnitCost, Recheio_Markup__c, Recheio_Desconto_PVP__c, Recheio_Semaforo__c
                    FROM QuoteLineItem WHERE QuoteId = :c.SourceQuoteId ORDER BY SortOrder, CreatedDate
                ]) {
                    p.linhas.add(linha(l));
                }
            }
            p.clausulas = RecheioClausulasContrato.clausulas(RecheioClausulasContrato.valores(c));
            documentos(p, contratoId);
            return p;
        } catch (Exception ex) {
            throw erro(ex);
        }
    }

    /**
     * @description Gera o documento do contrato com o modelo do cliente.
     * @param contratoId contrato
     */
    @AuraEnabled
    public static void gerarDocumento(Id contratoId) {
        String falha;
        try {
            falha = RecheioContratoService.gerarDocumento(contratoId);
        } catch (Exception ex) {
            throw erro(ex);
        }
        if (falha != null) {
            throw aura(falha);
        }
    }

    /**
     * @description Gera a revisão interna com custos e margens como ficheiro do contrato.
     * @param contratoId contrato
     */
    @AuraEnabled
    public static void gerarRevisaoInterna(Id contratoId) {
        try {
            RecheioContratoService.gerarRevisaoInterna(contratoId);
        } catch (Exception ex) {
            throw erro(ex);
        }
    }

    /**
     * @description Envia o contrato para assinatura (DocuSign).
     * @param contratoId contrato
     */
    @AuraEnabled
    public static void enviarAssinatura(Id contratoId) {
        try {
            RecheioContratoService.enviarAssinatura(contratoId);
        } catch (Exception ex) {
            throw erro(ex);
        }
    }

    private static Contract contrato(Id contratoId) {
        return [
            SELECT Id, Name, ContractNumber, Status, AccountId, Account.Name, Account.Recheio_NIF__c, Account.Recheio_Cartao__c,
                   StartDate, EndDate, ContractTerm, Recheio_Dias_Fim__c, SourceQuoteId, SourceQuote.Name, SourceQuote.QuoteNumber,
                   SourceOpportunityId, SourceOpportunity.Name, Owner.Name, Recheio_Insignia__c, Recheio_Canal__c, Recheio_Loja__c,
                   Recheio_Restaurantes__c, Recheio_Proposta_Versao__c, Recheio_Decisor__c, Recheio_Decisor__r.Name,
                   Recheio_Decisor__r.Title, Recheio_Decisor__r.Email, Recheio_Signatario__c, Recheio_Signatario__r.Name,
                   Recheio_Signatario__r.Title, Recheio_Valor_Anual__c, Recheio_Valor_PVP__c, Recheio_Poupanca_Cliente__c,
                   Recheio_Desconto_Medio__c, Recheio_Custo_Total__c, Recheio_Margem_Valor__c, Recheio_Margem__c, Recheio_Markup__c,
                   Recheio_N_Artigos__c, Recheio_Linhas_Vermelho__c, Recheio_Linhas_Desconto__c, Recheio_Aprovado_Por__c,
                   Recheio_Data_Aprovacao__c, Recheio_Justificacao_Margem__c, Recheio_Concorrente__c, Recheio_Condicao_Pagamento__c,
                   Recheio_Prazo_Pagamento__c, Recheio_Teto_Revisao__c, Recheio_Pre_Aviso_Revisao__c, Recheio_Pre_Aviso_Renovacao__c,
                   Recheio_Rappel__c, Recheio_Volume_Rappel__c, Recheio_Modelo_Documento__c, Recheio_Estado_Assinatura__c,
                   Recheio_Envio_Assinatura__c, Recheio_Data_Assinatura__c, Recheio_Envelope_DocuSign__c, CustomerSigned.Name,
                   CustomerSignedDate, CompanySigned.Name, CompanySignedDate, Recheio_Estado_SAP__c, Recheio_Envio_SAP__c,
                   Recheio_Referencia_SAP__c, ActivatedDate, CreatedDate
            FROM Contract WHERE Id = :contratoId LIMIT 1
        ];
    }

    private static Cabecalho cabecalho(Contract c) {
        Cabecalho h = new Cabecalho();
        h.id = c.Id;
        h.nome = c.Name;
        h.numero = c.ContractNumber;
        h.estado = c.Status;
        h.contaId = c.AccountId;
        h.conta = c.Account?.Name;
        h.nif = c.Account?.Recheio_NIF__c;
        h.cartao = c.Account?.Recheio_Cartao__c;
        h.insignia = c.Recheio_Insignia__c;
        h.canal = c.Recheio_Canal__c;
        h.loja = c.Recheio_Loja__c;
        h.restaurantes = c.Recheio_Restaurantes__c;
        h.inicio = c.StartDate;
        h.fim = c.EndDate;
        h.termo = c.ContractTerm;
        h.diasFim = c.Recheio_Dias_Fim__c;
        h.propostaId = c.SourceQuoteId;
        h.proposta = c.SourceQuote?.Name;
        h.propostaNumero = c.SourceQuote?.QuoteNumber;
        h.versao = c.Recheio_Proposta_Versao__c;
        h.oportunidadeId = c.SourceOpportunityId;
        h.oportunidade = c.SourceOpportunity?.Name;
        h.comercial = c.Owner?.Name;
        h.decisorId = c.Recheio_Decisor__c;
        h.decisor = c.Recheio_Decisor__r?.Name;
        h.decisorCargo = c.Recheio_Decisor__r?.Title;
        h.decisorEmail = c.Recheio_Decisor__r?.Email;
        h.signatarioId = c.Recheio_Signatario__c;
        h.signatario = c.Recheio_Signatario__r?.Name;
        h.signatarioCargo = c.Recheio_Signatario__r?.Title;
        h.valorAnual = c.Recheio_Valor_Anual__c;
        h.valorPvp = c.Recheio_Valor_PVP__c;
        h.poupanca = c.Recheio_Poupanca_Cliente__c;
        h.descontoMedio = c.Recheio_Desconto_Medio__c;
        h.custo = c.Recheio_Custo_Total__c;
        h.margemValor = c.Recheio_Margem_Valor__c;
        h.margem = c.Recheio_Margem__c;
        h.markup = c.Recheio_Markup__c;
        h.artigos = c.Recheio_N_Artigos__c;
        h.linhasVermelho = c.Recheio_Linhas_Vermelho__c;
        h.linhasDesconto = c.Recheio_Linhas_Desconto__c;
        h.aprovadoPor = c.Recheio_Aprovado_Por__c;
        h.dataAprovacao = c.Recheio_Data_Aprovacao__c;
        h.justificacao = c.Recheio_Justificacao_Margem__c;
        h.concorrente = c.Recheio_Concorrente__c;
        h.condicaoPagamento = c.Recheio_Condicao_Pagamento__c;
        h.prazoPagamento = c.Recheio_Prazo_Pagamento__c;
        h.tetoRevisao = c.Recheio_Teto_Revisao__c;
        h.preAvisoRevisao = c.Recheio_Pre_Aviso_Revisao__c;
        h.preAvisoRenovacao = c.Recheio_Pre_Aviso_Renovacao__c;
        h.rappel = c.Recheio_Rappel__c;
        h.volumeRappel = c.Recheio_Volume_Rappel__c;
        h.modelo = c.Recheio_Modelo_Documento__c;
        h.estadoAssinatura = c.Recheio_Estado_Assinatura__c;
        h.envioAssinatura = c.Recheio_Envio_Assinatura__c;
        h.dataAssinatura = c.Recheio_Data_Assinatura__c;
        h.envelope = c.Recheio_Envelope_DocuSign__c;
        h.clienteAssinou = c.CustomerSigned?.Name;
        h.clienteAssinouEm = c.CustomerSignedDate;
        h.recheioAssinou = c.CompanySigned?.Name;
        h.recheioAssinouEm = c.CompanySignedDate;
        h.estadoSap = c.Recheio_Estado_SAP__c;
        h.envioSap = c.Recheio_Envio_SAP__c;
        h.referenciaSap = c.Recheio_Referencia_SAP__c;
        h.ativadoEm = c.ActivatedDate;
        h.criadoEm = c.CreatedDate;
        return h;
    }

    private static Linha linha(QuoteLineItem q) {
        Linha l = new Linha();
        l.id = q.Id;
        l.produtoId = q.Product2Id;
        l.artigo = q.Product2?.Name;
        l.codigo = String.isNotBlank(q.Recheio_Codigo_SAP__c) ? q.Recheio_Codigo_SAP__c
            : (q.Product2?.StockKeepingUnit != null ? q.Product2.StockKeepingUnit.removeStart('RCH-') : null);
        l.familia = q.Recheio_Familia__c;
        l.unidade = q.Recheio_Unidade__c;
        l.imagem = q.Product2?.DisplayUrl;
        l.quantidade = q.Quantity;
        l.pvp = q.Recheio_PVP__c != null ? q.Recheio_PVP__c : q.ListPrice;
        l.preco = q.NetUnitPrice != null && q.NetUnitPrice > 0 ? q.NetUnitPrice : q.UnitPrice;
        l.desconto = q.Recheio_Desconto_PVP__c;
        l.total = q.TotalPrice;
        l.custo = q.UnitCost;
        l.markup = q.Recheio_Markup__c;
        l.semaforo = q.Recheio_Semaforo__c;
        return l;
    }

    private static void documentos(Painel p, Id contratoId) {
        Set<Id> alvos = new Set<Id>{ contratoId };
        for (ContractDocumentVersion v : [
            SELECT Id, Status, CreatedDate FROM ContractDocumentVersion WHERE ContractId = :contratoId ORDER BY CreatedDate DESC
        ]) {
            alvos.add(v.Id);
            if (p.documentoGerado == null) {
                p.documentoGerado = v.CreatedDate;
                p.documentoEstado = v.Status;
            }
        }
        Set<Id> vistos = new Set<Id>();
        for (ContentDocumentLink l : [
            SELECT ContentDocumentId, ContentDocument.Title, ContentDocument.FileExtension, ContentDocument.ContentSize,
                   ContentDocument.CreatedDate, LinkedEntityId
            FROM ContentDocumentLink WHERE LinkedEntityId IN :alvos ORDER BY ContentDocument.CreatedDate DESC
        ]) {
            if (!vistos.add(l.ContentDocumentId)) {
                continue;
            }
            Documento d = new Documento();
            d.id = l.ContentDocumentId;
            d.titulo = l.ContentDocument.Title;
            d.extensao = l.ContentDocument.FileExtension;
            d.tamanho = l.ContentDocument.ContentSize;
            d.criado = l.ContentDocument.CreatedDate;
            d.interno = d.titulo != null && d.titulo.startsWith('Revisão interna');
            p.documentos.add(d);
        }
    }

    private static AuraHandledException erro(Exception ex) {
        String mensagem = ex.getMessage();
        if (ex instanceof DmlException) {
            mensagem = ((DmlException) ex).getDmlMessage(0);
        }
        return aura(mensagem);
    }

    private static AuraHandledException aura(String mensagem) {
        AuraHandledException a = new AuraHandledException(mensagem);
        a.setMessage(mensagem);
        return a;
    }
}
