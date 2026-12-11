/**
 * @description Insight da oportunidade Recheio: saúde da renovação, linhas do Cardex anterior
 *              em risco porque o custo atual já não deixa margem, e versões da proposta.
 */
public with sharing class RecheioOportunidadeController {
    private static final String COST_BOOK = 'Standard Cost Book';

    /** @description Resposta completa do componente. */
    public class Insight {
        @AuraEnabled public Cabecalho oportunidade;
        @AuraEnabled public Saude saude;
        @AuraEnabled public List<LinhaRisco> linhasRisco = new List<LinhaRisco>();
        @AuraEnabled public Integer totalArtigosCardex = 0;
        @AuraEnabled public Integer linhasVermelho = 0;
        @AuraEnabled public Integer linhasAmarelo = 0;
        /** Margem anual que falta para levar as linhas em vermelho ao preço mínimo, com o volume do Cardex. */
        @AuraEnabled public Decimal impactoAnual = 0;
        /** Markup e desconto médio s/ PVP do Cardex com o custo de hoje, ponderados pelo volume do Cardex. */
        @AuraEnabled public Decimal markupCardex;
        @AuraEnabled public Decimal descontoCardex;
        @AuraEnabled public List<Versao> versoes = new List<Versao>();
        @AuraEnabled public List<Passo> proximosPassos = new List<Passo>();
    }

    /** @description Cabeçalho da oportunidade. */
    public class Cabecalho {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public String etapa;
        @AuraEnabled public String tipo;
        @AuraEnabled public String origem;
        @AuraEnabled public String canal;
        @AuraEnabled public Decimal valor;
        @AuraEnabled public Date fecho;
        @AuraEnabled public Integer diasParaFecho;
        @AuraEnabled public Date vigenciaInicio;
        @AuraEnabled public Date vigenciaFim;
        @AuraEnabled public String estadoAprovacao;
        @AuraEnabled public Id cardexAnteriorId;
        @AuraEnabled public String cardexAnterior;
        @AuraEnabled public Date cardexFim;
        @AuraEnabled public Integer cardexDiasParaFim;
    }

    /** @description Pontuação da saúde e os fatores que a explicam. */
    public class Saude {
        @AuraEnabled public Integer pontuacao = 100;
        @AuraEnabled public String estado;
        @AuraEnabled public String tom;
        @AuraEnabled public List<Fator> fatores = new List<Fator>();
    }

    /** @description Um fator da saúde. */
    public class Fator {
        @AuraEnabled public String nome;
        @AuraEnabled public String detalhe;
        @AuraEnabled public Integer impacto;
        @AuraEnabled public String tom;
    }

    /** @description Artigo do Cardex anterior cujo preço já não cumpre a política com o custo atual. */
    public class LinhaRisco {
        @AuraEnabled public Id produtoId;
        @AuraEnabled public String artigo;
        @AuraEnabled public String codigoSap;
        @AuraEnabled public String familia;
        @AuraEnabled public Decimal precoCardex;
        @AuraEnabled public Decimal custoAtual;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal limiarVermelho;
        @AuraEnabled public Decimal limiarVerde;
        @AuraEnabled public Decimal precoMinimo;
        @AuraEnabled public Decimal precoObjetivo;
        @AuraEnabled public String semaforo;
        @AuraEnabled public Decimal pvp;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal impactoAnual;
    }

    /** @description Uma versão da proposta. */
    public class Versao {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Decimal numero;
        @AuraEnabled public String estado;
        @AuraEnabled public String aprovacao;
        @AuraEnabled public Boolean requerAprovacao;
        @AuraEnabled public Decimal total;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal linhasVermelho;
        @AuraEnabled public Decimal linhasDesconto;
        @AuraEnabled public String motivo;
        @AuraEnabled public Datetime criada;
    }

    /** @description Tarefa ou reunião em aberto da oportunidade. */
    public class Passo {
        @AuraEnabled public Id id;
        @AuraEnabled public String tipo;
        @AuraEnabled public String assunto;
        @AuraEnabled public Date data;
        @AuraEnabled public Boolean atrasada = false;
    }

    /**
     * @description Carrega o insight da oportunidade.
     * @param opportunityId oportunidade
     * @return dados do componente
     */
    @AuraEnabled(cacheable=true)
    public static Insight obter(Id opportunityId) {
        Opportunity o = [
            SELECT Id, Name, AccountId, Account.Name, Account.Recheio_Canal__c, Account.Recheio_Variacao_YoY__c,
                   Account.Recheio_Risco_Perda__c, Account.Recheio_Concorrente_Principal__c, StageName, Recheio_Tipo__c,
                   Recheio_Origem__c, Recheio_Canal__c, Amount, CloseDate, Recheio_Vigencia_Inicio__c,
                   Recheio_Vigencia_Fim__c, Recheio_Estado_Aprovacao__c, Recheio_Concorrente__c,
                   Recheio_Cardex_Anterior__c, Recheio_Cardex_Anterior__r.Name, Recheio_Cardex_Anterior__r.EndDate,
                   Pricebook2Id
            FROM Opportunity WHERE Id = :opportunityId LIMIT 1
        ];
        Insight r = new Insight();
        r.oportunidade = cabecalho(o);
        linhasEmRisco(r, o);
        r.versoes = versoes(o.Id);
        r.proximosPassos = passos(o.Id);
        r.saude = saude(r, o);
        return r;
    }

    private static Cabecalho cabecalho(Opportunity o) {
        Cabecalho c = new Cabecalho();
        c.id = o.Id;
        c.nome = o.Name;
        c.contaId = o.AccountId;
        c.conta = o.Account?.Name;
        c.etapa = o.StageName;
        c.tipo = o.Recheio_Tipo__c;
        c.origem = o.Recheio_Origem__c;
        c.canal = canal(o);
        c.valor = o.Amount;
        c.fecho = o.CloseDate;
        c.diasParaFecho = o.CloseDate != null ? Date.today().daysBetween(o.CloseDate) : null;
        c.vigenciaInicio = o.Recheio_Vigencia_Inicio__c;
        c.vigenciaFim = o.Recheio_Vigencia_Fim__c;
        c.estadoAprovacao = o.Recheio_Estado_Aprovacao__c;
        c.cardexAnteriorId = o.Recheio_Cardex_Anterior__c;
        c.cardexAnterior = o.Recheio_Cardex_Anterior__r?.Name;
        c.cardexFim = o.Recheio_Cardex_Anterior__r?.EndDate;
        c.cardexDiasParaFim = c.cardexFim != null ? Date.today().daysBetween(c.cardexFim) : null;
        return c;
    }

    private static String canal(Opportunity o) {
        if (String.isNotBlank(o.Recheio_Canal__c)) {
            return o.Recheio_Canal__c;
        }
        return String.isNotBlank(o.Account?.Recheio_Canal__c) ? o.Account.Recheio_Canal__c : RecheioMargemService.CANAL_PADRAO;
    }

    private static void linhasEmRisco(Insight r, Opportunity o) {
        if (o.Recheio_Cardex_Anterior__c == null) {
            return;
        }
        List<ContractItemPrice> cips = [
            SELECT ItemId, Price FROM ContractItemPrice WHERE ContractId = :o.Recheio_Cardex_Anterior__c
        ];
        r.totalArtigosCardex = cips.size();
        Set<Id> produtos = new Set<Id>();
        for (ContractItemPrice c : cips) {
            produtos.add(c.ItemId);
        }
        // ItemId é polimórfico (Product2 ou ProductCategory): os campos do artigo vêm à parte
        Map<Id, Product2> artigos = new Map<Id, Product2>([
            SELECT Id, Name, StockKeepingUnit, Recheio_Familia__c, Recheio_Subfamilia__c FROM Product2 WHERE Id IN :produtos
        ]);
        Map<Id, Decimal> custos = custosAtuais(produtos);
        Map<Id, Decimal> pvps = new Map<Id, Decimal>();
        if (o.Pricebook2Id != null) {
            for (PricebookEntry e : [
                SELECT Product2Id, UnitPrice FROM PricebookEntry
                WHERE Pricebook2Id = :o.Pricebook2Id AND Product2Id IN :produtos AND CurrencyIsoCode = 'EUR'
            ]) {
                pvps.put(e.Product2Id, e.UnitPrice);
            }
        }
        // volume anual: as quantidades da proposta adjudicada que deu origem ao Cardex
        Map<Id, Decimal> volumes = new Map<Id, Decimal>();
        for (QuoteLineItem l : [
            SELECT Product2Id, Quantity FROM QuoteLineItem
            WHERE Quote.ContractId = :o.Recheio_Cardex_Anterior__c AND Quote.Status = 'Accepted'
        ]) {
            volumes.put(l.Product2Id, l.Quantity);
        }
        List<Recheio_Limiar_Margem__c> limiares = [
            SELECT Canal__c, Familia__c, Subfamilia__c, Verde__c, Vermelho__c, Desconto_Maximo__c
            FROM Recheio_Limiar_Margem__c WHERE Ativo__c = true
        ];
        String canal = canal(o);
        List<LinhaRisco> vermelhas = new List<LinhaRisco>();
        List<LinhaRisco> amarelas = new List<LinhaRisco>();
        Decimal venda = 0;
        Decimal custoTotal = 0;
        Decimal vendaComPvp = 0;
        Decimal pvpTotal = 0;
        for (ContractItemPrice c : cips) {
            Decimal custo = custos.get(c.ItemId);
            Product2 p = artigos.get(c.ItemId);
            if (p == null || custo == null || custo <= 0 || c.Price == null) {
                continue;
            }
            Decimal volume = volumes.containsKey(c.ItemId) ? volumes.get(c.ItemId) : 1;
            venda += c.Price * volume;
            custoTotal += custo * volume;
            Decimal pvp = pvps.get(c.ItemId);
            if (pvp != null && pvp > 0) {
                vendaComPvp += c.Price * volume;
                pvpTotal += pvp * volume;
            }
            RecheioMargemService.Limiar lim = RecheioMargemService.resolver(
                limiares, canal, p.Recheio_Familia__c, p.Recheio_Subfamilia__c);
            Decimal mk = ((c.Price / custo - 1) * 100).setScale(1);
            String semaforo = mk < lim.vermelho ? RecheioMargemService.VERMELHO
                : (mk < lim.verde ? RecheioMargemService.AMARELO : RecheioMargemService.VERDE);
            if (semaforo == RecheioMargemService.VERDE) {
                continue;
            }
            LinhaRisco l = new LinhaRisco();
            l.produtoId = c.ItemId;
            l.artigo = p.Name;
            l.codigoSap = p.StockKeepingUnit != null ? p.StockKeepingUnit.removeStart('RCH-') : null;
            l.familia = p.Recheio_Familia__c;
            l.precoCardex = c.Price;
            l.custoAtual = custo;
            l.markup = mk;
            l.limiarVermelho = lim.vermelho;
            l.limiarVerde = lim.verde;
            l.precoMinimo = (custo * (1 + lim.vermelho / 100)).setScale(2, System.RoundingMode.CEILING);
            l.precoObjetivo = (custo * (1 + lim.verde / 100)).setScale(2, System.RoundingMode.CEILING);
            l.semaforo = semaforo;
            l.pvp = pvps.get(c.ItemId);
            l.quantidade = volumes.get(c.ItemId);
            l.impactoAnual = l.quantidade != null && l.precoMinimo > c.Price
                ? ((l.precoMinimo - c.Price) * l.quantidade).setScale(2) : 0;
            if (semaforo == RecheioMargemService.VERMELHO) {
                r.impactoAnual += l.impactoAnual;
                vermelhas.add(l);
            } else {
                amarelas.add(l);
            }
        }
        r.linhasVermelho = vermelhas.size();
        r.linhasAmarelo = amarelas.size();
        r.markupCardex = custoTotal > 0 ? ((venda.divide(custoTotal, 6) - 1) * 100).setScale(1) : null;
        r.descontoCardex = pvpTotal > 0 ? ((1 - vendaComPvp.divide(pvpTotal, 6)) * 100).setScale(1) : null;
        r.linhasRisco.addAll(ordenarPorMarkup(vermelhas));
        r.linhasRisco.addAll(ordenarPorMarkup(amarelas));
    }

    private static List<LinhaRisco> ordenarPorMarkup(List<LinhaRisco> linhas) {
        List<LinhaRisco> out = new List<LinhaRisco>();
        List<LinhaRisco> resto = linhas.clone();
        while (!resto.isEmpty()) {
            Integer menor = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                if (resto[i].markup < resto[menor].markup) {
                    menor = i;
                }
            }
            out.add(resto.remove(menor));
        }
        return out;
    }

    private static Map<Id, Decimal> custosAtuais(Set<Id> produtos) {
        Map<Id, Decimal> out = new Map<Id, Decimal>();
        Datetime agora = Datetime.now();
        // ordenado por data: a entrada mais recente em vigor fica por último e prevalece
        for (CostBookEntry c : [
            SELECT ProductId, Cost FROM CostBookEntry
            WHERE ProductId IN :produtos AND CostBook.Name = :COST_BOOK AND CurrencyIsoCode = 'EUR'
              AND EffectiveFrom <= :agora
            ORDER BY EffectiveFrom ASC
        ]) {
            out.put(c.ProductId, c.Cost);
        }
        return out;
    }

    private static List<Versao> versoes(Id opportunityId) {
        List<Versao> out = new List<Versao>();
        for (Quote q : [
            SELECT Id, Name, Recheio_Versao__c, Status, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c, TotalPrice,
                   Recheio_Markup_Total__c, Recheio_Linhas_Vermelho__c, Recheio_Linhas_Desconto__c,
                   Recheio_Motivo_Versao__c, CreatedDate
            FROM Quote WHERE OpportunityId = :opportunityId
            ORDER BY Recheio_Versao__c ASC NULLS FIRST, CreatedDate ASC
        ]) {
            Versao v = new Versao();
            v.id = q.Id;
            v.nome = q.Name;
            v.numero = q.Recheio_Versao__c;
            v.estado = q.Status;
            v.aprovacao = q.RLM_Approval_Status__c;
            v.requerAprovacao = q.Recheio_Requer_Aprovacao__c;
            v.total = q.TotalPrice;
            v.markup = q.Recheio_Markup_Total__c;
            v.linhasVermelho = q.Recheio_Linhas_Vermelho__c;
            v.linhasDesconto = q.Recheio_Linhas_Desconto__c;
            v.motivo = q.Recheio_Motivo_Versao__c;
            v.criada = q.CreatedDate;
            out.add(v);
        }
        return out;
    }

    private static List<Passo> passos(Id opportunityId) {
        List<Passo> out = new List<Passo>();
        Date hoje = Date.today();
        for (Task t : [
            SELECT Id, Subject, ActivityDate FROM Task
            WHERE WhatId = :opportunityId AND IsClosed = false ORDER BY ActivityDate ASC NULLS LAST LIMIT 5
        ]) {
            Passo p = new Passo();
            p.id = t.Id;
            p.tipo = 'Tarefa';
            p.assunto = t.Subject;
            p.data = t.ActivityDate;
            p.atrasada = t.ActivityDate != null && t.ActivityDate < hoje;
            out.add(p);
        }
        for (Event e : [
            SELECT Id, Subject, ActivityDate FROM Event
            WHERE WhatId = :opportunityId AND ActivityDate >= :hoje ORDER BY ActivityDate LIMIT 3
        ]) {
            Passo p = new Passo();
            p.id = e.Id;
            p.tipo = 'Reunião';
            p.assunto = e.Subject;
            p.data = e.ActivityDate;
            out.add(p);
        }
        return out;
    }

    private static Saude saude(Insight r, Opportunity o) {
        Saude s = new Saude();
        Cabecalho c = r.oportunidade;

        if (c.cardexDiasParaFim != null) {
            Integer dias = c.cardexDiasParaFim;
            Integer impacto = dias <= 15 ? -20 : (dias <= 30 ? -10 : 0);
            fator(s, 'Prazo', dias < 0 ? 'O Cardex anterior já terminou' : 'O Cardex anterior termina dentro de ' + dias + ' dias', impacto);
        }

        if (r.totalArtigosCardex > 0) {
            Integer impacto = -Math.min(25, r.linhasVermelho * 3) - Math.min(10, r.linhasAmarelo);
            String detalhe = r.linhasVermelho + ' de ' + r.totalArtigosCardex + ' artigos abaixo do limiar vermelho com o custo atual'
                + (r.linhasAmarelo > 0 ? ' e ' + r.linhasAmarelo + ' abaixo do objetivo' : '');
            fator(s, 'Margem', r.linhasVermelho + r.linhasAmarelo == 0 ? 'Todos os preços do Cardex cumprem a política' : detalhe, impacto);
        }

        Decimal variacao = o.Account?.Recheio_Variacao_YoY__c;
        if (variacao != null) {
            Integer impacto = variacao < -5 ? -10 : (variacao < 0 ? -5 : 0);
            fator(s, 'Tendência do cliente', 'Faturação ' + (variacao >= 0 ? '+' : '') + variacao.setScale(1).format() + ' % face ao ano anterior', impacto);
        }

        String concorrente = String.isNotBlank(o.Recheio_Concorrente__c) ? o.Recheio_Concorrente__c : o.Account?.Recheio_Concorrente_Principal__c;
        if (String.isNotBlank(concorrente)) {
            String risco = o.Account?.Recheio_Risco_Perda__c;
            Integer impacto = risco == 'Alto' ? -15 : (risco == 'Médio' ? -5 : 0);
            fator(s, 'Concorrência', concorrente + ' a disputar o cliente · risco ' + (risco != null ? risco.toLowerCase() : 'por avaliar'), impacto);
        }

        Boolean temPasso = false;
        Boolean atrasado = false;
        for (Passo p : r.proximosPassos) {
            temPasso = true;
            atrasado = atrasado || p.atrasada;
        }
        fator(s, 'Próximo passo',
            !temPasso ? 'Sem tarefa nem reunião marcada' : (atrasado ? 'Há tarefas em atraso' : 'Próximo passo marcado'),
            !temPasso ? -10 : (atrasado ? -5 : 0));

        if (r.versoes.isEmpty()) {
            fator(s, 'Proposta', 'Ainda sem proposta', c.tipo == 'Renovação de Cardex' ? -5 : 0);
        } else {
            Versao ultima = r.versoes[r.versoes.size() - 1];
            Boolean pendente = ultima.requerAprovacao == true && ultima.aprovacao != 'Approved';
            fator(s, 'Proposta', 'Versão ' + (ultima.numero != null ? String.valueOf(ultima.numero.intValue()) : '1') + ' · '
                + (pendente ? 'requer aprovação da Comercial' : (ultima.aprovacao == 'Approved' ? 'aprovada' : 'dentro da política')),
                pendente ? -5 : 0);
        }

        s.pontuacao = Math.max(0, s.pontuacao);
        if (s.pontuacao >= 75) {
            s.estado = 'Saudável';
            s.tom = 'verde';
        } else if (s.pontuacao >= 50) {
            s.estado = 'Atenção';
            s.tom = 'amarelo';
        } else {
            s.estado = 'Em risco';
            s.tom = 'vermelho';
        }
        return s;
    }

    private static void fator(Saude s, String nome, String detalhe, Integer impacto) {
        Fator f = new Fator();
        f.nome = nome;
        f.detalhe = detalhe;
        f.impacto = impacto;
        f.tom = impacto <= -10 ? 'vermelho' : (impacto < 0 ? 'amarelo' : 'verde');
        s.fatores.add(f);
        s.pontuacao += impacto;
    }
}
