/**
 * @description Dados do Conta 360 Recheio: ficha, KPIs, 12 meses de faturação, famílias,
 *              Cardex com contagem decrescente, crédito, próximas ações e oportunidades.
 *              Num grupo económico soma os restaurantes (ParentId).
 */
public with sharing class RecheioConta360Controller {
    private static final List<String> TODAS_FAMILIAS = new List<String>{
        'Mercearia', 'Congelados', 'Frutas e legumes', 'Laticínios e ovos', 'Talho e charcutaria',
        'Peixaria', 'Bebidas', 'Garrafeira', 'Detergentes e higiene', 'Descartáveis'
    };

    /** @description Resposta completa do componente. */
    public class Conta360 {
        @AuraEnabled public Ficha ficha;
        @AuraEnabled public List<Mes> meses = new List<Mes>();
        @AuraEnabled public List<Familia> familias = new List<Familia>();
        @AuraEnabled public List<String> familiasAusentes = new List<String>();
        @AuraEnabled public Cardex cardex;
        @AuraEnabled public List<Acao> acoes = new List<Acao>();
        @AuraEnabled public List<Oportunidade> oportunidades = new List<Oportunidade>();
        @AuraEnabled public List<Contacto> contactos = new List<Contacto>();
    }

    /** @description Ficha e KPIs da conta. */
    public class Ficha {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public String grupo;
        @AuraEnabled public Id grupoId;
        @AuraEnabled public List<String> restaurantes = new List<String>();
        @AuraEnabled public String segmento;
        @AuraEnabled public String canal;
        @AuraEnabled public String loja;
        @AuraEnabled public String territorio;
        @AuraEnabled public String abc;
        @AuraEnabled public String estado;
        @AuraEnabled public String nif;
        @AuraEnabled public String cartao;
        @AuraEnabled public String cidade;
        @AuraEnabled public Date clienteDesde;
        @AuraEnabled public String condicaoPagamento;
        @AuraEnabled public String concorrente;
        @AuraEnabled public String risco;
        @AuraEnabled public String preferencias;
        @AuraEnabled public Decimal faturacao12m;
        @AuraEnabled public Decimal objetivo;
        @AuraEnabled public Decimal cumprimento;
        @AuraEnabled public Decimal variacao;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Date ultimaCompra;
        @AuraEnabled public Integer diasSemComprar;
        @AuraEnabled public Date ultimaVisita;
        @AuraEnabled public Date proximaVisita;
        @AuraEnabled public Decimal limiteCredito;
        @AuraEnabled public Decimal creditoUtilizado;
        @AuraEnabled public Decimal creditoDisponivel;
        @AuraEnabled public Decimal creditoPct;
    }

    /** @description Faturação de um mês. */
    public class Mes {
        @AuraEnabled public Date mes;
        @AuraEnabled public Decimal faturacao = 0;
        @AuraEnabled public Decimal custo = 0;
        @AuraEnabled public Decimal markup;
    }

    /** @description Faturação de uma família em 12 meses. */
    public class Familia {
        @AuraEnabled public String nome;
        @AuraEnabled public Decimal faturacao = 0;
        @AuraEnabled public Decimal custo = 0;
        @AuraEnabled public Decimal peso;
        @AuraEnabled public Decimal markup;
    }

    /** @description Cardex vigente. */
    public class Cardex {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Date inicio;
        @AuraEnabled public Date fim;
        @AuraEnabled public Integer diasParaFim;
        @AuraEnabled public Integer diasTotais;
        @AuraEnabled public Decimal nArtigos;
        @AuraEnabled public Decimal valorAnual;
        @AuraEnabled public String insignia;
        @AuraEnabled public String estadoSap;
        @AuraEnabled public String referenciaSap;
        @AuraEnabled public Id renovacaoId;
        @AuraEnabled public String renovacaoNome;
        @AuraEnabled public String renovacaoEtapa;
    }

    /** @description Tarefa ou reunião em aberto. */
    public class Acao {
        @AuraEnabled public Id id;
        @AuraEnabled public String tipo;
        @AuraEnabled public String assunto;
        @AuraEnabled public Date data;
        @AuraEnabled public Datetime inicio;
        @AuraEnabled public String prioridade;
        @AuraEnabled public Boolean atrasada = false;
        @AuraEnabled public String relacionado;
    }

    /** @description Oportunidade em aberto. */
    public class Oportunidade {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public String etapa;
        @AuraEnabled public String tipo;
        @AuraEnabled public Decimal valor;
        @AuraEnabled public Date fecho;
        @AuraEnabled public String estadoAprovacao;
    }

    /** @description Contacto principal. */
    public class Contacto {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public String cargo;
        @AuraEnabled public String telefone;
        @AuraEnabled public String email;
    }

    /**
     * @description Carrega o 360 da conta.
     * @param accountId conta
     * @return dados do componente
     */
    @AuraEnabled(cacheable=true)
    public static Conta360 obter(Id accountId) {
        Account a = [
            SELECT Id, Name, ParentId, Parent.Name, Recheio_Segmento__c, Recheio_Canal__c, Recheio_Loja__c,
                   Recheio_Territorio__c, Recheio_Classificacao_ABC__c, Recheio_Estado_Cliente__c, Recheio_NIF__c,
                   Recheio_Cartao__c, BillingCity, Recheio_Cliente_Desde__c, Recheio_Condicao_Pagamento__c,
                   Recheio_Concorrente_Principal__c, Recheio_Risco_Perda__c, Recheio_Preferencias__c,
                   Recheio_Faturacao_12M__c, Recheio_Objetivo_Anual__c, Recheio_Variacao_YoY__c, Recheio_Markup_Medio__c,
                   Recheio_Ultima_Compra__c, Recheio_Ultima_Visita__c, Recheio_Proxima_Visita__c,
                   Recheio_Limite_Credito__c, Recheio_Credito_Utilizado__c, Recheio_Cardex_Vigente__c,
                   Parent.Recheio_Cardex_Vigente__c,
                   (SELECT Id, Name FROM ChildAccounts ORDER BY Name)
            FROM Account WHERE Id = :accountId LIMIT 1
        ];
        Set<Id> contas = new Set<Id>{ a.Id };
        for (Account filho : a.ChildAccounts) {
            contas.add(filho.Id);
        }
        Conta360 r = new Conta360();
        r.ficha = ficha(a);
        vendas(r, contas);
        r.cardex = cardex(a.Recheio_Cardex_Vigente__c != null ? a.Recheio_Cardex_Vigente__c : a.Parent?.Recheio_Cardex_Vigente__c);
        r.acoes = acoes(contas);
        r.oportunidades = oportunidades(contas);
        r.contactos = contactos(contas);
        return r;
    }

    private static Ficha ficha(Account a) {
        Ficha f = new Ficha();
        f.id = a.Id;
        f.nome = a.Name;
        f.grupoId = a.ParentId;
        f.grupo = a.Parent?.Name;
        for (Account filho : a.ChildAccounts) {
            f.restaurantes.add(filho.Name);
        }
        f.segmento = a.Recheio_Segmento__c;
        f.canal = a.Recheio_Canal__c;
        f.loja = a.Recheio_Loja__c;
        f.territorio = a.Recheio_Territorio__c;
        f.abc = a.Recheio_Classificacao_ABC__c;
        f.estado = a.Recheio_Estado_Cliente__c;
        f.nif = a.Recheio_NIF__c;
        f.cartao = a.Recheio_Cartao__c;
        f.cidade = a.BillingCity;
        f.clienteDesde = a.Recheio_Cliente_Desde__c;
        f.condicaoPagamento = a.Recheio_Condicao_Pagamento__c;
        f.concorrente = a.Recheio_Concorrente_Principal__c;
        f.risco = a.Recheio_Risco_Perda__c;
        f.preferencias = a.Recheio_Preferencias__c;
        f.faturacao12m = a.Recheio_Faturacao_12M__c;
        f.objetivo = a.Recheio_Objetivo_Anual__c;
        f.cumprimento = (f.faturacao12m != null && f.objetivo != null && f.objetivo > 0)
            ? (f.faturacao12m / f.objetivo * 100).setScale(1) : null;
        f.variacao = a.Recheio_Variacao_YoY__c;
        f.markup = a.Recheio_Markup_Medio__c;
        f.ultimaCompra = a.Recheio_Ultima_Compra__c;
        f.diasSemComprar = f.ultimaCompra != null ? f.ultimaCompra.daysBetween(Date.today()) : null;
        f.ultimaVisita = a.Recheio_Ultima_Visita__c;
        f.proximaVisita = a.Recheio_Proxima_Visita__c;
        f.limiteCredito = a.Recheio_Limite_Credito__c;
        f.creditoUtilizado = a.Recheio_Credito_Utilizado__c;
        if (f.limiteCredito != null) {
            f.creditoDisponivel = f.limiteCredito - (f.creditoUtilizado != null ? f.creditoUtilizado : 0);
            f.creditoPct = f.limiteCredito > 0 && f.creditoUtilizado != null
                ? (f.creditoUtilizado / f.limiteCredito * 100).setScale(0) : null;
        }
        return f;
    }

    private static void vendas(Conta360 r, Set<Id> contas) {
        Map<Date, Mes> porMes = new Map<Date, Mes>();
        Map<String, Familia> porFamilia = new Map<String, Familia>();
        Decimal total = 0;
        // somas registo a registo: SUM de um campo moeda numa org multimoeda devolve a moeda corporativa
        for (Recheio_Venda_Mensal__c v : [
            SELECT Mes__c, Familia__c, Faturacao__c, Custo__c FROM Recheio_Venda_Mensal__c
            WHERE Conta__c IN :contas ORDER BY Mes__c
        ]) {
            Decimal fat = v.Faturacao__c != null ? v.Faturacao__c : 0;
            Decimal custo = v.Custo__c != null ? v.Custo__c : 0;
            Mes m = porMes.get(v.Mes__c);
            if (m == null) {
                m = new Mes();
                m.mes = v.Mes__c;
                porMes.put(v.Mes__c, m);
            }
            m.faturacao += fat;
            m.custo += custo;
            Familia f = porFamilia.get(v.Familia__c);
            if (f == null) {
                f = new Familia();
                f.nome = v.Familia__c;
                porFamilia.put(v.Familia__c, f);
            }
            f.faturacao += fat;
            f.custo += custo;
            total += fat;
        }
        for (Mes m : porMes.values()) {
            m.faturacao = m.faturacao.setScale(2);
            m.markup = markup(m.faturacao, m.custo);
            r.meses.add(m);
        }
        List<Familia> familias = porFamilia.values();
        for (Familia f : familias) {
            f.peso = total > 0 ? (f.faturacao / total * 100).setScale(1) : 0;
            f.markup = markup(f.faturacao, f.custo);
            f.faturacao = f.faturacao.setScale(2);
        }
        // ordenar por faturação (decrescente)
        while (!familias.isEmpty()) {
            Integer maior = 0;
            for (Integer i = 1; i < familias.size(); i++) {
                if (familias[i].faturacao > familias[maior].faturacao) {
                    maior = i;
                }
            }
            r.familias.add(familias.remove(maior));
        }
        if (!r.familias.isEmpty()) {
            for (String nome : TODAS_FAMILIAS) {
                if (!porFamilia.containsKey(nome)) {
                    r.familiasAusentes.add(nome);
                }
            }
        }
    }

    private static Decimal markup(Decimal faturacao, Decimal custo) {
        return custo != null && custo > 0 ? ((faturacao / custo - 1) * 100).setScale(1) : null;
    }

    private static Cardex cardex(Id contratoId) {
        if (contratoId == null) {
            return null;
        }
        List<Contract> cs = [
            SELECT Id, Name, StartDate, EndDate, Recheio_N_Artigos__c, Recheio_Valor_Anual__c, Recheio_Insignia__c,
                   Recheio_Estado_SAP__c, Recheio_Referencia_SAP__c, Recheio_Renovacao__c, Recheio_Renovacao__r.Name,
                   Recheio_Renovacao__r.StageName
            FROM Contract WHERE Id = :contratoId LIMIT 1
        ];
        if (cs.isEmpty()) {
            return null;
        }
        Contract c = cs[0];
        Cardex x = new Cardex();
        x.id = c.Id;
        x.nome = c.Name;
        x.inicio = c.StartDate;
        x.fim = c.EndDate;
        x.diasParaFim = c.EndDate != null ? Date.today().daysBetween(c.EndDate) : null;
        x.diasTotais = c.StartDate != null && c.EndDate != null ? c.StartDate.daysBetween(c.EndDate) : null;
        x.nArtigos = c.Recheio_N_Artigos__c;
        x.valorAnual = c.Recheio_Valor_Anual__c;
        x.insignia = c.Recheio_Insignia__c;
        x.estadoSap = c.Recheio_Estado_SAP__c;
        x.referenciaSap = c.Recheio_Referencia_SAP__c;
        x.renovacaoId = c.Recheio_Renovacao__c;
        x.renovacaoNome = c.Recheio_Renovacao__r?.Name;
        x.renovacaoEtapa = c.Recheio_Renovacao__r?.StageName;
        return x;
    }

    private static List<Acao> acoes(Set<Id> contas) {
        List<Acao> out = new List<Acao>();
        Date hoje = Date.today();
        for (Event e : [
            SELECT Id, Subject, StartDateTime, ActivityDate, What.Name FROM Event
            WHERE AccountId IN :contas AND StartDateTime >= :Datetime.newInstance(hoje, Time.newInstance(0, 0, 0, 0))
            ORDER BY StartDateTime LIMIT 4
        ]) {
            Acao x = new Acao();
            x.id = e.Id;
            x.tipo = 'Reunião';
            x.assunto = e.Subject;
            x.inicio = e.StartDateTime;
            x.data = e.ActivityDate;
            x.relacionado = e.What?.Name;
            out.add(x);
        }
        for (Task t : [
            SELECT Id, Subject, ActivityDate, Priority, What.Name FROM Task
            WHERE AccountId IN :contas AND IsClosed = false
            ORDER BY ActivityDate ASC NULLS LAST LIMIT 6
        ]) {
            Acao x = new Acao();
            x.id = t.Id;
            x.tipo = 'Tarefa';
            x.assunto = t.Subject;
            x.data = t.ActivityDate;
            x.prioridade = t.Priority;
            x.atrasada = t.ActivityDate != null && t.ActivityDate < hoje;
            x.relacionado = t.What?.Name;
            out.add(x);
        }
        return out;
    }

    private static List<Oportunidade> oportunidades(Set<Id> contas) {
        List<Oportunidade> out = new List<Oportunidade>();
        for (Opportunity o : [
            SELECT Id, Name, StageName, Recheio_Tipo__c, Amount, CloseDate, Recheio_Estado_Aprovacao__c
            FROM Opportunity WHERE AccountId IN :contas AND IsClosed = false ORDER BY CloseDate LIMIT 6
        ]) {
            Oportunidade x = new Oportunidade();
            x.id = o.Id;
            x.nome = o.Name;
            x.etapa = o.StageName;
            x.tipo = o.Recheio_Tipo__c;
            x.valor = o.Amount;
            x.fecho = o.CloseDate;
            x.estadoAprovacao = o.Recheio_Estado_Aprovacao__c;
            out.add(x);
        }
        return out;
    }

    private static List<Contacto> contactos(Set<Id> contas) {
        List<Contacto> out = new List<Contacto>();
        for (Contact c : [
            SELECT Id, Name, Title, Phone, Email FROM Contact WHERE AccountId IN :contas ORDER BY CreatedDate LIMIT 4
        ]) {
            Contacto x = new Contacto();
            x.id = c.Id;
            x.nome = c.Name;
            x.cargo = c.Title;
            x.telefone = c.Phone;
            x.email = c.Email;
            out.add(x);
        }
        return out;
    }
}
