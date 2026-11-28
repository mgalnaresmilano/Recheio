/**
 * @description Margem da proposta Recheio: semáforo por família, linhas com alerta e o seu
 *              motivo, estado da aprovação da Comercial e comparação entre versões (v1 e v2).
 */
public with sharing class RecheioPropostaController {
    /** @description Resposta completa do componente. */
    public class Margem {
        @AuraEnabled public Cabecalho proposta;
        @AuraEnabled public List<Familia> familias = new List<Familia>();
        @AuraEnabled public List<Linha> alertas = new List<Linha>();
        @AuraEnabled public Integer totalLinhas = 0;
        @AuraEnabled public Integer verdes = 0;
        @AuraEnabled public Integer amarelas = 0;
        @AuraEnabled public Integer vermelhas = 0;
        @AuraEnabled public List<Decisao> decisoes = new List<Decisao>();
        @AuraEnabled public List<Outra> outrasVersoes = new List<Outra>();
    }

    /** @description Cabeçalho da proposta. */
    public class Cabecalho {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Decimal versao;
        @AuraEnabled public String estado;
        @AuraEnabled public String aprovacao;
        @AuraEnabled public Boolean requerAprovacao;
        @AuraEnabled public Decimal total;
        @AuraEnabled public Decimal custo;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal linhasVermelho;
        @AuraEnabled public Decimal linhasDesconto;
        @AuraEnabled public String canal;
        @AuraEnabled public String conta;
        @AuraEnabled public Id oportunidadeId;
        @AuraEnabled public String oportunidade;
        @AuraEnabled public String cardex;
        @AuraEnabled public Date validade;
        @AuraEnabled public String motivoVersao;
    }

    /** @description Semáforo de uma família. */
    public class Familia {
        @AuraEnabled public String nome;
        @AuraEnabled public Integer linhas = 0;
        @AuraEnabled public Integer verdes = 0;
        @AuraEnabled public Integer amarelas = 0;
        @AuraEnabled public Integer vermelhas = 0;
        @AuraEnabled public Decimal total = 0;
        @AuraEnabled public Decimal custo = 0;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal limiarVerde;
        @AuraEnabled public Decimal limiarVermelho;
        @AuraEnabled public String semaforo;
    }

    /** @description Linha da proposta. */
    public class Linha {
        @AuraEnabled public Id id;
        @AuraEnabled public Id produtoId;
        @AuraEnabled public String artigo;
        @AuraEnabled public String codigoSap;
        @AuraEnabled public String familia;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal pvp;
        @AuraEnabled public Decimal precoCardex;
        @AuraEnabled public Decimal precoLiquido;
        @AuraEnabled public Decimal custo;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal desconto;
        @AuraEnabled public Decimal limiarVermelho;
        @AuraEnabled public Decimal descontoMaximo;
        @AuraEnabled public Boolean descontoAcima;
        @AuraEnabled public String semaforo;
        @AuraEnabled public String motivo;
        @AuraEnabled public Decimal total;
    }

    /** @description Decisão da Comercial sobre a proposta. */
    public class Decisao {
        @AuraEnabled public Id id;
        @AuraEnabled public String estado;
        @AuraEnabled public String revisor;
        @AuraEnabled public String comentario;
        @AuraEnabled public Datetime data;
    }

    /** @description Outra versão da mesma oportunidade, para comparar. */
    public class Outra {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Decimal versao;
    }

    /** @description Comparação de duas versões. */
    public class Comparacao {
        @AuraEnabled public Resumo antes;
        @AuraEnabled public Resumo depois;
        @AuraEnabled public List<Diferenca> linhas = new List<Diferenca>();
        @AuraEnabled public Integer alteradas = 0;
        @AuraEnabled public Integer novas = 0;
        @AuraEnabled public Integer removidas = 0;
    }

    /** @description Totais de uma versão. */
    public class Resumo {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Decimal versao;
        @AuraEnabled public Decimal total;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal linhasVermelho;
        @AuraEnabled public Decimal linhasDesconto;
        @AuraEnabled public String aprovacao;
    }

    /** @description Diferença de um artigo entre versões. */
    public class Diferenca {
        @AuraEnabled public Id produtoId;
        @AuraEnabled public String artigo;
        @AuraEnabled public String familia;
        @AuraEnabled public String tipo;
        @AuraEnabled public Decimal precoAntes;
        @AuraEnabled public Decimal precoDepois;
        @AuraEnabled public Decimal markupAntes;
        @AuraEnabled public Decimal markupDepois;
        @AuraEnabled public String semaforoAntes;
        @AuraEnabled public String semaforoDepois;
        @AuraEnabled public Decimal quantidadeAntes;
        @AuraEnabled public Decimal quantidadeDepois;
    }

    /**
     * @description Carrega a margem da proposta.
     * @param quoteId proposta
     * @return dados do componente
     */
    @AuraEnabled(cacheable=true)
    public static Margem obter(Id quoteId) {
        Quote q = proposta(quoteId);
        Margem r = new Margem();
        r.proposta = cabecalho(q);
        Map<String, Familia> porFamilia = new Map<String, Familia>();
        List<Linha> vermelhas = new List<Linha>();
        List<Linha> outras = new List<Linha>();
        for (QuoteLineItem qli : linhas(quoteId)) {
            Linha l = linha(qli);
            r.totalLinhas++;
            String nomeFamilia = String.isBlank(l.familia) ? 'Sem família' : l.familia;
            Familia f = porFamilia.get(nomeFamilia);
            if (f == null) {
                f = new Familia();
                f.nome = nomeFamilia;
                f.limiarVerde = qli.Recheio_Limiar_Verde__c;
                f.limiarVermelho = qli.Recheio_Limiar_Vermelho__c;
                porFamilia.put(nomeFamilia, f);
            }
            f.linhas++;
            f.total += l.total != null ? l.total : 0;
            f.custo += custoLinha(l);
            if (l.semaforo == RecheioMargemService.VERMELHO) {
                f.vermelhas++;
                r.vermelhas++;
                vermelhas.add(l);
            } else if (l.semaforo == RecheioMargemService.AMARELO) {
                f.amarelas++;
                r.amarelas++;
                outras.add(l);
            } else {
                f.verdes++;
                r.verdes++;
                if (l.descontoAcima == true) {
                    outras.add(l);
                }
            }
        }
        for (Familia f : porFamilia.values()) {
            f.markup = f.custo > 0 ? ((f.total / f.custo - 1) * 100).setScale(1) : null;
            f.semaforo = f.vermelhas > 0 ? RecheioMargemService.VERMELHO
                : (f.amarelas > 0 ? RecheioMargemService.AMARELO : RecheioMargemService.VERDE);
            f.total = f.total.setScale(2);
            r.familias.add(f);
        }
        r.familias = ordenarFamilias(r.familias);
        r.alertas.addAll(ordenarPorMarkup(vermelhas));
        r.alertas.addAll(ordenarPorMarkup(outras));
        r.decisoes = decisoes(quoteId);
        for (Quote o : [
            SELECT Id, Name, Recheio_Versao__c FROM Quote
            WHERE OpportunityId = :q.OpportunityId AND Id != :quoteId AND OpportunityId != null
            ORDER BY Recheio_Versao__c ASC NULLS FIRST, CreatedDate ASC
        ]) {
            Outra x = new Outra();
            x.id = o.Id;
            x.nome = o.Name;
            x.versao = o.Recheio_Versao__c;
            r.outrasVersoes.add(x);
        }
        return r;
    }

    /**
     * @description Compara a proposta com outra versão (por omissão a versão anterior da oportunidade).
     * @param quoteId versão atual
     * @param outraId versão a comparar; se vier vazia usa a anterior
     * @return comparação, ou null se não houver outra versão
     */
    @AuraEnabled(cacheable=true)
    public static Comparacao comparar(Id quoteId, Id outraId) {
        Quote atual = proposta(quoteId);
        Id anteriorId = outraId != null ? outraId : versaoAnterior(atual);
        if (anteriorId == null) {
            return null;
        }
        Quote anterior = proposta(anteriorId);
        Comparacao c = new Comparacao();
        c.antes = resumo(anterior);
        c.depois = resumo(atual);

        Map<Id, Linha> antes = porProduto(linhas(anteriorId));
        Map<Id, Linha> depois = porProduto(linhas(quoteId));
        List<Diferenca> alteradas = new List<Diferenca>();
        List<Diferenca> novas = new List<Diferenca>();
        List<Diferenca> removidas = new List<Diferenca>();
        List<Diferenca> iguais = new List<Diferenca>();
        for (Id produto : depois.keySet()) {
            Linha d = depois.get(produto);
            Linha a = antes.get(produto);
            Diferenca x = diferenca(a, d);
            if (a == null) {
                x.tipo = 'Nova';
                novas.add(x);
            } else if (a.precoLiquido != d.precoLiquido || a.quantidade != d.quantidade) {
                x.tipo = 'Alterada';
                alteradas.add(x);
            } else {
                x.tipo = 'Igual';
                iguais.add(x);
            }
        }
        for (Id produto : antes.keySet()) {
            if (!depois.containsKey(produto)) {
                Diferenca x = diferenca(antes.get(produto), null);
                x.tipo = 'Removida';
                removidas.add(x);
            }
        }
        c.alteradas = alteradas.size();
        c.novas = novas.size();
        c.removidas = removidas.size();
        c.linhas.addAll(alteradas);
        c.linhas.addAll(novas);
        c.linhas.addAll(removidas);
        c.linhas.addAll(iguais);
        return c;
    }

    private static Quote proposta(Id quoteId) {
        return [
            SELECT Id, Name, Recheio_Versao__c, Status, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c, TotalPrice,
                   Recheio_Custo_Total__c, Recheio_Markup_Total__c, Recheio_Linhas_Vermelho__c, Recheio_Linhas_Desconto__c,
                   Recheio_Canal__c, Account.Name, OpportunityId, Opportunity.Name, Contract.Name, PricingContract.Name,
                   ExpirationDate, Recheio_Motivo_Versao__c, CreatedDate
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
    }

    private static List<QuoteLineItem> linhas(Id quoteId) {
        return [
            SELECT Id, Product2Id, Product2.Name, Product2.StockKeepingUnit, Recheio_Codigo_SAP__c, Recheio_Familia__c,
                   Quantity, UnitPrice, NetUnitPrice, TotalPrice, UnitCost, Discount, Recheio_PVP__c, Recheio_Preco_Cardex__c,
                   Recheio_Markup__c, Recheio_Desconto_PVP__c, Recheio_Limiar_Verde__c, Recheio_Limiar_Vermelho__c,
                   Recheio_Desconto_Maximo__c, Recheio_Desconto_Acima__c, Recheio_Semaforo__c, Recheio_Motivo_Alerta__c
            FROM QuoteLineItem WHERE QuoteId = :quoteId ORDER BY SortOrder, CreatedDate
        ];
    }

    private static Cabecalho cabecalho(Quote q) {
        Cabecalho c = new Cabecalho();
        c.id = q.Id;
        c.nome = q.Name;
        c.versao = q.Recheio_Versao__c;
        c.estado = q.Status;
        c.aprovacao = q.RLM_Approval_Status__c;
        c.requerAprovacao = q.Recheio_Requer_Aprovacao__c;
        c.total = q.TotalPrice;
        c.custo = q.Recheio_Custo_Total__c;
        c.markup = q.Recheio_Markup_Total__c;
        c.linhasVermelho = q.Recheio_Linhas_Vermelho__c;
        c.linhasDesconto = q.Recheio_Linhas_Desconto__c;
        c.canal = q.Recheio_Canal__c;
        c.conta = q.Account?.Name;
        c.oportunidadeId = q.OpportunityId;
        c.oportunidade = q.Opportunity?.Name;
        c.cardex = q.PricingContract?.Name != null ? q.PricingContract.Name : q.Contract?.Name;
        c.validade = q.ExpirationDate;
        c.motivoVersao = q.Recheio_Motivo_Versao__c;
        return c;
    }

    private static Linha linha(QuoteLineItem q) {
        Linha l = new Linha();
        l.id = q.Id;
        l.produtoId = q.Product2Id;
        l.artigo = q.Product2?.Name;
        l.codigoSap = String.isNotBlank(q.Recheio_Codigo_SAP__c) ? q.Recheio_Codigo_SAP__c
            : (q.Product2?.StockKeepingUnit != null ? q.Product2.StockKeepingUnit.removeStart('RCH-') : null);
        l.familia = q.Recheio_Familia__c;
        l.quantidade = q.Quantity;
        l.pvp = q.Recheio_PVP__c;
        l.precoCardex = q.Recheio_Preco_Cardex__c;
        l.precoLiquido = q.NetUnitPrice != null && q.NetUnitPrice > 0 ? q.NetUnitPrice : q.UnitPrice;
        l.custo = q.UnitCost;
        l.markup = q.Recheio_Markup__c;
        l.desconto = q.Recheio_Desconto_PVP__c;
        l.limiarVermelho = q.Recheio_Limiar_Vermelho__c;
        l.descontoMaximo = q.Recheio_Desconto_Maximo__c;
        l.descontoAcima = q.Recheio_Desconto_Acima__c;
        l.semaforo = q.Recheio_Semaforo__c;
        l.motivo = q.Recheio_Motivo_Alerta__c;
        l.total = q.TotalPrice;
        return l;
    }

    private static Decimal custoLinha(Linha l) {
        if (l.custo != null && l.quantidade != null) {
            return l.custo * l.quantidade;
        }
        if (l.total != null && l.markup != null && l.markup > -100) {
            return l.total / (1 + l.markup / 100);
        }
        return 0;
    }

    private static List<Decisao> decisoes(Id quoteId) {
        List<Decisao> out = new List<Decisao>();
        for (ApprovalWorkItem w : [
            SELECT Id, Status, ReviewedBy.Name, AssignedTo.Name, Comments, ReviewedDate, CreatedDate
            FROM ApprovalWorkItem WHERE RelatedRecordId = :quoteId ORDER BY CreatedDate DESC LIMIT 5
        ]) {
            Decisao d = new Decisao();
            d.id = w.Id;
            d.estado = w.Status;
            d.revisor = w.ReviewedBy?.Name != null ? w.ReviewedBy.Name : w.AssignedTo?.Name;
            d.comentario = w.Comments;
            d.data = w.ReviewedDate != null ? w.ReviewedDate : w.CreatedDate;
            out.add(d);
        }
        return out;
    }

    private static Id versaoAnterior(Quote atual) {
        if (atual.OpportunityId == null) {
            return null;
        }
        Decimal v = atual.Recheio_Versao__c != null ? atual.Recheio_Versao__c : 1;
        List<Quote> anteriores = [
            SELECT Id FROM Quote
            WHERE OpportunityId = :atual.OpportunityId AND Id != :atual.Id
              AND (Recheio_Versao__c < :v OR (Recheio_Versao__c = null AND CreatedDate < :atual.CreatedDate))
            ORDER BY Recheio_Versao__c DESC NULLS LAST, CreatedDate DESC LIMIT 1
        ];
        return anteriores.isEmpty() ? null : anteriores[0].Id;
    }

    private static Resumo resumo(Quote q) {
        Resumo r = new Resumo();
        r.id = q.Id;
        r.nome = q.Name;
        r.versao = q.Recheio_Versao__c;
        r.total = q.TotalPrice;
        r.markup = q.Recheio_Markup_Total__c;
        r.linhasVermelho = q.Recheio_Linhas_Vermelho__c;
        r.linhasDesconto = q.Recheio_Linhas_Desconto__c;
        r.aprovacao = q.RLM_Approval_Status__c;
        return r;
    }

    private static Map<Id, Linha> porProduto(List<QuoteLineItem> qlis) {
        Map<Id, Linha> out = new Map<Id, Linha>();
        for (QuoteLineItem q : qlis) {
            out.put(q.Product2Id, linha(q));
        }
        return out;
    }

    private static Diferenca diferenca(Linha a, Linha d) {
        Linha base = d != null ? d : a;
        Diferenca x = new Diferenca();
        x.produtoId = base.produtoId;
        x.artigo = base.artigo;
        x.familia = base.familia;
        if (a != null) {
            x.precoAntes = a.precoLiquido;
            x.markupAntes = a.markup;
            x.semaforoAntes = a.semaforo;
            x.quantidadeAntes = a.quantidade;
        }
        if (d != null) {
            x.precoDepois = d.precoLiquido;
            x.markupDepois = d.markup;
            x.semaforoDepois = d.semaforo;
            x.quantidadeDepois = d.quantidade;
        }
        return x;
    }

    private static List<Linha> ordenarPorMarkup(List<Linha> linhas) {
        List<Linha> out = new List<Linha>();
        List<Linha> resto = linhas.clone();
        while (!resto.isEmpty()) {
            Integer menor = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                Decimal a = resto[i].markup != null ? resto[i].markup : 999;
                Decimal b = resto[menor].markup != null ? resto[menor].markup : 999;
                if (a < b) {
                    menor = i;
                }
            }
            out.add(resto.remove(menor));
        }
        return out;
    }

    private static List<Familia> ordenarFamilias(List<Familia> familias) {
        List<Familia> out = new List<Familia>();
        List<Familia> resto = familias.clone();
        while (!resto.isEmpty()) {
            Integer maior = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                if (resto[i].total > resto[maior].total) {
                    maior = i;
                }
            }
            out.add(resto.remove(maior));
        }
        return out;
    }
}
