/**
 * @description Cria e ajusta propostas Recheio com Place Sales Transaction, para que o
 *              procedimento de preços resolva PVP, custo e preço líquido como no line editor.
 */
public with sharing class RecheioPropostaService {
    private static final Integer VALIDADE_DIAS = 30;

    /** @description Erro funcional ao criar ou ajustar uma proposta. */
    public class RecheioPropostaException extends Exception {}

    /** @description Linha pedida: artigo, quantidade e preço líquido acordado (opcional). */
    public class Linha {
        public String sku;
        public Decimal quantidade;
        public Decimal precoAlvo;

        /**
         * @description Construtor.
         * @param sku StockKeepingUnit do artigo
         * @param quantidade quantidade
         * @param precoAlvo preço líquido unitário pretendido; nulo para o PVP
         */
        public Linha(String sku, Decimal quantidade, Decimal precoAlvo) {
            this.sku = sku;
            this.quantidade = quantidade;
            this.precoAlvo = precoAlvo;
        }
    }

    /**
     * @description Cria uma proposta para a oportunidade com as linhas pedidas.
     * @param opportunityId oportunidade
     * @param nome nome da proposta
     * @param linhas linhas a criar
     * @return Id da proposta criada
     */
    public static Id criar(Id opportunityId, String nome, List<Linha> linhas) {
        return criar(opportunityId, nome, linhas, null);
    }

    /**
     * @description Cria uma proposta com os preços de um contrato (Cardex). O procedimento lê o
     *              contrato em PricingContractId e casa cada linha pela sua StartDate, por isso as
     *              linhas começam no início do contrato quando este ainda não começou.
     * @param opportunityId oportunidade
     * @param nome nome da proposta
     * @param linhas linhas a criar; sem preço pretendido ficam com o preço do contrato
     * @param contratoId contrato cujos preços se aplicam; nulo para PVP
     * @return Id da proposta criada
     */
    public static Id criar(Id opportunityId, String nome, List<Linha> linhas, Id contratoId) {
        Opportunity opp = [
            SELECT Id, AccountId, CurrencyIsoCode, Pricebook2Id FROM Opportunity WHERE Id = :opportunityId LIMIT 1
        ];
        Id pricebookId = opp.Pricebook2Id != null ? opp.Pricebook2Id : pricebookEstandar();
        Map<String, PricebookEntry> pbes = entradas(pricebookId, opp.CurrencyIsoCode, linhas);

        RevSalesTrxn.RecordResource cabecera = new RevSalesTrxn.RecordResource(Quote.getSobjectType(), 'POST');
        cabecera.fieldValues = new Map<String, Object>{
            'Name' => nome.left(80),
            'OpportunityId' => opp.Id,
            'QuoteAccountId' => opp.AccountId,
            'Pricebook2Id' => pricebookId,
            'ExpirationDate' => String.valueOf(Date.today().addDays(VALIDADE_DIAS))
        };
        Date dataInicio = Date.today();
        if (contratoId != null) {
            cabecera.fieldValues.put('ContractId', contratoId);
            cabecera.fieldValues.put('PricingContractId', contratoId);
            Contract c = [SELECT StartDate FROM Contract WHERE Id = :contratoId LIMIT 1];
            if (c.StartDate != null && c.StartDate > dataInicio) {
                dataInicio = c.StartDate;
            }
        }
        List<RevSalesTrxn.RecordWithReferenceRequest> grafo = new List<RevSalesTrxn.RecordWithReferenceRequest>{
            new RevSalesTrxn.RecordWithReferenceRequest('refQuote', cabecera)
        };
        String inicio = String.valueOf(dataInicio);
        Integer n = 0;
        for (Linha l : linhas) {
            PricebookEntry pbe = pbes.get(l.sku);
            RevSalesTrxn.RecordResource r = new RevSalesTrxn.RecordResource(QuoteLineItem.getSobjectType(), 'POST');
            r.fieldValues = new Map<String, Object>{
                'Product2Id' => pbe.Product2Id,
                'PricebookEntryId' => pbe.Id,
                'Quantity' => String.valueOf(l.quantidade),
                'StartDate' => inicio,
                'QuoteId' => '@{refQuote.id}'
            };
            if (contratoId != null) {
                r.fieldValues.put('PricingContractId', contratoId);
            }
            Decimal desconto = descontoUnitario(pbe.UnitPrice, l.precoAlvo);
            if (desconto > 0) {
                r.fieldValues.put('DiscountAmount', String.valueOf(desconto));
            }
            grafo.add(new RevSalesTrxn.RecordWithReferenceRequest('refLinha' + (++n), r));
        }
        return executar('recheioProposta', grafo, true);
    }

    /**
     * @description Acrescenta linhas a uma proposta existente e repreça-a.
     * @param quoteId proposta
     * @param linhas linhas novas
     */
    public static void adicionar(Id quoteId, List<Linha> linhas) {
        substituir(quoteId, new Set<Id>(), linhas);
    }

    /**
     * @description Apaga linhas e acrescenta outras na mesma transação de preços (por exemplo,
     *              um artigo descontinuado trocado pelo seu substituto).
     * @param quoteId proposta
     * @param apagar linhas a apagar
     * @param novas linhas a criar
     */
    public static void substituir(Id quoteId, Set<Id> apagar, List<Linha> novas) {
        Quote q = [SELECT Id, Pricebook2Id, CurrencyIsoCode FROM Quote WHERE Id = :quoteId LIMIT 1];
        Map<String, PricebookEntry> pbes = novas.isEmpty()
            ? new Map<String, PricebookEntry>() : entradas(q.Pricebook2Id, q.CurrencyIsoCode, novas);
        RevSalesTrxn.RecordResource cabecera = new RevSalesTrxn.RecordResource(Quote.getSobjectType(), 'PATCH', quoteId);
        cabecera.fieldValues = new Map<String, Object>();
        List<RevSalesTrxn.RecordWithReferenceRequest> grafo = new List<RevSalesTrxn.RecordWithReferenceRequest>{
            new RevSalesTrxn.RecordWithReferenceRequest('refQuote', cabecera)
        };
        Integer n = 0;
        for (Id linhaId : apagar) {
            RevSalesTrxn.RecordResource r = new RevSalesTrxn.RecordResource(QuoteLineItem.getSobjectType(), 'DELETE', linhaId);
            r.fieldValues = new Map<String, Object>();
            grafo.add(new RevSalesTrxn.RecordWithReferenceRequest('refApagar' + (++n), r));
        }
        String inicio = String.valueOf(Date.today());
        for (Linha l : novas) {
            PricebookEntry pbe = pbes.get(l.sku);
            RevSalesTrxn.RecordResource r = new RevSalesTrxn.RecordResource(QuoteLineItem.getSobjectType(), 'POST');
            r.fieldValues = new Map<String, Object>{
                'Product2Id' => pbe.Product2Id,
                'PricebookEntryId' => pbe.Id,
                'Quantity' => String.valueOf(l.quantidade),
                'StartDate' => inicio,
                'QuoteId' => '@{refQuote.id}'
            };
            Decimal desconto = descontoUnitario(pbe.UnitPrice, l.precoAlvo);
            if (desconto > 0) {
                r.fieldValues.put('DiscountAmount', String.valueOf(desconto));
            }
            grafo.add(new RevSalesTrxn.RecordWithReferenceRequest('refLinha' + (++n), r));
        }
        executar('recheioLinhas', grafo, !novas.isEmpty());
    }

    /**
     * @description Muda o preço líquido de linhas existentes e repreça a proposta.
     * @param quoteId proposta
     * @param precoPorLinha preço líquido unitário pretendido por linha
     */
    public static void ajustarPrecos(Id quoteId, Map<Id, Decimal> precoPorLinha) {
        RevSalesTrxn.RecordResource cabecera = new RevSalesTrxn.RecordResource(Quote.getSobjectType(), 'PATCH', quoteId);
        cabecera.fieldValues = new Map<String, Object>();
        List<RevSalesTrxn.RecordWithReferenceRequest> grafo = new List<RevSalesTrxn.RecordWithReferenceRequest>{
            new RevSalesTrxn.RecordWithReferenceRequest('refQuote', cabecera)
        };
        Integer n = 0;
        for (QuoteLineItem qli : [
            SELECT Id, ListPrice FROM QuoteLineItem WHERE QuoteId = :quoteId AND Id IN :precoPorLinha.keySet()
        ]) {
            RevSalesTrxn.RecordResource r = new RevSalesTrxn.RecordResource(QuoteLineItem.getSobjectType(), 'PATCH', qli.Id);
            r.fieldValues = new Map<String, Object>{
                'DiscountAmount' => String.valueOf(descontoUnitario(qli.ListPrice, precoPorLinha.get(qli.Id)))
            };
            grafo.add(new RevSalesTrxn.RecordWithReferenceRequest('refLinha' + (++n), r));
        }
        executar('recheioAjuste', grafo, false);
    }

    /**
     * @description Desconto unitário para chegar ao preço pretendido a partir do PVP.
     * @param pvp preço de lista
     * @param precoAlvo preço líquido pretendido
     * @return desconto unitário (zero quando não há preço pretendido ou é superior ao PVP)
     */
    public static Decimal descontoUnitario(Decimal pvp, Decimal precoAlvo) {
        if (pvp == null || precoAlvo == null || precoAlvo >= pvp) {
            return 0;
        }
        return (pvp - precoAlvo).setScale(2);
    }

    private static Id executar(String nome, List<RevSalesTrxn.RecordWithReferenceRequest> grafo, Boolean validarCatalogo) {
        RevSalesTrxn.ConfigurationOptionsInput opcoes = new RevSalesTrxn.ConfigurationOptionsInput();
        opcoes.validateProductCatalog = validarCatalogo;
        opcoes.validateAmendRenewCancel = false;
        opcoes.executeConfigurationRules = false;
        opcoes.addDefaultConfiguration = false;
        RevSalesTrxn.PlaceSalesTransactionResponse resp = RevSalesTrxn.PlaceSalesTransactionExecutor.execute(
            new RevSalesTrxn.GraphRequest(nome, grafo),
            RevSalesTrxn.PricingPreferenceEnum.SYSTEM,
            RevSalesTrxn.ConfigurationExecutionEnum.SKIP,
            opcoes,
            null
        );
        if (resp == null || !resp.isSuccess) {
            throw new RecheioPropostaException(resp != null && resp.errorResponse != null
                ? String.valueOf(resp.errorResponse) : 'Não foi possível gravar a proposta.');
        }
        return resp.salesTransactionId != null ? Id.valueOf(resp.salesTransactionId) : null;
    }

    private static Map<String, PricebookEntry> entradas(Id pricebookId, String moeda, List<Linha> linhas) {
        Set<String> skus = new Set<String>();
        for (Linha l : linhas) {
            skus.add(l.sku);
        }
        Map<String, PricebookEntry> out = new Map<String, PricebookEntry>();
        for (PricebookEntry pbe : [
            SELECT Id, Product2Id, Product2.StockKeepingUnit, UnitPrice FROM PricebookEntry
            WHERE Pricebook2Id = :pricebookId AND Product2.StockKeepingUnit IN :skus
              AND CurrencyIsoCode = :moeda AND IsActive = true
        ]) {
            out.put(pbe.Product2.StockKeepingUnit, pbe);
        }
        for (String sku : skus) {
            if (!out.containsKey(sku)) {
                throw new RecheioPropostaException('Falta o preço ' + moeda + ' do artigo ' + sku + '.');
            }
        }
        return out;
    }

    private static Id pricebookEstandar() {
        if (Test.isRunningTest()) {
            return Test.getStandardPricebookId();
        }
        return [SELECT Id FROM Pricebook2 WHERE IsStandard = true LIMIT 1].Id;
    }
}
