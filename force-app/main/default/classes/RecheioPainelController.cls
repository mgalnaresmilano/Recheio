/**
 * @description Liga o Painel Comercial aos registos reais: Ids das contas pelo nome,
 *              oportunidades de renovação abertas e Cardex vigentes com a contagem decrescente.
 */
public with sharing class RecheioPainelController {
    /** @description Registos reais que o Painel usa para navegar e atualizar os números. */
    public class Registos {
        @AuraEnabled public Map<String, Id> contas = new Map<String, Id>();
        @AuraEnabled public Map<String, Id> renovacoes = new Map<String, Id>();
        @AuraEnabled public List<Cardex> cardex = new List<Cardex>();
    }

    /** @description Cardex vigente de uma conta. */
    public class Cardex {
        @AuraEnabled public String conta;
        @AuraEnabled public Id contaId;
        @AuraEnabled public Id contratoId;
        @AuraEnabled public Integer dias;
        @AuraEnabled public Decimal valorAnual;
        @AuraEnabled public Decimal artigos;
        @AuraEnabled public Id renovacaoId;
        @AuraEnabled public Integer propostasRenovacao = 0;
    }

    /**
     * @description Carrega os registos reais da demo.
     * @return contas, renovações e Cardex vigentes
     */
    @AuraEnabled(cacheable=true)
    public static Registos registos() {
        Registos r = new Registos();
        for (Account a : [
            SELECT Id, Name FROM Account WHERE RecordType.DeveloperName = 'Recheio_Cliente' ORDER BY Name LIMIT 500
        ]) {
            r.contas.put(a.Name, a.Id);
        }
        Map<Id, Integer> propostas = new Map<Id, Integer>();
        for (Opportunity o : [
            SELECT Id, Account.Name, (SELECT Id FROM Quotes) FROM Opportunity
            WHERE Recheio_Tipo__c = 'Renovação de Cardex' AND IsClosed = false AND AccountId != null
            ORDER BY CloseDate
        ]) {
            if (!r.renovacoes.containsKey(o.Account.Name)) {
                r.renovacoes.put(o.Account.Name, o.Id);
            }
            propostas.put(o.Id, o.Quotes.size());
        }
        Date hoje = Date.today();
        for (Contract c : [
            SELECT Id, AccountId, Account.Name, EndDate, Recheio_Valor_Anual__c, Recheio_N_Artigos__c, Recheio_Renovacao__c
            FROM Contract
            WHERE Status = 'Activated' AND Recheio_Insignia__c != null AND EndDate >= :hoje AND StartDate <= :hoje
            ORDER BY EndDate
        ]) {
            Cardex x = new Cardex();
            x.conta = c.Account.Name;
            x.contaId = c.AccountId;
            x.contratoId = c.Id;
            x.dias = hoje.daysBetween(c.EndDate);
            x.valorAnual = c.Recheio_Valor_Anual__c;
            x.artigos = c.Recheio_N_Artigos__c;
            x.renovacaoId = c.Recheio_Renovacao__c != null ? c.Recheio_Renovacao__c : r.renovacoes.get(c.Account.Name);
            x.propostasRenovacao = x.renovacaoId != null && propostas.containsKey(x.renovacaoId) ? propostas.get(x.renovacaoId) : 0;
            r.cardex.add(x);
        }
        return r;
    }
}
