/**
 * @description Política comercial Recheio aplicada a cada linha de proposta.
 *              O procedimento de preços põe o preço líquido e o custo; aqui calcula-se
 *              o markup sobre custo, o desconto sobre o PVP da loja, o preço Cardex do
 *              cliente e o semáforo com os limiares editáveis de Recheio_Limiar_Margem__c.
 *              Quando a Direção Comercial muda um limiar, as propostas abertas recalculam-se.
 */
public with sharing class RecheioMargemService {
    public static final String VERDE = 'Verde';
    public static final String AMARELO = 'Amarelo';
    public static final String VERMELHO = 'Vermelho';
    public static final String CANAL_PADRAO = 'Cash & Carry';
    public static final Set<String> ESTADOS_FECHADOS = new Set<String>{ 'Accepted', 'Denied', 'Rejected' };

    private static final String COST_BOOK = 'Standard Cost Book';

    /** @description Limiar resolvido para uma linha. */
    public class Limiar {
        public Decimal verde;
        public Decimal vermelho;
        public Decimal descontoMaximo;
    }

    /**
     * @description Calcula os campos de margem nas linhas (before insert / before update).
     * @param linhas linhas de proposta no contexto do trigger
     */
    public static void calcular(List<QuoteLineItem> linhas) {
        Set<Id> quoteIds = new Set<Id>();
        Set<Id> produtoIds = new Set<Id>();
        Set<Id> pbeIds = new Set<Id>();
        for (QuoteLineItem l : linhas) {
            quoteIds.add(l.QuoteId);
            produtoIds.add(l.Product2Id);
            if (l.PricebookEntryId != null) {
                pbeIds.add(l.PricebookEntryId);
            }
        }
        Map<Id, Quote> quotes = new Map<Id, Quote>([
            SELECT Id, CurrencyIsoCode, Recheio_Canal__c, ContractId, PricingContractId,
                   Account.Recheio_Canal__c, Pricebook2Id, Opportunity.Recheio_Cardex_Anterior__c
            FROM Quote WHERE Id IN :quoteIds
        ]);
        Map<Id, Product2> produtos = new Map<Id, Product2>([
            SELECT Id, Recheio_Familia__c, Recheio_Subfamilia__c, Recheio_Promocao__c, Recheio_Estado_Artigo__c, Name
            FROM Product2 WHERE Id IN :produtoIds
        ]);
        Map<Id, Decimal> pvpPorPbe = new Map<Id, Decimal>();
        for (PricebookEntry pbe : [SELECT Id, UnitPrice FROM PricebookEntry WHERE Id IN :pbeIds]) {
            pvpPorPbe.put(pbe.Id, pbe.UnitPrice);
        }
        Map<String, Decimal> custos = custos(produtoIds, quotes.values());
        Map<String, Decimal> cardex = precosCardex(produtoIds, quotes.values());
        List<Recheio_Limiar_Margem__c> limiares = limiaresAtivos();

        for (QuoteLineItem l : linhas) {
            Quote q = quotes.get(l.QuoteId);
            Product2 p = produtos.get(l.Product2Id);
            if (q == null || p == null) {
                continue;
            }
            String canal = canalDe(q);
            Limiar lim = resolver(limiares, canal, p.Recheio_Familia__c, p.Recheio_Subfamilia__c);
            Decimal pvp = pvpPorPbe.containsKey(l.PricebookEntryId) ? pvpPorPbe.get(l.PricebookEntryId) : l.ListPrice;
            Decimal custo = l.UnitCost != null && l.UnitCost > 0 ? l.UnitCost : custos.get(l.Product2Id + '|' + q.CurrencyIsoCode);
            Decimal liquido = precoLiquido(l);
            Id contrato = contratoDe(q);

            l.Recheio_Familia__c = p.Recheio_Familia__c;
            l.Recheio_PVP__c = pvp;
            l.Recheio_Preco_Cardex__c = contrato != null ? cardex.get(contrato + '|' + l.Product2Id) : null;
            l.Recheio_Promocao__c = p.Recheio_Promocao__c;
            l.Recheio_Limiar_Verde__c = lim.verde;
            l.Recheio_Limiar_Vermelho__c = lim.vermelho;
            l.Recheio_Desconto_Maximo__c = lim.descontoMaximo;
            l.Recheio_Markup__c = (custo != null && custo > 0 && liquido != null)
                ? (((liquido / custo) - 1) * 100).setScale(1) : null;
            l.Recheio_Desconto_PVP__c = (pvp != null && pvp > 0 && liquido != null)
                ? (((pvp - liquido) / pvp) * 100).setScale(1) : null;
            aplicarSemaforo(l, p);
        }
    }

    /**
     * @description Semáforo e motivo do alerta a partir dos valores já calculados na linha.
     * @param l linha com markup, desconto e limiares
     * @param p artigo da linha
     */
    public static void aplicarSemaforo(QuoteLineItem l, Product2 p) {
        List<String> motivos = new List<String>();
        Decimal mk = l.Recheio_Markup__c;
        if (mk == null) {
            l.Recheio_Semaforo__c = null;
        } else if (mk < 0) {
            l.Recheio_Semaforo__c = VERMELHO;
            motivos.add('Abaixo do custo (' + pct(mk) + ')');
        } else if (l.Recheio_Limiar_Vermelho__c != null && mk < l.Recheio_Limiar_Vermelho__c) {
            l.Recheio_Semaforo__c = VERMELHO;
            motivos.add('Markup ' + pct(mk) + ' abaixo de ' + pct(l.Recheio_Limiar_Vermelho__c));
        } else if (l.Recheio_Limiar_Verde__c != null && mk < l.Recheio_Limiar_Verde__c) {
            l.Recheio_Semaforo__c = AMARELO;
            motivos.add('Markup ' + pct(mk) + ' abaixo do objetivo de ' + pct(l.Recheio_Limiar_Verde__c));
        } else {
            l.Recheio_Semaforo__c = VERDE;
        }
        Decimal descontoPvp = l.Recheio_Desconto_PVP__c;
        l.Recheio_Desconto_Acima__c = descontoPvp != null && l.Recheio_Desconto_Maximo__c != null
            && descontoPvp > l.Recheio_Desconto_Maximo__c;
        if (l.Recheio_Desconto_Acima__c) {
            motivos.add('Desconto ' + pct(descontoPvp) + ' acima do máximo de ' + pct(l.Recheio_Desconto_Maximo__c));
        }
        if (p != null && p.Recheio_Estado_Artigo__c == 'Descontinuado') {
            motivos.add('Artigo descontinuado');
        }
        l.Recheio_Motivo_Alerta__c = motivos.isEmpty() ? null : String.join(motivos, ' · ').left(255);
    }

    /**
     * @description Recalcula as linhas das propostas abertas afetadas por limiares alterados.
     *              Revenue Cloud recusa DML em QuoteLineItem dentro do trigger de outro objeto,
     *              por isso o recálculo corre numa transação própria.
     * @param familias famílias cujos limiares mudaram
     */
    public static void recalcularPropostasAbertas(Set<String> familias) {
        if (familias == null || familias.isEmpty()) {
            return;
        }
        System.enqueueJob(new Recalculo(familias));
    }

    /** @description Recálculo assíncrono das linhas abertas de umas famílias. */
    public class Recalculo implements Queueable {
        private final Set<String> familias;

        /**
         * @description Construtor.
         * @param familias famílias a recalcular
         */
        public Recalculo(Set<String> familias) {
            this.familias = familias;
        }

        /**
         * @description Atualiza as linhas para disparar o cálculo do trigger.
         * @param ctx contexto do job
         */
        public void execute(QueueableContext ctx) {
            List<QuoteLineItem> linhas = [
                SELECT Id FROM QuoteLineItem
                WHERE Product2.Recheio_Familia__c IN :familias AND Quote.Status NOT IN :ESTADOS_FECHADOS
                LIMIT 5000
            ];
            if (!linhas.isEmpty()) {
                Database.update(linhas, true, AccessLevel.SYSTEM_MODE);
            }
        }
    }

    /**
     * @description Limiar aplicável: primeiro a subfamília, depois a família, depois o padrão.
     * @param limiares limiares ativos
     * @param canal canal da proposta
     * @param familia família do artigo
     * @param subfamilia subfamília do artigo
     * @return limiar resolvido (nunca nulo)
     */
    public static Limiar resolver(List<Recheio_Limiar_Margem__c> limiares, String canal, String familia, String subfamilia) {
        Recheio_Limiar_Margem__c porFamilia;
        Recheio_Limiar_Margem__c porSubfamilia;
        for (Recheio_Limiar_Margem__c r : limiares) {
            if (r.Canal__c != canal || r.Familia__c != familia) {
                continue;
            }
            if (String.isBlank(r.Subfamilia__c)) {
                porFamilia = r;
            } else if (subfamilia != null && r.Subfamilia__c.equalsIgnoreCase(subfamilia)) {
                porSubfamilia = r;
            }
        }
        Recheio_Limiar_Margem__c escolhido = porSubfamilia != null ? porSubfamilia : porFamilia;
        Limiar out = new Limiar();
        out.verde = escolhido != null ? escolhido.Verde__c : 17;
        out.vermelho = escolhido != null ? escolhido.Vermelho__c : 14;
        out.descontoMaximo = escolhido != null ? escolhido.Desconto_Maximo__c : 10;
        return out;
    }

    private static String canalDe(Quote q) {
        if (String.isNotBlank(q.Recheio_Canal__c)) {
            return q.Recheio_Canal__c;
        }
        return String.isNotBlank(q.Account?.Recheio_Canal__c) ? q.Account.Recheio_Canal__c : CANAL_PADRAO;
    }

    private static Decimal precoLiquido(QuoteLineItem l) {
        if (l.NetUnitPrice != null && l.NetUnitPrice > 0) {
            return l.NetUnitPrice;
        }
        if (l.UnitPrice == null) {
            return null;
        }
        Decimal d = l.Discount != null ? l.Discount : 0;
        return l.UnitPrice * (1 - d / 100);
    }

    private static List<Recheio_Limiar_Margem__c> limiaresAtivos() {
        return [
            SELECT Canal__c, Familia__c, Subfamilia__c, Verde__c, Vermelho__c, Desconto_Maximo__c
            FROM Recheio_Limiar_Margem__c WHERE Ativo__c = true
        ];
    }

    private static Map<String, Decimal> custos(Set<Id> produtoIds, List<Quote> quotes) {
        Set<String> moedas = new Set<String>();
        for (Quote q : quotes) {
            moedas.add(q.CurrencyIsoCode);
        }
        Map<String, Decimal> out = new Map<String, Decimal>();
        for (CostBookEntry c : [
            SELECT ProductId, Cost, CurrencyIsoCode FROM CostBookEntry
            WHERE ProductId IN :produtoIds AND CostBook.Name = :COST_BOOK AND CurrencyIsoCode IN :moedas
            ORDER BY EffectiveFrom ASC
        ]) {
            out.put(c.ProductId + '|' + c.CurrencyIsoCode, c.Cost);
        }
        return out;
    }

    /**
     * @description Contrato cujo preço é o "Preço Cardex" da linha: o que precifica a proposta,
     *              o que dela nasceu ou, numa renovação, o Cardex que a oportunidade renova.
     */
    private static Id contratoDe(Quote q) {
        if (q.PricingContractId != null) {
            return q.PricingContractId;
        }
        return q.ContractId != null ? q.ContractId : q.Opportunity?.Recheio_Cardex_Anterior__c;
    }

    private static Map<String, Decimal> precosCardex(Set<Id> produtoIds, List<Quote> quotes) {
        Set<Id> contratos = new Set<Id>();
        for (Quote q : quotes) {
            Id c = contratoDe(q);
            if (c != null) {
                contratos.add(c);
            }
        }
        Map<String, Decimal> out = new Map<String, Decimal>();
        if (contratos.isEmpty()) {
            return out;
        }
        for (ContractItemPrice cip : [
            SELECT ContractId, ItemId, Price FROM ContractItemPrice
            WHERE ContractId IN :contratos AND ItemId IN :produtoIds
        ]) {
            out.put(cip.ContractId + '|' + cip.ItemId, cip.Price);
        }
        return out;
    }

    private static String pct(Decimal v) {
        return v.setScale(1).format() + ' %';
    }
}
