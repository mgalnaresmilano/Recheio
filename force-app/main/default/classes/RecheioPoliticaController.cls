/**
 * @description Editor da política de margem da Direção Comercial (Recheio_Limiar_Margem__c).
 *              Para cada limiar devolve os markups das linhas abertas que governa, para o
 *              componente simular quantas linhas mudam de cor antes de gravar.
 */
public with sharing class RecheioPoliticaController {
    /** @description Um limiar com o impacto nas propostas abertas. */
    public class Limiar {
        @AuraEnabled public Id id;
        @AuraEnabled public String canal;
        @AuraEnabled public String familia;
        @AuraEnabled public String subfamilia;
        @AuraEnabled public Decimal verde;
        @AuraEnabled public Decimal vermelho;
        @AuraEnabled public Decimal descontoMaximo;
        @AuraEnabled public Boolean ativo;
        @AuraEnabled public String alteradoPor;
        @AuraEnabled public Datetime alteradoEm;
        @AuraEnabled public List<Decimal> markupsAbertos = new List<Decimal>();
    }

    /** @description Alteração enviada pelo componente. */
    public class Alteracao {
        @AuraEnabled public Id id { get; set; }
        @AuraEnabled public Decimal verde { get; set; }
        @AuraEnabled public Decimal vermelho { get; set; }
        @AuraEnabled public Decimal descontoMaximo { get; set; }
        @AuraEnabled public Boolean ativo { get; set; }
    }

    /**
     * @description Lista os limiares e o markup das linhas abertas de cada um.
     * @return limiares por canal, família e subfamília
     */
    @AuraEnabled
    public static List<Limiar> listar() {
        List<Recheio_Limiar_Margem__c> registos = [
            SELECT Id, Canal__c, Familia__c, Subfamilia__c, Verde__c, Vermelho__c, Desconto_Maximo__c, Ativo__c,
                   LastModifiedBy.Name, LastModifiedDate
            FROM Recheio_Limiar_Margem__c
            ORDER BY Canal__c, Familia__c, Subfamilia__c NULLS FIRST
        ];
        Map<String, Limiar> porChave = new Map<String, Limiar>();
        List<Limiar> out = new List<Limiar>();
        for (Recheio_Limiar_Margem__c r : registos) {
            Limiar l = new Limiar();
            l.id = r.Id;
            l.canal = r.Canal__c;
            l.familia = r.Familia__c;
            l.subfamilia = r.Subfamilia__c;
            l.verde = r.Verde__c;
            l.vermelho = r.Vermelho__c;
            l.descontoMaximo = r.Desconto_Maximo__c;
            l.ativo = r.Ativo__c;
            l.alteradoPor = r.LastModifiedBy?.Name;
            l.alteradoEm = r.LastModifiedDate;
            out.add(l);
            if (r.Ativo__c) {
                porChave.put(chave(r.Canal__c, r.Familia__c, r.Subfamilia__c), l);
            }
        }
        for (QuoteLineItem q : [
            SELECT Recheio_Markup__c, Product2.Recheio_Familia__c, Product2.Recheio_Subfamilia__c,
                   Quote.Recheio_Canal__c, Quote.Account.Recheio_Canal__c
            FROM QuoteLineItem
            WHERE Quote.Status NOT IN :RecheioMargemService.ESTADOS_FECHADOS AND Recheio_Markup__c != null
            LIMIT 5000
        ]) {
            String canal = String.isNotBlank(q.Quote.Recheio_Canal__c) ? q.Quote.Recheio_Canal__c
                : (String.isNotBlank(q.Quote.Account?.Recheio_Canal__c) ? q.Quote.Account.Recheio_Canal__c : RecheioMargemService.CANAL_PADRAO);
            Limiar l = porChave.get(chave(canal, q.Product2.Recheio_Familia__c, q.Product2.Recheio_Subfamilia__c));
            if (l == null) {
                l = porChave.get(chave(canal, q.Product2.Recheio_Familia__c, null));
            }
            if (l != null) {
                l.markupsAbertos.add(q.Recheio_Markup__c);
            }
        }
        return out;
    }

    /**
     * @description Grava os limiares alterados. O trigger recalcula as propostas abertas.
     * @param alteracoes limiares com os novos valores
     * @return número de limiares gravados
     */
    @AuraEnabled
    public static Integer guardar(List<Alteracao> alteracoes) {
        if (alteracoes == null || alteracoes.isEmpty()) {
            return 0;
        }
        List<Recheio_Limiar_Margem__c> registos = new List<Recheio_Limiar_Margem__c>();
        for (Alteracao a : alteracoes) {
            if (a.verde == null || a.vermelho == null) {
                throw erro('Indique o objetivo e o limiar vermelho.');
            }
            if (a.vermelho > a.verde) {
                throw erro('O limiar vermelho (' + a.vermelho + ' %) não pode ser superior ao objetivo (' + a.verde + ' %).');
            }
            if (a.verde > 100 || a.vermelho < -50) {
                throw erro('Os limiares têm de estar entre −50 % e 100 %.');
            }
            if (a.descontoMaximo != null && (a.descontoMaximo < 0 || a.descontoMaximo > 100)) {
                throw erro('O desconto máximo tem de estar entre 0 % e 100 %.');
            }
            registos.add(new Recheio_Limiar_Margem__c(
                Id = a.id, Verde__c = a.verde, Vermelho__c = a.vermelho,
                Desconto_Maximo__c = a.descontoMaximo, Ativo__c = a.ativo != false
            ));
        }
        Database.update(registos, AccessLevel.USER_MODE);
        return registos.size();
    }

    private static String chave(String canal, String familia, String subfamilia) {
        return (canal + '|' + familia + '|' + (String.isBlank(subfamilia) ? '' : subfamilia)).toLowerCase();
    }

    private static AuraHandledException erro(String mensagem) {
        AuraHandledException e = new AuraHandledException(mensagem);
        e.setMessage(mensagem);
        return e;
    }
}
