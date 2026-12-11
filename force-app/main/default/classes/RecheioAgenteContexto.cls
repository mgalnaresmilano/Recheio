/**
 * @description Dados reais com que os agentes simulados da demo Recheio raciocinam: o território
 *              do comercial, a conta, a oportunidade de renovação e a proposta.
 */
public with sharing class RecheioAgenteContexto {
    public static final String TIPO_RENOVACAO = 'Renovação de Cardex';
    public static final String FAMILIA_DETERGENTES = 'Detergentes e higiene';
    public static final String RT_OPORTUNIDADE = 'Recheio_Proposta_Comercial';
    public static final String LISTA_LOJA = 'PVP Loja Alfragide · Novembro 2026';
    /** Marca os registos criados pelos agentes, para o reset da demo os encontrar. */
    public static final String MARCADOR = '[Agente Recheio]';
    public static final String PREFIXO_VISITA = 'Visita · ';
    public static final Set<String> ETAPAS_SEM_PROPOSTA = new Set<String>{ 'Identificação', 'Preparação da proposta' };

    private static final String COST_BOOK = 'Standard Cost Book';
    private static final Integer JANELA_CARDEX_DIAS = 60;
    private static final Integer JANELA_VISITA_CARDEX_DIAS = 45;
    /** Família de base para o objetivo de markup de um canal (os limiares são por canal e família). */
    private static final String FAMILIA_REFERENCIA = 'Mercearia';
    private static final Integer MAX_VISITAS = 5;
    private static final Decimal DESCONTO_SUGERIDO = 8;
    /** Artigos que entram de novo na proposta para subir a margem: sem preço negociado, levam só um desconto de boas-vindas. */
    private static final Decimal DESCONTO_ARTIGO_NOVO = 3;
    private static final Integer CONSUMO_PADRAO = 10;
    /** Consumo anual típico de um restaurante, por subfamília, para sugerir quantidades. */
    private static final Map<String, Integer> CONSUMO_POR_RESTAURANTE = new Map<String, Integer>{
        'Loiça manual' => 12, 'Loiça máquina' => 18, 'Chão' => 8, 'Superfícies' => 10,
        'Copos' => 24, 'Alumínio' => 20, 'Madeira' => 12, 'Conservação' => 6
    };
    /** Volume anual por restaurante num Cardex, por subfamília, dos artigos que sobem a margem da proposta. */
    private static final Map<String, Integer> VOLUME_CARDEX_POR_RESTAURANTE = new Map<String, Integer>{
        'Frutos secos' => 60, 'Especiarias' => 20, 'Enchidos' => 120, 'Presuntos' => 100, 'Fiambres' => 120,
        'Frango' => 150, 'Bovino' => 60, 'Salgados' => 120, 'Refeições prontas' => 80, 'Marisco' => 60,
        'Polvo' => 60, 'Peixe fumado' => 40, 'Vinho branco' => 480, 'Vinho tinto' => 600, 'Vinho rosé' => 240,
        'Refrigerantes' => 120, 'Águas' => 300, 'Queijos profissionais' => 100, 'Copos' => 100, 'Alumínio' => 80
    };
    /** Margem objetivo de uma proposta (sobre o preço de venda), por canal: o agente guia o comercial até ela. */
    private static final Map<String, Decimal> MARGEM_OBJETIVO = new Map<String, Decimal>{
        'Cash & Carry' => 22, 'Masterchef (entrega)' => 24
    };
    private static final Decimal MARGEM_OBJETIVO_PADRAO = 22;
    private static final Integer MAX_REFORCOS = 200;
    /** Palavras que não distinguem um artigo de outro ao comparar o tipo ("Leite condensado"). */
    private static final Set<String> PALAVRAS_VAZIAS = new Set<String>{ 'de', 'do', 'da', 'dos', 'das', 'em', 'com', 'e', 'para' };

    /** @description Tudo o que um agente pode precisar; só o bloco do seu modo vem preenchido. */
    public class Contexto {
        @AuraEnabled public String modo;
        @AuraEnabled public String utilizador;
        @AuraEnabled public Date hoje = Date.today();
        @AuraEnabled public Territorio territorio;
        @AuraEnabled public Cliente cliente;
        @AuraEnabled public Renovacao renovacao;
        @AuraEnabled public Proposta proposta;
    }

    // --- Território -------------------------------------------------------------------------

    /** @description Carteira do comercial. */
    public class Territorio {
        @AuraEnabled public Integer clientes = 0;
        @AuraEnabled public Integer emRisco = 0;
        @AuraEnabled public Decimal faturacao = 0;
        @AuraEnabled public List<Compromisso> agenda = new List<Compromisso>();
        @AuraEnabled public List<Visita> visitas = new List<Visita>();
        @AuraEnabled public List<CardexFim> cardex = new List<CardexFim>();
        @AuraEnabled public List<Fuga> fugas = new List<Fuga>();
        @AuraEnabled public Decimal margemEmRisco = 0;
    }

    /** @description Compromisso de hoje na agenda do comercial. */
    public class Compromisso {
        @AuraEnabled public Id id;
        @AuraEnabled public String assunto;
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public Datetime inicio;
    }

    /** @description Cliente a visitar e porquê. */
    public class Visita {
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public String motivo;
        @AuraEnabled public String detalhe;
        @AuraEnabled public String estado;
        @AuraEnabled public String risco;
        @AuraEnabled public Integer diasSemComprar;
        @AuraEnabled public Decimal variacao;
        @AuraEnabled public Decimal faturacao;
        @AuraEnabled public Date proximaVisita;
        @AuraEnabled public Boolean agendada = false;
        @AuraEnabled public Integer pontos = 0;
    }

    /** @description Cardex a expirar. */
    public class CardexFim {
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public Date fim;
        @AuraEnabled public Integer dias;
        @AuraEnabled public Id contratoId;
        @AuraEnabled public Decimal valorAnual;
        @AuraEnabled public Id renovacaoId;
        @AuraEnabled public String renovacao;
        @AuraEnabled public String etapa;
        @AuraEnabled public Boolean semProposta = true;
    }

    /** @description Onde se perde margem. */
    public class Fuga {
        @AuraEnabled public String tipo;
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public Id registoId;
        @AuraEnabled public String titulo;
        @AuraEnabled public String detalhe;
        @AuraEnabled public Decimal impacto = 0;
        @AuraEnabled public Integer linhas;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal objetivo;
    }

    // --- Cliente ----------------------------------------------------------------------------

    /** @description Conta 360 e o que o agente acrescenta. */
    public class Cliente {
        @AuraEnabled public RecheioConta360Controller.Conta360 conta;
        @AuraEnabled public Decimal compras90 = 0;
        @AuraEnabled public List<Artigo> sugestoes = new List<Artigo>();
        @AuraEnabled public List<ItemCardex> topCardex = new List<ItemCardex>();
        @AuraEnabled public Integer linhasVermelho = 0;
        @AuraEnabled public Integer linhasAmarelo = 0;
        @AuraEnabled public Decimal impactoAnual = 0;
        @AuraEnabled public List<RecheioOportunidadeController.LinhaRisco> linhasRisco =
            new List<RecheioOportunidadeController.LinhaRisco>();
        @AuraEnabled public Integer propostasRenovacao = 0;
        @AuraEnabled public Id renovacaoId;
    }

    /** @description Artigo do Cardex com o seu peso anual. */
    public class ItemCardex {
        @AuraEnabled public String artigo;
        @AuraEnabled public String familia;
        @AuraEnabled public Decimal preco;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal valor;
    }

    /** @description Artigo sugerido, com preço e quantidade propostos. */
    public class Artigo {
        @AuraEnabled public Id produtoId;
        @AuraEnabled public String sku;
        @AuraEnabled public String codigo;
        @AuraEnabled public String nome;
        @AuraEnabled public String familia;
        @AuraEnabled public String subfamilia;
        @AuraEnabled public String marca;
        @AuraEnabled public Boolean marcaPropria = false;
        @AuraEnabled public Decimal pvp;
        @AuraEnabled public Decimal custo;
        @AuraEnabled public Decimal preco;
        @AuraEnabled public Decimal desconto;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal markupPvp;
        @AuraEnabled public Decimal margem;
        @AuraEnabled public Integer quantidade;
        @AuraEnabled public Decimal total;
    }

    // --- Oportunidade -----------------------------------------------------------------------

    /** @description Renovação: insight, descontinuados, venda cruzada e o pedido do cliente. */
    public class Renovacao {
        @AuraEnabled public RecheioOportunidadeController.Insight insight;
        @AuraEnabled public Decimal valorCardex = 0;
        @AuraEnabled public Integer abaixoCusto = 0;
        @AuraEnabled public List<Substituicao> descontinuados = new List<Substituicao>();
        @AuraEnabled public List<Artigo> sugestoes = new List<Artigo>();
        @AuraEnabled public Pedido pedido;
        @AuraEnabled public Integer restaurantes = 0;
        @AuraEnabled public String contacto;
        @AuraEnabled public String contactoCargo;
        @AuraEnabled public String reuniao;
        @AuraEnabled public Datetime reuniaoInicio;
        @AuraEnabled public String resumoGuardado;
        @AuraEnabled public Id propostaId;
        @AuraEnabled public String proposta;
        @AuraEnabled public Integer propostas = 0;
    }

    /** @description Artigo descontinuado e o seu substituto. */
    public class Substituicao {
        @AuraEnabled public Id linhaId;
        @AuraEnabled public String artigo;
        @AuraEnabled public String sku;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal preco;
        @AuraEnabled public String substitutoSku;
        @AuraEnabled public String substituto;
        @AuraEnabled public String substitutoEstado;
        @AuraEnabled public Decimal substitutoPvp;
        @AuraEnabled public Decimal substitutoCusto;
        @AuraEnabled public Decimal markupNovo;
    }

    /** @description Linha fora do limiar e o artigo do mesmo tipo, com mais margem, que a pode substituir. */
    public class Equivalente {
        @AuraEnabled public Id linhaId;
        @AuraEnabled public String artigo;
        @AuraEnabled public String sku;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal preco;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public String semaforo;
        @AuraEnabled public Artigo equivalente;
        /** Margem a mais por ano, em euros. */
        @AuraEnabled public Decimal ganho;
        /** Diferença no total da proposta por ano (negativa se o cliente paga menos). */
        @AuraEnabled public Decimal variacao;
    }

    /** @description Pedido de revisão de preços recebido do cliente por email. */
    public class Pedido {
        @AuraEnabled public Id emailId;
        @AuraEnabled public String assunto;
        @AuraEnabled public String de;
        @AuraEnabled public Datetime data;
        @AuraEnabled public List<String> artigos = new List<String>();
        @AuraEnabled public List<Linha> linhas = new List<Linha>();
    }

    // --- Proposta ---------------------------------------------------------------------------

    /** @description Proposta com as linhas e o que o agente pode fazer com elas. */
    public class Proposta {
        @AuraEnabled public Id id;
        @AuraEnabled public String nome;
        @AuraEnabled public Decimal versao;
        @AuraEnabled public String estado;
        @AuraEnabled public String aprovacao;
        @AuraEnabled public Boolean requerAprovacao = false;
        @AuraEnabled public Boolean editavel = true;
        @AuraEnabled public Id oportunidadeId;
        @AuraEnabled public String oportunidade;
        @AuraEnabled public Id contaId;
        @AuraEnabled public String conta;
        @AuraEnabled public String canal;
        @AuraEnabled public String cardex;
        @AuraEnabled public Decimal total = 0;
        @AuraEnabled public Decimal custo = 0;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal margem;
        @AuraEnabled public Decimal margemObjetivo;
        @AuraEnabled public Integer nVerde = 0;
        @AuraEnabled public Integer nAmarelo = 0;
        @AuraEnabled public Integer nVermelho = 0;
        @AuraEnabled public Integer nDescontoAcima = 0;
        @AuraEnabled public Integer restaurantes = 1;
        @AuraEnabled public List<Linha> linhas = new List<Linha>();
        @AuraEnabled public List<Substituicao> descontinuados = new List<Substituicao>();
        @AuraEnabled public List<Artigo> detergentes = new List<Artigo>();
        @AuraEnabled public List<Equivalente> equivalentes = new List<Equivalente>();
        /** Artigos que não estão na proposta e têm margem acima dela. */
        @AuraEnabled public List<Artigo> reforcos = new List<Artigo>();
        @AuraEnabled public Pedido pedido;
        @AuraEnabled public Integer versoes = 1;
        /** Contrato Cardex já criado a partir desta proposta. */
        @AuraEnabled public Id contratoId;
        @AuraEnabled public String contratoNome;
        @AuraEnabled public String contratoNumero;
        /** Porque ainda não se pode criar o contrato (nulo quando se pode). */
        @AuraEnabled public String bloqueioContrato;
        @AuraEnabled public Integer clausulas = 0;
    }

    /** @description Linha da proposta com os limiares e os preços de referência. */
    public class Linha {
        @AuraEnabled public Id id;
        @AuraEnabled public Id produtoId;
        @AuraEnabled public String sku;
        @AuraEnabled public String codigo;
        @AuraEnabled public String artigo;
        @AuraEnabled public String familia;
        @AuraEnabled public String subfamilia;
        @AuraEnabled public Decimal quantidade;
        @AuraEnabled public Decimal pvp;
        @AuraEnabled public Decimal precoCardex;
        @AuraEnabled public Decimal liquido;
        @AuraEnabled public Decimal custo;
        @AuraEnabled public Decimal markup;
        @AuraEnabled public Decimal desconto;
        @AuraEnabled public Decimal limiarVerde;
        @AuraEnabled public Decimal limiarVermelho;
        @AuraEnabled public Decimal descontoMaximo;
        @AuraEnabled public String semaforo;
        @AuraEnabled public String motivo;
        @AuraEnabled public Boolean descontoAcima = false;
        @AuraEnabled public Decimal precoMinimo;
        @AuraEnabled public Decimal precoObjetivo;
        @AuraEnabled public Decimal total;
    }

    // =========================================================================================

    /**
     * @description Contexto do agente para um modo e um registo.
     * @param modo territorio, cliente, oportunidade ou proposta
     * @param recordId registo da página (nulo na Home)
     * @return contexto
     */
    public static Contexto obter(String modo, Id recordId) {
        Contexto c = new Contexto();
        c.modo = modo;
        c.utilizador = UserInfo.getFirstName();
        switch on modo {
            when 'territorio' {
                c.territorio = lerTerritorio();
            }
            when 'cliente' {
                c.cliente = lerCliente(recordId);
            }
            when 'oportunidade' {
                c.renovacao = lerRenovacao(recordId);
            }
            when 'proposta' {
                c.proposta = lerProposta(recordId);
            }
        }
        return c;
    }

    // --- Território -------------------------------------------------------------------------

    @TestVisible
    private static Territorio lerTerritorio() {
        Territorio t = new Territorio();
        Date hoje = Date.today();
        List<Recheio_Limiar_Margem__c> limiares = limiares();

        Map<Id, Opportunity> renovacaoPorConta = new Map<Id, Opportunity>();
        List<Opportunity> abertas = [
            SELECT Id, Name, AccountId, Account.Name, Account.Recheio_Canal__c, StageName, Amount, Recheio_Tipo__c,
                   Recheio_Canal__c, Recheio_Markup_Previsto__c, Recheio_Linhas_Abaixo_Limiar__c,
                   Recheio_Cardex_Anterior__c, (SELECT Id FROM Quotes)
            FROM Opportunity
            WHERE IsClosed = false AND RecordType.DeveloperName = :RT_OPORTUNIDADE
            ORDER BY Amount DESC NULLS LAST
        ];
        for (Opportunity o : abertas) {
            if (o.Recheio_Tipo__c == TIPO_RENOVACAO && !renovacaoPorConta.containsKey(o.AccountId)) {
                renovacaoPorConta.put(o.AccountId, o);
            }
        }

        Map<Id, Decimal> valorContrato = new Map<Id, Decimal>();
        List<Account> contas = [
            SELECT Id, Name, ParentId, Recheio_Canal__c, Recheio_Estado_Cliente__c, Recheio_Risco_Perda__c,
                   Recheio_Faturacao_12M__c, Recheio_Variacao_YoY__c, Recheio_Ultima_Compra__c,
                   Recheio_Proxima_Visita__c, Recheio_Fim_Cardex__c, Recheio_Cardex_Vigente__c,
                   Recheio_Cardex_Vigente__r.Recheio_Valor_Anual__c, Recheio_Markup_Medio__c,
                   Recheio_Concorrente_Principal__c
            FROM Account
            WHERE RecordType.DeveloperName = 'Recheio_Cliente' AND ParentId = null
        ];
        Set<Id> comTarefa = contasComVisitaDoAgente(hoje);
        for (Event e : [
            SELECT Id, Subject, WhatId, What.Name, AccountId, Account.Name, StartDateTime FROM Event
            WHERE StartDateTime = TODAY AND OwnerId = :UserInfo.getUserId()
            ORDER BY StartDateTime ASC LIMIT 10
        ]) {
            Compromisso c = new Compromisso();
            c.id = e.Id;
            c.assunto = e.Subject;
            c.contaId = e.AccountId != null ? e.AccountId : e.WhatId;
            c.conta = e.AccountId != null ? e.Account.Name : e.What?.Name;
            c.inicio = e.StartDateTime;
            t.agenda.add(c);
            if (c.contaId != null) {
                comTarefa.add(c.contaId);
            }
        }

        List<Visita> candidatas = new List<Visita>();
        Set<Id> contasComFuga = new Set<Id>();
        for (Account a : contas) {
            t.clientes++;
            t.faturacao += a.Recheio_Faturacao_12M__c != null ? a.Recheio_Faturacao_12M__c : 0;
            if (a.Recheio_Estado_Cliente__c == 'Em risco') {
                t.emRisco++;
            }
            Opportunity ren = renovacaoPorConta.get(a.Id);
            Boolean semProposta = ren == null || (ren.Quotes.isEmpty() && ETAPAS_SEM_PROPOSTA.contains(ren.StageName));
            Integer diasCardex = a.Recheio_Fim_Cardex__c != null ? hoje.daysBetween(a.Recheio_Fim_Cardex__c) : null;

            if (diasCardex != null && diasCardex >= 0 && diasCardex <= JANELA_CARDEX_DIAS) {
                CardexFim cf = new CardexFim();
                cf.contaId = a.Id;
                cf.conta = a.Name;
                cf.fim = a.Recheio_Fim_Cardex__c;
                cf.dias = diasCardex;
                cf.contratoId = a.Recheio_Cardex_Vigente__c;
                cf.valorAnual = a.Recheio_Cardex_Vigente__r?.Recheio_Valor_Anual__c != null
                    ? a.Recheio_Cardex_Vigente__r.Recheio_Valor_Anual__c : a.Recheio_Faturacao_12M__c;
                cf.renovacaoId = ren?.Id;
                cf.renovacao = ren?.Name;
                cf.etapa = ren?.StageName;
                cf.semProposta = semProposta;
                t.cardex.add(cf);
                valorContrato.put(a.Id, cf.valorAnual);
            }

            Visita v = montarVisita(a, hoje, diasCardex, semProposta);
            v.agendada = comTarefa.contains(a.Id)
                || (v.proximaVisita != null && v.proximaVisita >= hoje && v.proximaVisita <= hoje.addDays(2));
            if (v.pontos > 0) {
                candidatas.add(v);
            }
        }
        t.cardex = ordenarCardex(t.cardex);
        List<Visita> ordenadas = ordenarVisitas(candidatas);
        for (Integer i = 0; i < ordenadas.size() && i < MAX_VISITAS; i++) {
            t.visitas.add(ordenadas[i]);
        }

        // fugas de margem: renovações por preparar, propostas abaixo do limiar e clientes abaixo do objetivo
        for (Opportunity o : abertas) {
            if (o.Recheio_Tipo__c == TIPO_RENOVACAO && o.Recheio_Cardex_Anterior__c != null && o.Quotes.isEmpty()) {
                RecheioOportunidadeController.Insight ins = RecheioOportunidadeController.obter(o.Id);
                if (ins.linhasVermelho > 0) {
                    Integer abaixo = 0;
                    for (RecheioOportunidadeController.LinhaRisco l : ins.linhasRisco) {
                        if (l.precoCardex < l.custoAtual) {
                            abaixo++;
                        }
                    }
                    Fuga f = new Fuga();
                    f.tipo = 'Cardex';
                    f.contaId = o.AccountId;
                    f.conta = o.Account.Name;
                    f.registoId = o.Id;
                    f.titulo = o.Name;
                    f.linhas = ins.linhasVermelho;
                    f.impacto = ins.impactoAnual;
                    f.detalhe = ins.linhasVermelho + (ins.linhasVermelho == 1 ? ' artigo' : ' artigos') + ' do Cardex em vermelho com o custo de hoje'
                        + (abaixo > 0 ? ' (' + abaixo + ' abaixo do custo)' : '');
                    t.fugas.add(f);
                    contasComFuga.add(o.AccountId);
                }
            } else if (o.Recheio_Linhas_Abaixo_Limiar__c != null && o.Recheio_Linhas_Abaixo_Limiar__c > 0
                    && o.Recheio_Markup_Previsto__c != null && o.Amount != null) {
                String canal = String.isNotBlank(o.Recheio_Canal__c) ? o.Recheio_Canal__c : o.Account.Recheio_Canal__c;
                Decimal objetivo = RecheioMargemService.resolver(limiares, canal, FAMILIA_REFERENCIA, null).verde;
                Decimal impacto = lacunaMargem(o.Amount, o.Recheio_Markup_Previsto__c, objetivo);
                if (impacto > 0) {
                    Fuga f = new Fuga();
                    f.tipo = 'Proposta';
                    f.contaId = o.AccountId;
                    f.conta = o.Account.Name;
                    f.registoId = o.Id;
                    f.titulo = o.Name;
                    f.linhas = o.Recheio_Linhas_Abaixo_Limiar__c.intValue();
                    f.markup = o.Recheio_Markup_Previsto__c;
                    f.objetivo = objetivo;
                    f.impacto = impacto;
                    f.detalhe = f.linhas + (f.linhas == 1 ? ' linha' : ' linhas') + ' abaixo do limiar · markup previsto ' + pct(f.markup)
                        + ' (objetivo ' + pct(objetivo) + ')';
                    t.fugas.add(f);
                    contasComFuga.add(o.AccountId);
                }
            }
        }
        for (Account a : contas) {
            if (contasComFuga.contains(a.Id) || a.Recheio_Markup_Medio__c == null || a.Recheio_Faturacao_12M__c == null) {
                continue;
            }
            Decimal objetivo = RecheioMargemService.resolver(limiares, a.Recheio_Canal__c, FAMILIA_REFERENCIA, null).verde;
            Decimal impacto = lacunaMargem(a.Recheio_Faturacao_12M__c, a.Recheio_Markup_Medio__c, objetivo);
            if (impacto > 0) {
                Fuga f = new Fuga();
                f.tipo = 'Cliente';
                f.contaId = a.Id;
                f.conta = a.Name;
                f.registoId = a.Id;
                f.titulo = a.Name;
                f.markup = a.Recheio_Markup_Medio__c;
                f.objetivo = objetivo;
                f.impacto = impacto;
                f.detalhe = 'Markup médio de ' + pct(f.markup) + ' nos últimos 12 meses (objetivo ' + pct(objetivo) + ')';
                t.fugas.add(f);
            }
        }
        t.fugas = ordenarFugas(t.fugas);
        for (Fuga f : t.fugas) {
            t.margemEmRisco += f.impacto;
        }
        return t;
    }

    private static Visita montarVisita(Account a, Date hoje, Integer diasCardex, Boolean semProposta) {
        Visita v = new Visita();
        v.contaId = a.Id;
        v.conta = a.Name;
        v.estado = a.Recheio_Estado_Cliente__c;
        v.risco = a.Recheio_Risco_Perda__c;
        v.variacao = a.Recheio_Variacao_YoY__c;
        v.faturacao = a.Recheio_Faturacao_12M__c;
        v.proximaVisita = a.Recheio_Proxima_Visita__c;
        v.diasSemComprar = a.Recheio_Ultima_Compra__c != null ? a.Recheio_Ultima_Compra__c.daysBetween(hoje) : null;
        List<String> motivos = new List<String>();
        List<String> detalhes = new List<String>();
        if (diasCardex != null && diasCardex >= 0 && diasCardex <= JANELA_VISITA_CARDEX_DIAS && semProposta) {
            v.pontos += 50;
            motivos.add('Cardex vence em ' + diasCardex + ' dias e ainda não tem proposta');
        }
        if (v.estado == 'Em risco') {
            v.pontos += 30;
        }
        if (v.risco == 'Alto') {
            v.pontos += 20;
        } else if (v.risco == 'Médio') {
            v.pontos += 5;
        }
        if (v.diasSemComprar != null && v.diasSemComprar > 14) {
            v.pontos += 20;
            motivos.add('Sem compras há ' + v.diasSemComprar + ' dias');
        } else if (v.diasSemComprar != null && v.diasSemComprar > 7) {
            v.pontos += 10;
        }
        if (v.variacao != null && v.variacao <= -20) {
            v.pontos += 20;
            motivos.add('Faturação ' + pct(v.variacao) + ' face ao ano anterior');
        } else if (v.variacao != null && v.variacao <= -10) {
            v.pontos += 10;
            detalhes.add('faturação ' + pct(v.variacao));
        }
        if (v.estado == 'Prospecto' && v.proximaVisita == hoje) {
            v.pontos += 25;
            motivos.add('Prospecto com primeira visita marcada para hoje');
        } else if (v.proximaVisita == hoje) {
            v.pontos += 10;
            detalhes.add('visita marcada para hoje');
        }
        if (v.faturacao != null) {
            v.pontos += Math.min(10, (v.faturacao / 100000).intValue());
        }
        if (motivos.isEmpty() && v.estado != 'Em risco') {
            v.pontos = 0;
        }
        if (motivos.isEmpty()) {
            motivos.add('Cliente em risco de perda');
        }
        if (String.isNotBlank(a.Recheio_Concorrente_Principal__c) && (v.estado == 'Em risco' || v.risco == 'Alto')) {
            detalhes.add('concorrente ' + a.Recheio_Concorrente_Principal__c);
        }
        v.motivo = motivos[0];
        motivos.remove(0);
        motivos.addAll(detalhes);
        v.detalhe = String.join(motivos, ' · ');
        return v;
    }

    private static Set<Id> contasComVisitaDoAgente(Date hoje) {
        Set<Id> out = new Set<Id>();
        for (Task t : [
            SELECT WhatId FROM Task
            WHERE IsClosed = false AND ActivityDate >= :hoje AND Subject LIKE :(PREFIXO_VISITA + '%')
        ]) {
            out.add(t.WhatId);
        }
        return out;
    }

    /**
     * @description Margem que falta, em euros, para o markup chegar ao objetivo com a mesma
     *              faturação: p·(o/(1+o) − m/(1+m)).
     */
    @TestVisible
    private static Decimal lacunaMargem(Decimal faturacao, Decimal markup, Decimal objetivo) {
        if (faturacao == null || markup == null || objetivo == null || markup >= objetivo) {
            return 0;
        }
        Decimal o = objetivo / 100;
        Decimal m = markup / 100;
        return (faturacao * (o / (1 + o) - m / (1 + m))).setScale(0);
    }

    // --- Cliente ----------------------------------------------------------------------------

    @TestVisible
    private static Cliente lerCliente(Id accountId) {
        Cliente c = new Cliente();
        c.conta = RecheioConta360Controller.obter(accountId);
        List<RecheioConta360Controller.Mes> meses = c.conta.meses;
        for (Integer i = Math.max(0, meses.size() - 3); i < meses.size(); i++) {
            c.compras90 += meses[i].faturacao;
        }
        Integer restaurantes = Math.max(1, c.conta.ficha.restaurantes.size());
        Set<String> familias = new Set<String>(c.conta.familiasAusentes);

        RecheioConta360Controller.Cardex cx = c.conta.cardex;
        if (cx != null && cx.id != null) {
            Map<Id, Decimal> volumes = volumesCardex(cx.id);
            Map<Id, Decimal> precos = new Map<Id, Decimal>();
            for (ContractItemPrice cip : [SELECT ItemId, Price FROM ContractItemPrice WHERE ContractId = :cx.id]) {
                precos.put(cip.ItemId, cip.Price);
            }
            List<ItemCardex> itens = new List<ItemCardex>();
            for (Product2 p : [SELECT Id, Name, Recheio_Familia__c FROM Product2 WHERE Id IN :precos.keySet()]) {
                ItemCardex it = new ItemCardex();
                it.artigo = p.Name;
                it.familia = p.Recheio_Familia__c;
                it.preco = precos.get(p.Id);
                it.quantidade = volumes.get(p.Id);
                it.valor = it.quantidade != null ? (it.preco * it.quantidade).setScale(2) : 0;
                itens.add(it);
            }
            itens = ordenarItens(itens);
            for (Integer i = 0; i < itens.size() && i < 5; i++) {
                c.topCardex.add(itens[i]);
            }
            if (familias.isEmpty()) {
                familias.add(FAMILIA_DETERGENTES);
                for (ItemCardex it : itens) {
                    familias.remove(it.familia);
                }
            }
            Id renovacaoId = cx.renovacaoId;
            if (renovacaoId == null) {
                for (Opportunity o : [SELECT Id FROM Opportunity WHERE Recheio_Cardex_Anterior__c = :cx.id
                                      AND IsClosed = false ORDER BY CreatedDate DESC LIMIT 1]) {
                    renovacaoId = o.Id;
                }
            }
            if (renovacaoId != null) {
                c.renovacaoId = renovacaoId;
                RecheioOportunidadeController.Insight ins = RecheioOportunidadeController.obter(renovacaoId);
                c.linhasVermelho = ins.linhasVermelho;
                c.linhasAmarelo = ins.linhasAmarelo;
                c.impactoAnual = ins.impactoAnual;
                for (Integer i = 0; i < ins.linhasRisco.size() && i < 3; i++) {
                    c.linhasRisco.add(ins.linhasRisco[i]);
                }
                c.propostasRenovacao = ins.versoes.size();
            }
        }
        c.sugestoes = sugestoes(familias, new Set<Id>(), restaurantes, c.conta.ficha.canal);
        return c;
    }

    // --- Oportunidade -----------------------------------------------------------------------

    @TestVisible
    private static Renovacao lerRenovacao(Id opportunityId) {
        Renovacao r = new Renovacao();
        r.insight = RecheioOportunidadeController.obter(opportunityId);
        Opportunity o = [
            SELECT Id, AccountId, Recheio_Cardex_Anterior__c, Recheio_Resumo_Agente__c, Recheio_Canal__c,
                   Account.Recheio_Canal__c
            FROM Opportunity WHERE Id = :opportunityId LIMIT 1
        ];
        r.resumoGuardado = o.Recheio_Resumo_Agente__c;
        r.restaurantes = Math.max(1, [SELECT COUNT() FROM Account WHERE ParentId = :o.AccountId]);
        for (RecheioOportunidadeController.LinhaRisco l : r.insight.linhasRisco) {
            if (l.precoCardex < l.custoAtual) {
                r.abaixoCusto++;
            }
        }
        List<Quote> quotes = [
            SELECT Id, Name FROM Quote WHERE OpportunityId = :opportunityId
            ORDER BY Recheio_Versao__c DESC NULLS LAST, CreatedDate DESC
        ];
        r.propostas = quotes.size();
        if (!quotes.isEmpty()) {
            r.propostaId = quotes[0].Id;
            r.proposta = quotes[0].Name;
        }

        Set<String> familiasCardex = new Set<String>();
        if (o.Recheio_Cardex_Anterior__c != null) {
            Map<Id, Decimal> volumes = volumesCardex(o.Recheio_Cardex_Anterior__c);
            Map<Id, Decimal> precos = new Map<Id, Decimal>();
            for (ContractItemPrice cip : [
                SELECT ItemId, Price FROM ContractItemPrice WHERE ContractId = :o.Recheio_Cardex_Anterior__c
            ]) {
                precos.put(cip.ItemId, cip.Price);
                Decimal q = volumes.get(cip.ItemId);
                r.valorCardex += q != null ? cip.Price * q : 0;
            }
            List<Product2> produtos = [
                SELECT Id, Name, StockKeepingUnit, Recheio_Familia__c, Recheio_Estado_Artigo__c,
                       Recheio_Substituto__c, Recheio_Substituto__r.Name, Recheio_Substituto__r.StockKeepingUnit,
                       Recheio_Substituto__r.Recheio_Estado_Artigo__c
                FROM Product2 WHERE Id IN :precos.keySet()
            ];
            Map<Id, Decimal> pvps = precosLista(listaPrecos(opportunityId), substitutos(produtos));
            Map<Id, Decimal> custos = custosAtuais(substitutos(produtos));
            for (Product2 p : produtos) {
                familiasCardex.add(p.Recheio_Familia__c);
                if (p.Recheio_Estado_Artigo__c == 'Descontinuado' && p.Recheio_Substituto__c != null) {
                    Substituicao s = montarSubstituicao(p, volumes.get(p.Id), precos.get(p.Id), pvps, custos);
                    r.descontinuados.add(s);
                }
            }
        }
        r.valorCardex = r.valorCardex.setScale(2);
        Set<String> ausentes = new Set<String>{ FAMILIA_DETERGENTES };
        ausentes.removeAll(familiasCardex);
        String canal = String.isNotBlank(o.Recheio_Canal__c) ? o.Recheio_Canal__c : o.Account.Recheio_Canal__c;
        r.sugestoes = sugestoes(ausentes, new Set<Id>(), r.restaurantes, canal);
        r.pedido = lerPedido(opportunityId, null);

        List<Contact> contactos = [
            SELECT Name, Title FROM Contact WHERE AccountId = :o.AccountId ORDER BY CreatedDate ASC LIMIT 1
        ];
        if (!contactos.isEmpty()) {
            r.contacto = contactos[0].Name;
            r.contactoCargo = contactos[0].Title;
        }
        List<Event> reunioes = [
            SELECT Subject, StartDateTime FROM Event
            WHERE (WhatId = :opportunityId OR WhatId = :o.AccountId) AND StartDateTime >= :Datetime.now().addHours(-12)
            ORDER BY StartDateTime ASC LIMIT 1
        ];
        if (!reunioes.isEmpty()) {
            r.reuniao = reunioes[0].Subject;
            r.reuniaoInicio = reunioes[0].StartDateTime;
        }
        return r;
    }

    // --- Proposta ---------------------------------------------------------------------------

    @TestVisible
    private static Proposta lerProposta(Id quoteId) {
        Quote q = [
            SELECT Id, Name, Status, RLM_Approval_Status__c, Recheio_Requer_Aprovacao__c, Recheio_Versao__c,
                   OpportunityId, Opportunity.Name, AccountId, Account.Name, Account.Recheio_Canal__c, Recheio_Canal__c,
                   Pricebook2Id, PricingContract.Name, ContractId, Contract.Name, Opportunity.Recheio_Cardex_Anterior__r.Name
            FROM Quote WHERE Id = :quoteId LIMIT 1
        ];
        Proposta p = new Proposta();
        p.id = q.Id;
        p.nome = q.Name;
        p.versao = q.Recheio_Versao__c;
        p.estado = q.Status;
        p.aprovacao = q.RLM_Approval_Status__c;
        p.requerAprovacao = q.Recheio_Requer_Aprovacao__c == true;
        p.editavel = editavel(q.Status, q.RLM_Approval_Status__c);
        p.oportunidadeId = q.OpportunityId;
        p.oportunidade = q.Opportunity?.Name;
        p.contaId = q.AccountId;
        p.conta = q.Account?.Name;
        p.canal = String.isNotBlank(q.Recheio_Canal__c) ? q.Recheio_Canal__c : q.Account?.Recheio_Canal__c;
        p.cardex = q.PricingContract?.Name != null ? q.PricingContract.Name
            : (q.Opportunity?.Recheio_Cardex_Anterior__r?.Name != null ? q.Opportunity.Recheio_Cardex_Anterior__r.Name
                : q.Contract?.Name);
        p.restaurantes = q.AccountId != null ? Math.max(1, [SELECT COUNT() FROM Account WHERE ParentId = :q.AccountId]) : 1;
        Decimal ultimaVersao;
        if (q.OpportunityId != null) {
            AggregateResult versoes = [
                SELECT COUNT(Id) n, MAX(Recheio_Versao__c) ultima FROM Quote WHERE OpportunityId = :q.OpportunityId
            ][0];
            p.versoes = (Integer) versoes.get('n');
            ultimaVersao = (Decimal) versoes.get('ultima');
        }
        Contract contrato = RecheioContratoService.contratoDaProposta(q);
        if (contrato != null) {
            p.contratoId = contrato.Id;
            p.contratoNome = contrato.Name;
            p.contratoNumero = contrato.ContractNumber;
        }
        p.clausulas = RecheioClausulasContrato.ativas();

        List<QuoteLineItem> qlis = [
            SELECT Id, Product2Id, Product2.Name, Product2.StockKeepingUnit, Product2.Recheio_Familia__c,
                   Product2.Recheio_Subfamilia__c,
                   Product2.Recheio_Estado_Artigo__c, Product2.Recheio_Substituto__c, Product2.Recheio_Substituto__r.Name,
                   Product2.Recheio_Substituto__r.StockKeepingUnit, Product2.Recheio_Substituto__r.Recheio_Estado_Artigo__c,
                   Quantity, ListPrice, NetUnitPrice, UnitCost, TotalPrice, Recheio_PVP__c, Recheio_Preco_Cardex__c,
                   Recheio_Markup__c, Recheio_Semaforo__c, Recheio_Desconto_PVP__c, Recheio_Desconto_Acima__c,
                   Recheio_Limiar_Verde__c, Recheio_Limiar_Vermelho__c, Recheio_Desconto_Maximo__c,
                   Recheio_Motivo_Alerta__c
            FROM QuoteLineItem WHERE QuoteId = :quoteId ORDER BY LineNumber
        ];
        p.bloqueioContrato = RecheioContratoService.bloqueio(q, contrato, qlis.size(), ultimaVersao);
        List<Product2> produtosDescontinuados = new List<Product2>();
        Set<Id> produtosNaProposta = new Set<Id>();
        Map<Id, QuoteLineItem> linhaPorProduto = new Map<Id, QuoteLineItem>();
        for (QuoteLineItem l : qlis) {
            Linha li = montarLinha(l);
            p.linhas.add(li);
            produtosNaProposta.add(l.Product2Id);
            p.total += li.total != null ? li.total : 0;
            p.custo += li.custo != null && li.quantidade != null ? li.custo * li.quantidade : 0;
            if (li.semaforo == RecheioMargemService.VERMELHO) {
                p.nVermelho++;
            } else if (li.semaforo == RecheioMargemService.AMARELO) {
                p.nAmarelo++;
            } else {
                p.nVerde++;
            }
            if (li.descontoAcima) {
                p.nDescontoAcima++;
            }
            if (l.Product2.Recheio_Estado_Artigo__c == 'Descontinuado' && l.Product2.Recheio_Substituto__c != null) {
                produtosDescontinuados.add(l.Product2);
                linhaPorProduto.put(l.Product2Id, l);
            }
        }
        p.total = p.total.setScale(2);
        p.custo = p.custo.setScale(2);
        p.markup = p.custo > 0 ? ((p.total / p.custo - 1) * 100).setScale(1) : null;
        p.margem = margem(p.total, p.custo);
        p.margemObjetivo = MARGEM_OBJETIVO.containsKey(p.canal) ? MARGEM_OBJETIVO.get(p.canal) : MARGEM_OBJETIVO_PADRAO;

        Set<Id> excluir = new Set<Id>(produtosNaProposta);
        if (!produtosDescontinuados.isEmpty()) {
            Set<Id> subs = substitutos(produtosDescontinuados);
            excluir.addAll(subs);
            Map<Id, Decimal> pvps = precosLista(q.Pricebook2Id, subs);
            Map<Id, Decimal> custos = custosAtuais(subs);
            for (Product2 prod : produtosDescontinuados) {
                QuoteLineItem l = linhaPorProduto.get(prod.Id);
                Substituicao s = montarSubstituicao(prod, l.Quantity, liquido(l), pvps, custos);
                s.linhaId = l.Id;
                p.descontinuados.add(s);
            }
        }
        p.detergentes = sugestoes(new Set<String>{ FAMILIA_DETERGENTES }, produtosNaProposta, p.restaurantes, p.canal);
        if (q.OpportunityId != null) {
            p.pedido = lerPedido(q.OpportunityId, p.linhas);
        }
        Id lista = q.Pricebook2Id != null ? q.Pricebook2Id : listaLoja();
        List<Recheio_Limiar_Margem__c> limiares = limiares();
        p.equivalentes = equivalentes(p, lista, excluir, limiares);
        for (Equivalente e : p.equivalentes) {
            excluir.add(e.equivalente.produtoId);
        }
        p.reforcos = reforcos(p, lista, excluir, limiares);
        return p;
    }

    /** @description Margem sobre o preço de venda, em %: (total − custo) ÷ total. */
    @TestVisible
    private static Decimal margem(Decimal total, Decimal custo) {
        return total != null && total > 0 && custo != null && custo > 0 ? ((total - custo) / total * 100).setScale(1) : null;
    }

    /**
     * @description Para cada linha fora do limiar, o artigo do mesmo tipo e subfamília com mais
     *              margem, ao preço sugerido, que o cliente paga ao mesmo preço ou menos. As linhas
     *              que o cliente está a negociar ficam de fora.
     */
    private static List<Equivalente> equivalentes(Proposta p, Id pricebookId, Set<Id> excluir,
            List<Recheio_Limiar_Margem__c> limiares) {
        List<Equivalente> out = new List<Equivalente>();
        Set<Id> emNegociacao = new Set<Id>();
        for (Linha l : p.pedido != null ? p.pedido.linhas : new List<Linha>()) {
            emNegociacao.add(l.id);
        }
        List<Linha> fora = new List<Linha>();
        Set<String> subfamilias = new Set<String>();
        for (Linha l : p.linhas) {
            if ((l.semaforo == RecheioMargemService.VERMELHO || l.semaforo == RecheioMargemService.AMARELO)
                    && l.subfamilia != null && l.liquido != null && l.custo != null && l.quantidade != null
                    && !emNegociacao.contains(l.id)) {
                fora.add(l);
                subfamilias.add(l.subfamilia);
            }
        }
        if (fora.isEmpty()) {
            return out;
        }
        List<Product2> candidatos = [
            SELECT Id, Name, StockKeepingUnit, Recheio_Familia__c, Recheio_Subfamilia__c, Recheio_Marca__c,
                   Recheio_Marca_Propria__c
            FROM Product2
            WHERE Recheio_Subfamilia__c IN :subfamilias AND IsActive = true AND Id NOT IN :excluir
              AND Recheio_Disponivel_Lisboa__c = true AND Recheio_Bloqueio_Negocial__c = false
              AND Recheio_Estado_Artigo__c != 'Descontinuado'
        ];
        Set<Id> ids = new Map<Id, Product2>(candidatos).keySet();
        Map<Id, Decimal> pvps = precosLista(pricebookId, ids);
        Map<Id, Decimal> custos = custosAtuais(ids);
        for (Linha l : fora) {
            Equivalente melhor;
            for (Product2 prod : candidatos) {
                if (prod.Recheio_Familia__c != l.familia || prod.Recheio_Subfamilia__c != l.subfamilia
                        || tipoArtigo(prod.Name) != tipoArtigo(l.artigo)) {
                    continue;
                }
                RecheioMargemService.Limiar lim = RecheioMargemService.resolver(
                    limiares, p.canal, prod.Recheio_Familia__c, prod.Recheio_Subfamilia__c);
                Artigo a = precificar(prod, pvps.get(prod.Id), custos.get(prod.Id), lim, DESCONTO_SUGERIDO);
                if (a == null || a.preco > l.liquido || a.markup < lim.verde) {
                    continue;
                }
                Decimal ganho = ((a.preco - a.custo) - (l.liquido - l.custo)) * l.quantidade;
                if (ganho > 0 && (melhor == null || ganho > melhor.ganho)) {
                    a.quantidade = l.quantidade.intValue();
                    a.total = (a.preco * a.quantidade).setScale(2);
                    melhor = new Equivalente();
                    melhor.linhaId = l.id;
                    melhor.artigo = l.artigo;
                    melhor.sku = l.sku;
                    melhor.quantidade = l.quantidade;
                    melhor.preco = l.liquido;
                    melhor.markup = l.markup;
                    melhor.semaforo = l.semaforo;
                    melhor.equivalente = a;
                    melhor.ganho = ganho.setScale(2);
                    melhor.variacao = ((a.preco - l.liquido) * l.quantidade).setScale(2);
                }
            }
            if (melhor != null) {
                out.add(melhor);
            }
        }
        return out;
    }

    /**
     * @description Artigos que ainda não estão na proposta e que, ao preço sugerido, têm margem
     *              acima da proposta e markup no objetivo da família, com o volume anual do grupo.
     */
    private static List<Artigo> reforcos(Proposta p, Id pricebookId, Set<Id> excluir,
            List<Recheio_Limiar_Margem__c> limiares) {
        List<Artigo> out = new List<Artigo>();
        if (p.margem == null) {
            return out;
        }
        List<Product2> produtos = [
            SELECT Id, Name, StockKeepingUnit, Recheio_Familia__c, Recheio_Subfamilia__c, Recheio_Marca__c,
                   Recheio_Marca_Propria__c
            FROM Product2
            WHERE Recheio_Familia__c != null AND IsActive = true AND Id NOT IN :excluir
              AND Recheio_Disponivel_Lisboa__c = true AND Recheio_Bloqueio_Negocial__c = false
              AND Recheio_Estado_Artigo__c != 'Descontinuado'
            ORDER BY Recheio_Familia__c, Recheio_Marca_Propria__c DESC, Name
            LIMIT :MAX_REFORCOS
        ];
        Set<Id> ids = new Map<Id, Product2>(produtos).keySet();
        Map<Id, Decimal> pvps = precosLista(pricebookId, ids);
        Map<Id, Decimal> custos = custosAtuais(ids);
        for (Product2 prod : produtos) {
            RecheioMargemService.Limiar lim = RecheioMargemService.resolver(
                limiares, p.canal, prod.Recheio_Familia__c, prod.Recheio_Subfamilia__c);
            Artigo a = precificar(prod, pvps.get(prod.Id), custos.get(prod.Id), lim, DESCONTO_ARTIGO_NOVO);
            if (a == null || a.margem <= p.margem || a.markup < lim.verde) {
                continue;
            }
            Integer volume = VOLUME_CARDEX_POR_RESTAURANTE.containsKey(prod.Recheio_Subfamilia__c)
                ? VOLUME_CARDEX_POR_RESTAURANTE.get(prod.Recheio_Subfamilia__c) : consumo(prod.Recheio_Subfamilia__c);
            a.quantidade = volume * Math.max(1, p.restaurantes);
            a.total = (a.preco * a.quantidade).setScale(2);
            out.add(a);
        }
        return out;
    }

    /** @description Tipo de artigo: as duas primeiras palavras do nome que o distinguem ("leite condensado"). */
    @TestVisible
    private static String tipoArtigo(String nome) {
        if (String.isBlank(nome)) {
            return null;
        }
        List<String> palavras = new List<String>();
        for (String p : nome.toLowerCase().split('\\s+')) {
            if (palavras.size() < 2 && !PALAVRAS_VAZIAS.contains(p)) {
                palavras.add(p);
            }
        }
        return String.join(palavras, ' ');
    }

    /**
     * @description Uma proposta só se altera no próprio registo enquanto está em rascunho e fora
     *              de aprovação; depois de submetida, cada ajuste é uma nova versão.
     */
    public static Boolean editavel(String estado, String aprovacao) {
        return (estado == null || estado == 'Draft' || estado == 'Needs Review')
            && aprovacao != 'Pending' && aprovacao != 'Approved';
    }

    private static Linha montarLinha(QuoteLineItem l) {
        Linha li = new Linha();
        li.id = l.Id;
        li.produtoId = l.Product2Id;
        li.sku = l.Product2?.StockKeepingUnit;
        li.codigo = li.sku != null ? li.sku.removeStart('RCH-') : null;
        li.artigo = l.Product2?.Name;
        li.familia = l.Product2?.Recheio_Familia__c;
        li.subfamilia = l.Product2?.Recheio_Subfamilia__c;
        li.quantidade = l.Quantity;
        li.pvp = l.Recheio_PVP__c != null ? l.Recheio_PVP__c : l.ListPrice;
        li.precoCardex = l.Recheio_Preco_Cardex__c;
        li.liquido = liquido(l);
        li.markup = l.Recheio_Markup__c;
        li.custo = l.UnitCost != null && l.UnitCost > 0 ? l.UnitCost
            : (li.liquido != null && li.markup != null && li.markup > -100 ? (li.liquido / (1 + li.markup / 100)).setScale(4) : null);
        li.desconto = l.Recheio_Desconto_PVP__c;
        li.limiarVerde = l.Recheio_Limiar_Verde__c;
        li.limiarVermelho = l.Recheio_Limiar_Vermelho__c;
        li.descontoMaximo = l.Recheio_Desconto_Maximo__c;
        li.semaforo = l.Recheio_Semaforo__c;
        li.motivo = l.Recheio_Motivo_Alerta__c;
        li.descontoAcima = l.Recheio_Desconto_Acima__c == true;
        li.total = l.TotalPrice;
        if (li.custo != null && li.limiarVermelho != null) {
            li.precoMinimo = (li.custo * (1 + li.limiarVermelho / 100)).setScale(2, System.RoundingMode.CEILING);
        }
        if (li.custo != null && li.limiarVerde != null) {
            li.precoObjetivo = (li.custo * (1 + li.limiarVerde / 100)).setScale(2, System.RoundingMode.CEILING);
        }
        return li;
    }

    private static Decimal liquido(QuoteLineItem l) {
        if (l.NetUnitPrice != null) {
            return l.NetUnitPrice;
        }
        return l.TotalPrice != null && l.Quantity != null && l.Quantity != 0 ? (l.TotalPrice / l.Quantity).setScale(2) : null;
    }

    // --- Pedido do cliente --------------------------------------------------------------------

    /**
     * @description Último email recebido na oportunidade que lista artigos ("- artigo") e os
     *              artigos dessa lista que estão nas linhas da proposta.
     */
    @TestVisible
    private static Pedido lerPedido(Id opportunityId, List<Linha> linhas) {
        for (EmailMessage e : [
            SELECT Id, Subject, FromName, FromAddress, MessageDate, TextBody FROM EmailMessage
            WHERE RelatedToId = :opportunityId AND Incoming = true
            ORDER BY MessageDate DESC LIMIT 5
        ]) {
            List<String> artigos = artigosDoTexto(e.TextBody);
            if (artigos.isEmpty()) {
                continue;
            }
            Pedido p = new Pedido();
            p.emailId = e.Id;
            p.assunto = e.Subject;
            p.de = String.isNotBlank(e.FromName) ? e.FromName : e.FromAddress;
            p.data = e.MessageDate;
            p.artigos = artigos;
            if (linhas != null) {
                for (String nome : artigos) {
                    for (Linha l : linhas) {
                        if (l.artigo != null && l.artigo.equalsIgnoreCase(nome)) {
                            p.linhas.add(l);
                            break;
                        }
                    }
                }
            }
            return p;
        }
        return null;
    }

    @TestVisible
    private static List<String> artigosDoTexto(String texto) {
        List<String> out = new List<String>();
        if (String.isBlank(texto)) {
            return out;
        }
        for (String linha : texto.split('\n')) {
            String t = linha.trim();
            if (t.startsWith('- ') && t.length() > 3) {
                out.add(t.substring(2).trim());
            }
        }
        return out;
    }

    // --- Sugestões e substitutos ------------------------------------------------------------

    @TestVisible
    private static List<Artigo> sugestoes(Set<String> familias, Set<Id> excluir, Integer restaurantes, String canal) {
        List<Artigo> out = new List<Artigo>();
        if (familias.isEmpty()) {
            return out;
        }
        List<Product2> produtos = [
            SELECT Id, Name, StockKeepingUnit, Recheio_Familia__c, Recheio_Subfamilia__c, Recheio_Marca__c,
                   Recheio_Marca_Propria__c
            FROM Product2
            WHERE Recheio_Familia__c IN :familias AND IsActive = true AND Id NOT IN :excluir
              AND Recheio_Disponivel_Lisboa__c = true AND Recheio_Bloqueio_Negocial__c = false
              AND Recheio_Estado_Artigo__c != 'Descontinuado'
            ORDER BY Recheio_Familia__c, Recheio_Marca_Propria__c DESC, Name
        ];
        Set<Id> ids = new Map<Id, Product2>(produtos).keySet();
        Map<Id, Decimal> pvps = precosLista(listaLoja(), ids);
        Map<Id, Decimal> custos = custosAtuais(ids);
        List<Recheio_Limiar_Margem__c> limiares = limiares();
        for (Product2 prod : produtos) {
            RecheioMargemService.Limiar lim = RecheioMargemService.resolver(
                limiares, canal, prod.Recheio_Familia__c, prod.Recheio_Subfamilia__c);
            Artigo a = precificar(prod, pvps.get(prod.Id), custos.get(prod.Id), lim, DESCONTO_SUGERIDO);
            if (a == null) {
                continue;
            }
            a.quantidade = consumo(prod.Recheio_Subfamilia__c) * Math.max(1, restaurantes);
            a.total = (a.preco * a.quantidade).setScale(2);
            out.add(a);
        }
        return out;
    }

    /**
     * @description Artigo ao preço que o agente sugere: um desconto ligeiro sobre o PVP, folgado
     *              face ao máximo da família e nunca abaixo do markup objetivo (salvo se o PVP já
     *              está abaixo dele).
     */
    private static Artigo precificar(Product2 prod, Decimal pvp, Decimal custo, RecheioMargemService.Limiar lim,
            Decimal descontoAlvo) {
        if (pvp == null || pvp <= 0 || custo == null || custo <= 0) {
            return null;
        }
        Decimal desconto = Math.min(descontoAlvo, Math.max(0, lim.descontoMaximo - 2));
        Decimal preco = (pvp * (1 - desconto / 100)).setScale(2);
        Decimal piso = (custo * (1 + lim.verde / 100)).setScale(2, System.RoundingMode.CEILING);
        if (preco < piso) {
            preco = Math.min(pvp, piso);
        }
        Artigo a = new Artigo();
        a.produtoId = prod.Id;
        a.sku = prod.StockKeepingUnit;
        a.codigo = a.sku != null ? a.sku.removeStart('RCH-') : null;
        a.nome = prod.Name;
        a.familia = prod.Recheio_Familia__c;
        a.subfamilia = prod.Recheio_Subfamilia__c;
        a.marca = prod.Recheio_Marca__c;
        a.marcaPropria = prod.Recheio_Marca_Propria__c == true;
        a.pvp = pvp;
        a.custo = custo;
        a.preco = preco;
        a.desconto = ((pvp - preco) / pvp * 100).setScale(1);
        a.markup = ((preco / custo - 1) * 100).setScale(1);
        a.markupPvp = ((pvp / custo - 1) * 100).setScale(1);
        a.margem = margem(preco, custo);
        return a;
    }

    private static Integer consumo(String subfamilia) {
        return CONSUMO_POR_RESTAURANTE.containsKey(subfamilia) ? CONSUMO_POR_RESTAURANTE.get(subfamilia) : CONSUMO_PADRAO;
    }

    private static Substituicao montarSubstituicao(Product2 p, Decimal quantidade, Decimal preco,
            Map<Id, Decimal> pvps, Map<Id, Decimal> custos) {
        Substituicao s = new Substituicao();
        s.artigo = p.Name;
        s.sku = p.StockKeepingUnit;
        s.quantidade = quantidade;
        s.preco = preco;
        s.substitutoSku = p.Recheio_Substituto__r?.StockKeepingUnit;
        s.substituto = p.Recheio_Substituto__r?.Name;
        s.substitutoEstado = p.Recheio_Substituto__r?.Recheio_Estado_Artigo__c;
        s.substitutoPvp = pvps.get(p.Recheio_Substituto__c);
        s.substitutoCusto = custos.get(p.Recheio_Substituto__c);
        if (s.substitutoCusto != null && s.substitutoCusto > 0 && preco != null) {
            s.markupNovo = ((preco / s.substitutoCusto - 1) * 100).setScale(1);
        }
        return s;
    }

    private static Set<Id> substitutos(List<Product2> produtos) {
        Set<Id> out = new Set<Id>();
        for (Product2 p : produtos) {
            if (p.Recheio_Substituto__c != null) {
                out.add(p.Recheio_Substituto__c);
            }
        }
        return out;
    }

    // --- Utilitários ------------------------------------------------------------------------

    /** @description Volume anual de cada artigo: as quantidades da proposta adjudicada do Cardex. */
    public static Map<Id, Decimal> volumesCardex(Id contratoId) {
        Map<Id, Decimal> out = new Map<Id, Decimal>();
        for (QuoteLineItem l : [
            SELECT Product2Id, Quantity FROM QuoteLineItem
            WHERE Quote.ContractId = :contratoId AND Quote.Status = 'Accepted'
        ]) {
            out.put(l.Product2Id, l.Quantity);
        }
        return out;
    }

    /** @description Custo atual (Standard Cost Book, EUR) por artigo. */
    public static Map<Id, Decimal> custosAtuais(Set<Id> produtos) {
        Map<Id, Decimal> out = new Map<Id, Decimal>();
        if (produtos.isEmpty()) {
            return out;
        }
        Datetime agora = Datetime.now();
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

    private static Map<Id, Decimal> precosLista(Id pricebookId, Set<Id> produtos) {
        Map<Id, Decimal> out = new Map<Id, Decimal>();
        if (pricebookId == null || produtos.isEmpty()) {
            return out;
        }
        for (PricebookEntry e : [
            SELECT Product2Id, UnitPrice FROM PricebookEntry
            WHERE Pricebook2Id = :pricebookId AND Product2Id IN :produtos AND CurrencyIsoCode = 'EUR' AND IsActive = true
        ]) {
            out.put(e.Product2Id, e.UnitPrice);
        }
        return out;
    }

    private static Id listaPrecos(Id opportunityId) {
        Opportunity o = [SELECT Pricebook2Id FROM Opportunity WHERE Id = :opportunityId LIMIT 1];
        return o.Pricebook2Id != null ? o.Pricebook2Id : listaLoja();
    }

    /** @description Lista de preços da loja de Alfragide, ou a Standard se não existir. */
    public static Id listaLoja() {
        List<Pricebook2> listas = [SELECT Id FROM Pricebook2 WHERE Name = :LISTA_LOJA AND IsActive = true LIMIT 1];
        if (!listas.isEmpty()) {
            return listas[0].Id;
        }
        if (Test.isRunningTest()) {
            return Test.getStandardPricebookId();
        }
        List<Pricebook2> std = [SELECT Id FROM Pricebook2 WHERE IsStandard = true LIMIT 1];
        return std.isEmpty() ? null : std[0].Id;
    }

    private static List<Recheio_Limiar_Margem__c> limiares() {
        return [
            SELECT Canal__c, Familia__c, Subfamilia__c, Verde__c, Vermelho__c, Desconto_Maximo__c
            FROM Recheio_Limiar_Margem__c WHERE Ativo__c = true
        ];
    }

    private static String pct(Decimal v) {
        return v == null ? '' : v.setScale(1, System.RoundingMode.HALF_UP).toPlainString().replace('.', ',') + ' %';
    }

    private static List<Visita> ordenarVisitas(List<Visita> itens) {
        List<Visita> resto = itens.clone();
        List<Visita> out = new List<Visita>();
        while (!resto.isEmpty()) {
            Integer melhor = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                if (resto[i].pontos > resto[melhor].pontos) {
                    melhor = i;
                }
            }
            out.add(resto.remove(melhor));
        }
        return out;
    }

    private static List<CardexFim> ordenarCardex(List<CardexFim> itens) {
        List<CardexFim> resto = itens.clone();
        List<CardexFim> out = new List<CardexFim>();
        while (!resto.isEmpty()) {
            Integer menor = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                if (resto[i].dias < resto[menor].dias) {
                    menor = i;
                }
            }
            out.add(resto.remove(menor));
        }
        return out;
    }

    private static List<Fuga> ordenarFugas(List<Fuga> itens) {
        List<Fuga> resto = itens.clone();
        List<Fuga> out = new List<Fuga>();
        while (!resto.isEmpty()) {
            Integer maior = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                if (resto[i].impacto > resto[maior].impacto) {
                    maior = i;
                }
            }
            out.add(resto.remove(maior));
        }
        return out;
    }

    private static List<ItemCardex> ordenarItens(List<ItemCardex> itens) {
        List<ItemCardex> resto = itens.clone();
        List<ItemCardex> out = new List<ItemCardex>();
        while (!resto.isEmpty()) {
            Integer maior = 0;
            for (Integer i = 1; i < resto.size(); i++) {
                if (resto[i].valor > resto[maior].valor) {
                    maior = i;
                }
            }
            out.add(resto.remove(maior));
        }
        return out;
    }
}
