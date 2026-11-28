import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import RECHEIO_LOGO from '@salesforce/resourceUrl/RecheioLogo';
import registosReais from '@salesforce/apex/RecheioPainelController.registos';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import {
    MESES,
    MESES_LONGOS,
    DIAS_MES,
    DIA_ATUAL,
    LIMITE_DESCONTO,
    SERIES,
    CARTEIRA,
    COMPRADORES_PERIODO,
    RISCO_MES_ANTERIOR,
    CRESCIMENTO_ANUAL,
    ZONAS,
    LOJA,
    AGENDA,
    CLIENTES,
    PROPOSTAS,
    CARDEX,
    ACOES,
    FEED_INICIAL,
    EVENTOS_AO_VIVO,
    CATEGORIAS,
    PROMOCOES_A_TERMINAR,
    CUSTOS_ATUALIZADOS,
    TOTAL_DESCONTINUADOS,
    TOTAL_ABAIXO_CUSTO,
    LINHAS_DESTAQUE,
    CATALOGO,
    DESCONTINUADOS,
    ABAIXO_CUSTO
} from './mockData';

const CANAIS = [
    { valor: 'todos', label: 'Todos' },
    { valor: 'cc', label: 'Cash & Carry' },
    { valor: 'mc', label: 'Masterchef' }
];
const PERIODOS = [
    { valor: 'mes', label: 'Mês' },
    { valor: 'trimestre', label: 'Trimestre' },
    { valor: 'ano', label: 'Ano' }
];
const CANAL_POR_ROTULO = { Todos: 'todos', 'Cash & Carry': 'cc', Masterchef: 'mc' };
const ROTULO_CANAL = { cc: 'C&C', mc: 'Masterchef' };
const TODOS_MESES = MESES.map((_, i) => i);
const JANELAS = { mes: [11], trimestre: [9, 10, 11], ano: TODOS_MESES };
const JANELAS_ANTERIORES = { mes: [10], trimestre: [6, 7, 8], ano: null };
const ESTADOS_ATIVOS = ['Rascunho', 'Em aprovação', 'Aprovada', 'Enviada', 'Em negociação'];
const ESTADOS_FECHADOS = ['Adjudicada', 'Perdida'];
const FASES_FUNIL = [
    { id: 'Rascunho', label: 'Rascunho' },
    { id: 'Em aprovação', label: 'Em aprovação' },
    { id: 'Aprovada', label: 'Aprovada' },
    { id: 'Enviada', label: 'Enviada ao cliente' },
    { id: 'Em negociação', label: 'Em negociação' },
    { id: 'Adjudicada', label: 'Adjudicadas', fluxo: true },
    { id: 'Perdida', label: 'Perdidas', fluxo: true }
];
const FILTROS_ESTADO = [
    { id: 'ativas', label: 'Ativas' },
    { id: 'Em aprovação', label: 'Em aprovação' },
    { id: 'semana', label: 'Fecho esta semana' },
    { id: 'Em negociação', label: 'Em negociação' },
    { id: 'fechadas', label: 'Fechadas' },
    { id: 'todas', label: 'Todas' }
];
const COLUNAS = [
    { id: 'numero', label: 'Proposta', ordenavel: true },
    { id: 'cliente', label: 'Cliente', ordenavel: true },
    { id: 'canal', label: 'Canal' },
    { id: 'valor', label: 'Valor anual', ordenavel: true, num: true },
    { id: 'margem', label: 'Margem', ordenavel: true, num: true },
    { id: 'desconto', label: 'Desc.', ordenavel: true, num: true },
    { id: 'estado', label: 'Estado' },
    { id: 'ordem', label: 'Atualizada', ordenavel: true },
    { id: 'acoes', label: 'Ações', oculto: true }
];
const ABAS_CLIENTES = [
    { id: 'risco', label: 'Em risco' },
    { id: 'top', label: 'Top faturação' },
    { id: 'todos', label: 'Todos' }
];
const PRECOS_RAPIDOS = [
    { id: 'pv', label: 'PVP' },
    { id: '5', label: '−5%' },
    { id: '10', label: '−10%' },
    { id: '15', label: '−15%' },
    { id: 'custo', label: 'Custo' }
];
const ARTIGOS_SUGERIDOS = ['461168', '874060', '868537', '542068', '842630', '908791'];
const ICONE_RECHEIO =
    'm11.23,13.24c-.5.04-1,.06-1.52.06C4.35,13.31,0,10.93,0,8S4.35,2.69,9.71,2.69c.52,0,1.03.02,1.52.06-4.64.4-8.19,2.6-8.19,5.24s3.55,4.85,8.19,5.24Zm-3.42-5.24c0-2.65,3.55-4.85,8.19-5.24-.5-.04-1-.06-1.52-.06-5.36,0-9.71,2.38-9.71,5.31s4.35,5.31,9.71,5.31c.52,0,1.03-.02,1.52-.06-4.64-.4-8.19-2.6-8.19-5.24Z';
const MAPA_TERRA =
    'M60 0 L480 0 L480 150 C455 158 430 170 405 176 C380 182 352 186 330 192 C300 200 270 208 240 212 C205 217 170 220 140 224 C115 227 90 230 72 226 C60 222 52 210 50 196 C47 178 40 160 30 140 C22 124 26 108 36 92 C44 76 50 52 52 30 C54 18 56 8 60 0 Z';
const GRAFICO = { w: 680, h: 240, esq: 46, dir: 14, topo: 16, base: 30 };
const MAPA = { w: 480, h: 260 };
const DONUT_C = 2 * Math.PI * 52;
const GAUGE_C = 2 * Math.PI * 34;
const DURACAO_CONTAGEM = 750;
const INTERVALO_ATIVIDADE = 22000;
const PALETA_AVATAR = 6;

const NF0 = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });
const NF1 = new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NF2 = new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });

const pct = (v) => `${NF1.format(v)}%`;
const eur = (v) => EUR.format(v);
const kEur = (k) => {
    if (Math.abs(k) >= 1000) return `${NF2.format(k / 1000)} M€`;
    if (Math.abs(k) < 100) return `${NF1.format(k)} k€`;
    return `${NF0.format(k)} k€`;
};
const sinal = (v, casas = 1) => {
    const fmt = casas ? NF1 : NF0;
    const absoluto = fmt.format(Math.abs(v));
    if (absoluto === fmt.format(0)) return absoluto;
    return `${v > 0 ? '+' : '−'}${absoluto}`;
};
const soma = (arr, idx) => idx.reduce((t, i) => t + arr[i], 0);
const media = (arr, pesos, idx) => {
    let num = 0;
    let den = 0;
    idx.forEach((i) => {
        num += arr[i] * pesos[i];
        den += pesos[i];
    });
    return den ? num / den : 0;
};
const r1 = (n) => Math.round(n * 10) / 10;
const slug = (texto) =>
    texto
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-');
const capitalizar = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const nomeCurto = (nome) => nome.replace(/,?\s+(Lda|S\.A|SA|Unipessoal)\.?$/i, '');
const iniciais = (nome) =>
    nome
        .replace(/[^A-Za-zÀ-ÿ ]/g, '')
        .split(' ')
        .filter((p) => p.length > 2)
        .slice(0, 2)
        .map((p) => p.charAt(0))
        .join('')
        .toUpperCase();
const hashTexto = (t) => t.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);

function maximoRedondo(v) {
    if (v <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const passos = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const n = v / exp;
    const passo = passos.find((p) => p >= n) || 10;
    return passo * exp;
}

function caminhoSuave(pts) {
    if (!pts.length) return '';
    let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2] || p2;
        const c1x = p1[0] + (p2[0] - p0[0]) / 6;
        const c1y = p1[1] + (p2[1] - p0[1]) / 6;
        const c2x = p2[0] - (p3[0] - p1[0]) / 6;
        const c2y = p2[1] - (p3[1] - p1[1]) / 6;
        d += ` C${r1(c1x)},${r1(c1y)} ${r1(c2x)},${r1(c2y)} ${r1(p2[0])},${r1(p2[1])}`;
    }
    return d;
}

function sparkline(valores) {
    const w = 120;
    const h = 36;
    const pad = 3;
    const min = Math.min(...valores);
    const max = Math.max(...valores);
    const amp = max - min || 1;
    const pts = valores.map((v, i) => [
        pad + (i * (w - pad * 2)) / (valores.length - 1),
        h - pad - ((v - min) / amp) * (h - pad * 2)
    ]);
    const pontos = pts.map((p) => `${r1(p[0])},${r1(p[1])}`).join(' ');
    const area = `M${r1(pts[0][0])},${h} L${pts.map((p) => `${r1(p[0])},${r1(p[1])}`).join(' L')} L${r1(pts[pts.length - 1][0])},${h} Z`;
    return { pontos, area };
}

export default class RecheioPainelComercial extends NavigationMixin(LightningElement) {
    @api nomeComercial = 'Rui';
    @api territorio = 'Lisboa Oeste';
    @api loja = 'Alfragide';
    @api canalInicial = 'Todos';
    @api limiarVerde = 17;
    @api limiarVermelho = 14;
    @api simularAtividade = false;

    logoUrl = RECHEIO_LOGO;
    iconeRecheio = ICONE_RECHEIO;
    mapaTerra = MAPA_TERRA;

    canal = 'todos';
    periodo = 'mes';
    propostas = PROPOSTAS.map((p) => ({ ...p, id: p.numero }));
    cardex = CARDEX.map((c) => ({ ...c, aProcessar: false }));
    acoes = ACOES.map((a) => ({ ...a, feita: false, aProcessar: false, removida: false }));
    agenda = AGENDA.map((a) => ({ ...a }));
    visitasAgendadas = {};
    feed = FEED_INICIAL.map((f) => ({ ...f, novo: false }));
    deltaAdjudicadas = { cc: 0, mc: 0 };
    proximoNumero = 152;
    alertasProcessar = {};
    alertasFeitos = {};

    filtroEstado = 'ativas';
    pesquisa = '';
    ordenarPor = 'ordem';
    ordemAsc = false;
    verTodas = false;

    modoEvolucao = 'faturacao';
    mostrarEnviadas = true;
    mostrarAdjudicadas = true;
    indiceHover = null;
    zonaHover = null;
    zonaFiltro = null;
    abaClientes = 'risco';
    donutHover = null;

    progresso = 1;
    valoresDe = null;
    aAtualizar = false;
    horaAtualizacao = '';

    modal = null;
    artigoPesquisa = '';
    artigoSelecionado = null;
    precoSimulado = null;
    precoCampo = '';

    reduzirMovimento = false;
    _timeouts = [];
    _raf = null;
    _intervaloAtividade = null;
    _indiceEvento = 0;
    _tokenConsulta = 0;
    _tokenFunil = 0;

    reais = null;
    cardexDiasReais = {};

    aConsultar = false;
    aRevelar = false;
    consultaTexto = '';
    canalPendente = null;
    periodoPendente = null;
    mesFunil = null;
    funilAPensar = false;
    _focarModal = false;

    // ---------- registos reais ----------

    @wire(registosReais)
    carregarReais(res) {
        this._reaisWire = res;
        const { data } = res;
        if (data) {
            this.reais = data;
            this.aplicarReais(data);
        }
    }

    /** Substitui os números simulados pelos do Cardex real e liga os cartões aos registos. */
    aplicarReais(data) {
        const porConta = {};
        (data.cardex || []).forEach((x) => {
            porConta[x.conta] = x;
        });
        const dias = {};
        const renovacoes = data.renovacoes || {};
        this.cardex = this.cardex.map((c) => {
            const x = porConta[c.cliente];
            if (!x) return { ...c, registoId: renovacoes[c.cliente] || null };
            dias[c.cliente] = x.dias;
            return {
                ...c,
                dias: x.dias,
                valor: x.valorAnual != null ? x.valorAnual / 1000 : c.valor,
                artigos: x.artigos != null ? x.artigos : c.artigos,
                registoId: x.contratoId,
                renovacaoId: x.renovacaoId,
                estado: x.propostasRenovacao > 0 ? 'Proposta de renovação em preparação' : c.estado
            };
        });
        this.cardexDiasReais = dias;
        this.acoes = this.acoes.map((a) => {
            const cx = a.efeito === 'renovar' ? this.cardex.find((c) => c.id === a.alvo) : null;
            if (!cx || dias[cx.cliente] === undefined) return a;
            const restaurantes = /3 restaurantes/.test(a.descricao) ? '3 restaurantes · ' : '';
            return {
                ...a,
                titulo: `Cardex do ${nomeCurto(cx.cliente)} expira em ${cx.dias} dias`,
                descricao: `${restaurantes}${kEur(cx.valor)}/ano · ${cx.artigos} artigos · ${cx.estado ? cx.estado.toLowerCase() : 'ainda sem proposta de renovação'}`
            };
        });
        this.agenda = this.agenda.map((a) => {
            const cliente = CLIENTES.find((c) => c.id === a.clienteId);
            if (!cliente || dias[cliente.nome] === undefined) return a;
            return { ...a, objetivo: a.objetivo.replace(/expira em \d+ dias/, `expira em ${dias[cliente.nome]} dias`) };
        });
    }

    contaIdDe(nome) {
        return this.reais && this.reais.contas ? this.reais.contas[nome] || null : null;
    }

    handleAbrirRegisto(event) {
        event.preventDefault();
        const recordId = event.currentTarget.dataset.registo;
        if (recordId) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId, actionName: 'view' }
            });
        }
    }

    // ---------- ciclo de vida ----------

    connectedCallback() {
        this.canal = CANAL_POR_ROTULO[this.canalInicial] || 'todos';
        this.reduzirMovimento =
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.horaAtualizacao = this.horaAgora();
        this.animarDesde(this.zeros());
        if (this.simularAtividade) {
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            this._intervaloAtividade = setInterval(() => this.proximoEvento(), INTERVALO_ATIVIDADE);
        }
        // O agente do território dispara um RefreshEvent depois de agendar ou abrir renovações.
        this._refresco = registerRefreshHandler(this, () =>
            this._reaisWire ? refreshApex(this._reaisWire).then(() => true) : Promise.resolve(true)
        );
    }

    disconnectedCallback() {
        unregisterRefreshHandler(this._refresco);
        clearInterval(this._intervaloAtividade);
        if (this._raf) cancelAnimationFrame(this._raf);
        this._timeouts.forEach((t) => clearTimeout(t));
        this._timeouts = [];
    }

    renderedCallback() {
        if (this._focarModal) {
            const botao = this.template.querySelector('.modal-fechar');
            if (botao) {
                botao.focus();
                this._focarModal = false;
            }
        }
    }

    depois(ms, fn) {
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        const t = setTimeout(fn, ms);
        this._timeouts.push(t);
    }

    horaAgora() {
        return new Intl.DateTimeFormat('pt-PT', { hour: '2-digit', minute: '2-digit' }).format(new Date());
    }

    toast(title, message, variant = 'success') {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    // ---------- regras ----------

    get verde() {
        const v = Number(this.limiarVerde);
        return Number.isFinite(v) && v > 0 ? v : 17;
    }

    get vermelho() {
        const v = Number(this.limiarVermelho);
        return Number.isFinite(v) ? Math.min(v, this.verde) : 14;
    }

    semaforo(markup) {
        if (markup >= this.verde) return 'verde';
        if (markup >= this.vermelho) return 'amarelo';
        return 'vermelho';
    }

    canaisAtivos() {
        return this.canal === 'todos' ? ['cc', 'mc'] : [this.canal];
    }

    serie(nome) {
        const cs = this.canaisAtivos();
        return MESES.map((_, i) => cs.reduce((t, c) => t + SERIES[c][nome][i], 0));
    }

    serieMedia(nome) {
        const cs = this.canaisAtivos();
        return MESES.map((_, i) => {
            let num = 0;
            let den = 0;
            cs.forEach((c) => {
                const peso = SERIES[c].faturacao[i];
                num += SERIES[c][nome][i] * peso;
                den += peso;
            });
            return num / den;
        });
    }

    propostaAtual(numero) {
        return this.propostas.find((p) => p.numero === numero && p.estado !== 'Substituída');
    }

    calcLinha(artigo, preco) {
        const markup = (preco / artigo.pc - 1) * 100;
        const desconto = (1 - preco / artigo.pv) * 100;
        return { artigo, preco, markup, desconto, semaforo: this.semaforo(markup), abaixoCusto: preco < artigo.pc };
    }

    // ---------- indicadores ----------

    calcularIndicadores(periodo) {
        const cs = this.canaisAtivos();
        const jan = JANELAS[periodo];
        const ant = JANELAS_ANTERIORES[periodo];
        const fatS = this.serie('faturacao');
        const objS = this.serie('objetivo');
        const fat = soma(fatS, jan);
        const obj = soma(objS, jan);
        const projecao = fat - fatS[11] + (fatS[11] * DIAS_MES[11]) / DIA_ATUAL;
        const diasAtual = jan.reduce((t, i) => t + (i === 11 ? DIA_ATUAL : DIAS_MES[i]), 0);
        let fatAnterior;
        if (ant) {
            const diasAnt = ant.reduce((t, i) => t + DIAS_MES[i], 0);
            fatAnterior = (soma(fatS, ant) * diasAtual) / diasAnt;
        } else {
            fatAnterior = cs.reduce((t, c) => t + soma(SERIES[c].faturacao, jan) / CRESCIMENTO_ANUAL[c], 0);
        }

        const carteira = cs.reduce((t, c) => t + CARTEIRA[c], 0);
        const compradores = cs.reduce((t, c) => t + COMPRADORES_PERIODO[c][periodo], 0);
        const compS = this.serie('compradores');

        const risco = this.clientesDoCanal.filter((c) => c.emRisco).length;
        const riscoAnterior = cs.reduce((t, c) => t + RISCO_MES_ANTERIOR[c], 0);

        const ativas = this.propostas.filter((p) => cs.includes(p.canal) && ESTADOS_ATIVOS.includes(p.estado));
        const valorAtivas = ativas.reduce((t, p) => t + p.valor, 0);
        const novasSemana = ativas.filter((p) => p.ordem >= 94).length;

        const adjS = this.serie('adjudicadas');
        const perS = this.serie('perdidas');
        const delta = cs.reduce((t, c) => t + this.deltaAdjudicadas[c], 0);
        const adj = soma(adjS, jan) + delta;
        const per = soma(perS, jan);
        const taxa = adj + per ? (adj / (adj + per)) * 100 : 0;
        let taxaAnterior = taxa - 4.6;
        if (ant) {
            const a = soma(adjS, ant);
            const p = soma(perS, ant);
            taxaAnterior = (a / (a + p)) * 100;
        }

        const pesos = fatS;
        const margS = this.serieMedia('margem');
        const descS = this.serieMedia('desconto');
        const cicloS = this.serieMedia('ciclo');
        const margem = media(margS, pesos, jan);
        const desconto = media(descS, pesos, jan);
        const margemAnterior = ant ? media(margS, pesos, ant) : margem - 0.8;
        const descontoAnterior = ant ? media(descS, pesos, ant) : desconto + 1.1;

        const cardex30 = this.cardex.filter((c) => cs.includes(c.canal) && c.dias <= 30);
        const cardexSemProposta = cardex30.filter((c) => !c.estado);

        return {
            fat,
            obj,
            projecao,
            fatTend: (fat / fatAnterior - 1) * 100,
            objetivoPct: (fat / obj) * 100,
            projecaoPct: (projecao / obj) * 100,
            carteira,
            compradores,
            compTend: compS[11] - compS[10],
            risco,
            riscoTend: risco - riscoAnterior,
            ativas: ativas.length,
            valorAtivas,
            novasSemana,
            adj,
            per,
            taxa,
            taxaTend: taxa - taxaAnterior,
            taxaSerie: adjS.map((a, i) => (a / (a + perS[i])) * 100),
            margem,
            margemTend: margem - margemAnterior,
            margemSerie: margS,
            desconto,
            descontoTend: desconto - descontoAnterior,
            descontoSerie: descS,
            ciclo: media(cicloS, pesos, jan),
            cicloInicial: cicloS[0],
            cardex30: cardex30.length,
            cardexSemProposta: cardexSemProposta.length,
            cardexCritico: cardexSemProposta.some((c) => c.dias <= 10),
            cardexValor: cardex30.reduce((t, c) => t + c.valor, 0)
        };
    }

    get indicadores() {
        return this.calcularIndicadores(this.periodo);
    }

    alvos(i = this.indicadores) {
        return {
            fat: i.fat,
            compradores: i.compradores,
            risco: i.risco,
            ativas: i.ativas,
            taxa: i.taxa,
            margem: i.margem,
            desconto: i.desconto,
            cardex: i.cardex30,
            objetivo: i.objetivoPct
        };
    }

    zeros() {
        const z = {};
        Object.keys(this.alvos()).forEach((k) => {
            z[k] = 0;
        });
        return z;
    }

    get animados() {
        const alvo = this.alvos();
        if (this.progresso >= 1 || !this.valoresDe) return alvo;
        const e = 1 - Math.pow(1 - this.progresso, 3);
        const out = {};
        Object.keys(alvo).forEach((k) => {
            const de = this.valoresDe[k] || 0;
            out[k] = de + (alvo[k] - de) * e;
        });
        return out;
    }

    animarDesde(de) {
        if (this._raf) cancelAnimationFrame(this._raf);
        if (this.reduzirMovimento) {
            this.progresso = 1;
            return;
        }
        this.valoresDe = de;
        this.progresso = 0;
        const inicio = performance.now();
        const passo = (agora) => {
            this.progresso = Math.min(1, (agora - inicio) / DURACAO_CONTAGEM);
            if (this.progresso < 1) {
                // eslint-disable-next-line @lwc/lwc/no-async-operation
                this._raf = requestAnimationFrame(passo);
            }
        };
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._raf = requestAnimationFrame(passo);
    }

    get textoComparacao() {
        return { mes: 'vs. out.', trimestre: 'vs. trim. ant.', ano: 'vs. ano ant.' }[this.periodo];
    }

    get textoPeriodo() {
        return { mes: 'em novembro', trimestre: 'no trimestre', ano: 'nos últimos 12 meses' }[this.periodo];
    }

    get rotuloObjetivo() {
        return { mes: 'Objetivo de novembro', trimestre: 'Objetivo do trimestre', ano: 'Objetivo anual' }[this.periodo];
    }

    // ---------- cabeçalho ----------

    get saudacao() {
        const h = new Date().getHours();
        if (h < 12) return 'Bom dia';
        if (h < 20) return 'Boa tarde';
        return 'Boa noite';
    }

    get dataHoje() {
        return capitalizar(
            new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
        );
    }

    get subtituloHero() {
        const carteira = CARTEIRA.cc + CARTEIRA.mc;
        return `Comercial HoReCa · Território ${this.territorio} · ${carteira} clientes · Loja ${this.loja}`;
    }

    get opcoesCanal() {
        return CANAIS.map((o) => ({
            ...o,
            classe: `segmento${(this.canalPendente || this.canal) === o.valor ? ' segmento_ativo' : ''}`,
            pressed: String((this.canalPendente || this.canal) === o.valor)
        }));
    }

    get opcoesPeriodo() {
        return PERIODOS.map((o) => ({
            ...o,
            classe: `segmento${(this.periodoPendente || this.periodo) === o.valor ? ' segmento_ativo' : ''}`,
            pressed: String((this.periodoPendente || this.periodo) === o.valor)
        }));
    }

    get classePainel() {
        let c = 'painel';
        if (this.aConsultar) c += ' painel_consultar';
        else if (this.aRevelar) c += ' painel_revelar';
        return c;
    }

    get classeFunil() {
        return `cartao col-4 dados${this.funilAPensar ? ' dados_pensar' : ''}`;
    }

    get textoEstadoDados() {
        return this.aConsultar ? this.consultaTexto : `Atualizado às ${this.horaAtualizacao}`;
    }

    consultar(texto, aplicar) {
        const token = ++this._tokenConsulta;
        const antes = this.animados;
        this.consultaTexto = texto;
        this.aConsultar = true;
        this.aRevelar = false;
        this.indiceHover = null;
        this.depois(this.reduzirMovimento ? 0 : 1300, () => {
            if (token !== this._tokenConsulta) return;
            aplicar();
            this.aConsultar = false;
            this.aRevelar = true;
            this.horaAtualizacao = this.horaAgora();
            this.animarDesde(antes);
            this.depois(900, () => {
                if (token === this._tokenConsulta) this.aRevelar = false;
            });
        });
    }

    get classeAtualizar() {
        return `btn-redondo${this.aAtualizar ? ' btn-redondo_rodar' : ''}`;
    }

    get diaStats() {
        const visitas = this.agenda.filter((a) => a.tipo === 'visita');
        const feitas = visitas.filter((a) => a.estado === 'concluida').length;
        const pendentes = this.acoes.filter((a) => !a.feita);
        const urgentes = pendentes.filter((a) => a.prioridade === 'alta').length;
        const aprovacoes = this.propostas.filter((p) => p.estado === 'Em aprovação').length;
        const fecho = this.propostas.filter((p) => p.fechoSemana && ESTADOS_ATIVOS.includes(p.estado)).length;
        return [
            { id: 'visitas', icone: 'utility:location', valor: visitas.length, label: 'visitas hoje', detalhe: `${feitas} concluídas` },
            { id: 'tarefas', icone: 'utility:task', valor: pendentes.length, label: 'tarefas pendentes', detalhe: `${urgentes} urgentes` },
            { id: 'aprovacoes', icone: 'utility:approval', valor: aprovacoes, label: 'aprovações pendentes', detalhe: 'na Comercial' },
            { id: 'fecho', icone: 'utility:target', valor: fecho, label: 'propostas a fechar', detalhe: 'esta semana' }
        ].map((s) => ({ ...s, aria: `${s.valor} ${s.label}, ${s.detalhe}` }));
    }

    get gauge() {
        const i = this.indicadores;
        const a = this.animados;
        const preenchido = Math.min(Math.max(a.objetivo, 0), 100) / 100;
        return {
            dash: `${r1(GAUGE_C)} ${r1(GAUGE_C)}`,
            offset: r1(GAUGE_C * (1 - preenchido)),
            pct: `${NF0.format(a.objetivo)}%`,
            real: kEur(i.fat),
            meta: kEur(i.obj),
            projecao: `Projeção de fecho: ${kEur(i.projecao)} (${NF0.format(i.projecaoPct)}%)`,
            aria: `${this.rotuloObjetivo}: ${NF0.format(i.objetivoPct)}% cumprido, ${kEur(i.fat)} de ${kEur(i.obj)}`
        };
    }

    // ---------- KPIs ----------

    get kpis() {
        const i = this.indicadores;
        const a = this.animados;
        const cmp = this.textoComparacao;
        const partilha = (i.compradores / i.carteira) * 100;
        let estadoCardex = 'verde';
        if (i.cardexCritico) estadoCardex = 'vermelho';
        else if (i.cardexSemProposta > 0) estadoCardex = 'amarelo';
        let estadoFat = 'vermelho';
        if (i.projecaoPct >= 100) estadoFat = 'verde';
        else if (i.projecaoPct >= 90) estadoFat = 'amarelo';
        let estadoRisco = 'verde';
        if (i.risco >= 5) estadoRisco = 'vermelho';
        else if (i.risco > 0) estadoRisco = 'amarelo';
        let estadoTaxa = 'vermelho';
        if (i.taxa >= 40) estadoTaxa = 'verde';
        else if (i.taxa >= 30) estadoTaxa = 'amarelo';
        let estadoDesconto = 'vermelho';
        if (i.desconto <= 7) estadoDesconto = 'verde';
        else if (i.desconto <= LIMITE_DESCONTO) estadoDesconto = 'amarelo';

        const lista = [
            {
                id: 'faturacao',
                label: 'Faturação da carteira',
                icone: 'utility:moneybag',
                valor: kEur(a.fat),
                sufixo: '',
                tendencia: `${sinal(i.fatTend)}% ${cmp}`,
                bom: i.fatTend >= 0,
                sub: `${NF0.format(i.objetivoPct)}% do objetivo · projeção ${NF0.format(i.projecaoPct)}%`,
                estado: estadoFat,
                serie: this.serie('faturacao')
            },
            {
                id: 'compradores',
                label: 'Clientes compradores',
                icone: 'utility:groups',
                valor: NF0.format(a.compradores),
                sufixo: ` / ${i.carteira}`,
                tendencia: `${sinal(i.compTend, 0)} vs. out.`,
                bom: i.compTend >= 0,
                sub: `${NF0.format(partilha)}% da carteira comprou ${this.textoPeriodo}`,
                estado: partilha >= 80 ? 'verde' : 'amarelo',
                serie: this.serie('compradores')
            },
            {
                id: 'risco',
                label: 'Clientes em risco',
                icone: 'utility:warning',
                valor: NF0.format(a.risco),
                sufixo: '',
                tendencia: `${sinal(i.riscoTend, 0)} vs. out.`,
                bom: i.riscoTend <= 0,
                sub: 'Queda > 20% ou sem compras há 30 dias',
                estado: estadoRisco,
                serie: [5, 4, 6, 5, 4, 5, 4, 4, 6, 5, 5, i.risco]
            },
            {
                id: 'propostas',
                label: 'Propostas ativas',
                icone: 'utility:file',
                valor: NF0.format(a.ativas),
                sufixo: '',
                tendencia: `+${i.novasSemana} esta semana`,
                bom: true,
                sub: `${kEur(i.valorAtivas)} em valor anual`,
                estado: 'marca',
                serie: this.serie('enviadas')
            },
            {
                id: 'taxa',
                label: 'Taxa de adjudicação',
                icone: 'utility:like',
                valor: pct(a.taxa),
                sufixo: '',
                tendencia: `${sinal(i.taxaTend)} pp ${cmp}`,
                bom: i.taxaTend >= 0,
                sub: `${i.adj} ganhas · ${i.per} perdidas ${this.textoPeriodo}`,
                estado: estadoTaxa,
                serie: i.taxaSerie
            },
            {
                id: 'margem',
                label: 'Margem média s/ custo',
                icone: 'utility:trending',
                valor: pct(a.margem),
                sufixo: '',
                tendencia: `${sinal(i.margemTend)} pp ${cmp}`,
                bom: i.margemTend >= 0,
                sub: `Verde ≥ ${this.verde}% · vermelho < ${this.vermelho}%`,
                estado: this.semaforo(i.margem),
                serie: i.margemSerie
            },
            {
                id: 'desconto',
                label: 'Desconto médio s/ PVP',
                icone: 'utility:currency',
                valor: pct(a.desconto),
                sufixo: '',
                tendencia: `${sinal(i.descontoTend)} pp ${cmp}`,
                bom: i.descontoTend <= 0,
                sub: `Acima de ${LIMITE_DESCONTO}% requer aprovação`,
                estado: estadoDesconto,
                serie: i.descontoSerie
            },
            {
                id: 'cardex',
                label: 'Cardex a expirar (30 dias)',
                icone: 'utility:clock',
                valor: NF0.format(a.cardex),
                sufixo: '',
                tendencia: `${i.cardexSemProposta} sem proposta`,
                bom: i.cardexSemProposta === 0,
                sub: `${kEur(i.cardexValor)}/ano em renovação`,
                estado: estadoCardex,
                serie: this.serie('cardex')
            }
        ];
        return lista.map((k, idx) => {
            const sp = sparkline(k.serie);
            return {
                ...k,
                classe: `kpi kpi_${k.estado}`,
                estilo: `animation-delay: ${idx * 55}ms`,
                tendenciaClasse: `kpi-tendencia ${k.bom ? 'tendencia_boa' : 'tendencia_ma'}`,
                sparkPontos: sp.pontos,
                sparkArea: sp.area,
                aria: `${k.label}: ${k.valor}${k.sufixo}. ${k.sub}. ${k.tendencia}.`
            };
        });
    }

    // ---------- agenda ----------

    get agendaItens() {
        const tipos = {
            visita: { label: 'Visita', icone: 'utility:location' },
            chamada: { label: 'Chamada', icone: 'utility:call' },
            reuniao: { label: 'Reunião', icone: 'utility:groups' }
        };
        const estados = { concluida: 'Concluída', proxima: 'Próxima', planeada: 'Planeada' };
        return this.agenda.map((a) => {
            const concluida = a.estado === 'concluida';
            const cliente = CLIENTES.find((c) => c.id === a.clienteId);
            return {
                ...a,
                contaId: cliente ? this.contaIdDe(cliente.nome) : null,
                tipoLabel: tipos[a.tipo].label,
                icone: tipos[a.tipo].icone,
                classe: `agenda-item agenda-item_${a.estado}`,
                estadoLabel: estados[a.estado],
                estadoClasse: `agenda-estado agenda-estado_${a.estado}`,
                podeCheckin: !concluida && a.tipo === 'visita',
                ariaCheckin: `Fazer check-in em ${a.titulo}`
            };
        });
    }

    get resumoAgenda() {
        const feitas = this.agenda.filter((a) => a.estado === 'concluida').length;
        return `${feitas} de ${this.agenda.length} concluídas`;
    }

    get progressoAgendaEstilo() {
        const feitas = this.agenda.filter((a) => a.estado === 'concluida').length;
        return `transform: scaleX(${(feitas / this.agenda.length).toFixed(3)})`;
    }

    handleCheckin(event) {
        const id = event.currentTarget.dataset.id;
        const item = this.agenda.find((a) => a.id === id);
        if (!item) return;
        const hora = this.horaAgora();
        let promover = item.estado === 'proxima';
        this.agenda = this.agenda.map((a) => {
            if (a.id === id) return { ...a, estado: 'concluida' };
            if (promover && a.estado === 'planeada') {
                promover = false;
                return { ...a, estado: 'proxima' };
            }
            return a;
        });
        this.registar('utility:checkin', 'visita', `Check-in em ${item.titulo}`);
        this.toast('Check-in registado', `${item.titulo} · ${hora}`, 'success');
    }

    // ---------- território e clientes ----------

    get clientesDoCanal() {
        const cs = this.canaisAtivos();
        return CLIENTES.filter((c) => cs.includes(c.canal)).map((c) => ({
            ...c,
            cardexDias: this.cardexDiasReais[c.nome] !== undefined ? this.cardexDiasReais[c.nome] : c.cardexDias,
            contaId: this.contaIdDe(c.nome),
            emRisco: !c.prospecto && (c.variacao <= -20 || c.ultimaCompra >= 30)
        }));
    }

    get zonasMapa() {
        const cs = this.canaisAtivos();
        const clientes = this.clientesDoCanal;
        const dados = ZONAS.map((z) => ({
            z,
            fat: cs.reduce((t, c) => t + z[c].fat, 0),
            obj: cs.reduce((t, c) => t + z[c].obj, 0),
            clientes: cs.reduce((t, c) => t + z[c].clientes, 0),
            risco: clientes.filter((c) => c.zona === z.id && c.emRisco).length
        }));
        const max = Math.max(...dados.map((d) => d.fat));
        return dados.map((d) => {
            const proj = ((d.fat * DIAS_MES[11]) / DIA_ATUAL / d.obj) * 100;
            let estado = 'vermelho';
            if (proj >= 100) estado = 'verde';
            else if (proj >= 90) estado = 'amarelo';
            const raio = r1(16 + Math.sqrt(d.fat / max) * 20);
            const ativa = this.zonaFiltro === d.z.id;
            const esbatida = this.zonaFiltro && !ativa;
            return {
                id: d.z.id,
                nome: d.z.nome,
                x: d.z.x,
                y: d.z.y,
                raio,
                raioHalo: r1(raio + 7),
                labelY: r1(d.z.y + raio + 13),
                pctTexto: `${NF0.format(proj)}%`,
                pctY: r1(d.z.y + 4),
                temRisco: d.risco > 0,
                risco: d.risco,
                riscoX: r1(d.z.x + raio * 0.72),
                riscoY: r1(d.z.y - raio * 0.72),
                riscoTextoY: r1(d.z.y - raio * 0.72 + 3.5),
                classe: `zona zona_${estado}${ativa ? ' zona_ativa' : ''}${esbatida ? ' zona_esbatida' : ''}`,
                aria: `${d.z.nome}: ${d.clientes} clientes, ${d.risco} em risco, projeção de ${NF0.format(proj)}% do objetivo. ${ativa ? 'Remover filtro' : 'Filtrar clientes'}`,
                tooltip: {
                    linha1: `${d.clientes} clientes · ${d.risco} em risco`,
                    linha2: `${kEur(d.fat)} de ${kEur(d.obj)} até dia ${DIA_ATUAL}`,
                    linha3: `Projeção de fecho: ${NF0.format(proj)}%`
                }
            };
        });
    }

    get zonaTooltip() {
        if (!this.zonaHover) return null;
        const z = this.zonasMapa.find((x) => x.id === this.zonaHover);
        if (!z) return null;
        const left = (z.x / MAPA.w) * 100;
        const top = ((z.y - z.raio) / MAPA.h) * 100;
        return { ...z, estilo: `left: ${r1(left)}%; top: ${r1(top)}%` };
    }

    get lojaMapa() {
        return {
            transform: `translate(${LOJA.x - 9} ${LOJA.y - 9}) scale(1.125)`,
            cx: LOJA.x,
            cy: LOJA.y,
            labelX: LOJA.x + 15,
            labelY: LOJA.y + 4,
            nome: `Loja ${this.loja}`
        };
    }

    get legendaTerritorio() {
        return `Projeção de fecho de novembro face ao objetivo, por zona · ${this.canal === 'todos' ? 'todos os canais' : ROTULO_CANAL[this.canal]}`;
    }

    handleZonaEnter(event) {
        this.zonaHover = event.currentTarget.dataset.id;
    }

    handleZonaLeave() {
        this.zonaHover = null;
    }

    handleZonaClick(event) {
        this.alternarZona(event.currentTarget.dataset.id);
    }

    handleZonaTecla(event) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            this.alternarZona(event.currentTarget.dataset.id);
        }
    }

    alternarZona(id) {
        this.zonaFiltro = this.zonaFiltro === id ? null : id;
        if (this.zonaFiltro && this.abaClientes === 'risco') {
            const temRisco = this.clientesDoCanal.some((c) => c.zona === id && c.emRisco);
            if (!temRisco) this.abaClientes = 'todos';
        }
    }

    limparZona() {
        this.zonaFiltro = null;
    }

    get zonaFiltroNome() {
        const z = ZONAS.find((x) => x.id === this.zonaFiltro);
        return z ? z.nome : '';
    }

    get abasClientes() {
        const risco = this.clientesDoCanal.filter(
            (c) => c.emRisco && (!this.zonaFiltro || c.zona === this.zonaFiltro)
        ).length;
        return ABAS_CLIENTES.map((a) => ({
            ...a,
            contagem: a.id === 'risco' ? risco : null,
            classe: `aba${this.abaClientes === a.id ? ' aba_ativa' : ''}`,
            selecionada: String(this.abaClientes === a.id)
        }));
    }

    handleAbaClientes(event) {
        this.abaClientes = event.currentTarget.dataset.id;
    }

    get clientesLista() {
        let lista = this.clientesDoCanal;
        if (this.zonaFiltro) lista = lista.filter((c) => c.zona === this.zonaFiltro);
        if (this.abaClientes === 'risco') {
            lista = lista.filter((c) => c.emRisco).sort((a, b) => a.variacao - b.variacao);
        } else if (this.abaClientes === 'top') {
            lista = lista
                .filter((c) => !c.prospecto)
                .sort((a, b) => b.fat90 - a.fat90)
                .slice(0, 10);
        } else {
            lista = [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
        }
        return lista.map((c) => {
            const zona = (ZONAS.find((z) => z.id === c.zona) || {}).nome;
            let ultima = 'Prospecto · ainda sem compras';
            if (!c.prospecto) ultima = c.ultimaCompra === 0 ? 'Comprou hoje' : `Última compra há ${c.ultimaCompra} dias`;
            let cardexClasse = 'mini-badge';
            if (c.cardexDias !== null && c.cardexDias <= 15) cardexClasse += ' mini-badge_vermelho';
            else if (c.cardexDias !== null && c.cardexDias <= 30) cardexClasse += ' mini-badge_amarelo';
            const variacaoClasse = `variacao ${c.variacao === null ? '' : c.variacao >= 0 ? 'variacao_boa' : 'variacao_ma'}`;
            return {
                ...c,
                iniciais: iniciais(c.nome),
                avatarClasse: `avatar avatar_${hashTexto(c.nome) % PALETA_AVATAR}`,
                meta: `${c.segmento} · ${zona} · ${ROTULO_CANAL[c.canal]}`,
                fatTexto: c.prospecto ? '—' : kEur(c.fat90),
                variacaoTexto: c.variacao === null ? 'Novo' : `${sinal(c.variacao, 0)}%`,
                variacaoClasse,
                ultimaTexto: ultima,
                ultimaClasse: `cliente-ultima${c.ultimaCompra >= 30 ? ' cliente-ultima_alerta' : ''}`,
                temCardex: c.cardexDias !== null,
                cardexTexto: `Cardex: ${c.cardexDias} dias`,
                cardexClasse,
                visitaAgendada: !!this.visitasAgendadas[c.id],
                classe: `cliente${c.emRisco ? ' cliente_risco' : ''}`,
                ariaLigar: `Ligar a ${c.contacto} (${c.nome})`,
                ariaAgendar: `Agendar visita a ${c.nome}`,
                ariaProposta: `Criar proposta para ${c.nome}`
            };
        });
    }

    get semClientes() {
        return this.clientesLista.length === 0;
    }

    handleClienteAcao(event) {
        const { acao, id } = event.currentTarget.dataset;
        const c = CLIENTES.find((x) => x.id === id);
        if (!c) return;
        if (acao === 'ligar') {
            this.toast('A ligar…', `${c.contacto} · ${c.nome}`, 'info');
            this.registar('utility:call', 'visita', `Chamada registada com ${c.contacto} (${c.nome})`);
        } else if (acao === 'agendar') {
            this.visitasAgendadas = { ...this.visitasAgendadas, [id]: true };
            this.toast('Visita agendada', `${c.nome} · amanhã às 10:00`, 'success');
            this.registar('utility:event', 'visita', `Visita agendada para amanhã com ${c.nome}`);
        } else if (acao === 'proposta') {
            const antes = this.animados;
            const numero = this.novoNumero();
            this.propostas = [
                {
                    id: numero,
                    numero,
                    cliente: c.nome,
                    clienteId: c.id,
                    canal: c.canal,
                    versao: 1,
                    linhas: 0,
                    valor: 0,
                    margem: 0,
                    desconto: 0,
                    estado: 'Rascunho',
                    atualizada: `Hoje, ${this.horaAgora()}`,
                    ordem: 300 + this.proximoNumero,
                    alerta: c.prospecto ? 'Cliente novo · converter lead e validar NIF' : 'Oportunidade criada · adicione as linhas',
                    alertaTipo: 'info',
                    destacada: true
                },
                ...this.propostas
            ];
            this.toast('Proposta criada', `${numero} · ${c.nome}`, 'success');
            this.registar('utility:add', 'envio', `Criou a ${numero} para ${c.nome}`);
            this.animarDesde(antes);
        }
    }

    // ---------- evolução ----------

    get modosEvolucao() {
        return [
            { id: 'faturacao', label: 'Faturação' },
            { id: 'propostas', label: 'Propostas' }
        ].map((m) => ({
            ...m,
            classe: `segmento segmento_claro${this.modoEvolucao === m.id ? ' segmento_ativo' : ''}`,
            pressed: String(this.modoEvolucao === m.id)
        }));
    }

    get modoFaturacao() {
        return this.modoEvolucao === 'faturacao';
    }

    get grafico() {
        const { w, h, esq, dir, topo, base } = GRAFICO;
        const pw = w - esq - dir;
        const ph = h - topo - base;
        const passo = pw / 12;
        const fundo = topo + ph;
        const x = (i) => esq + passo * (i + 0.5);
        const jan = JANELAS[this.periodo];
        const hover = this.indiceHover;
        const out = {
            banda: { x: r1(esq + passo * jan[0]), w: r1(passo * jan.length), y: topo, h: ph },
            colunas: MESES.map((m, i) => ({ key: `c${i}`, index: i, x: r1(esq + passo * i), w: r1(passo), y: topo, h: ph })),
            eixoX: MESES.map((m, i) => ({
                key: `x${i}`,
                label: m,
                x: r1(x(i)),
                y: h - 9,
                classe: `eixo-texto${jan.includes(i) ? ' eixo-texto_ativo' : ''}${this.mesFunil === i ? ' eixo-texto_mes' : ''}`
            })),
            selecao: this.mesFunil === null ? null : { x: r1(esq + passo * this.mesFunil + 2), w: r1(passo - 4), y: topo - 6, h: ph + 6 },
            fundo
        };

        if (this.modoFaturacao) {
            const fat = this.serie('faturacao');
            const obj = this.serie('objetivo');
            const proj = (fat[11] * DIAS_MES[11]) / DIA_ATUAL;
            const max = maximoRedondo(Math.max(...fat, ...obj, proj) * 1.05);
            const y = (v) => topo + ph - (v / max) * ph;
            out.eixoY = [0, 1, 2, 3, 4].map((k) => {
                const v = (max / 4) * k;
                return { key: `y${k}`, y: r1(y(v)), yTexto: r1(y(v) + 3.5), label: v ? kEur(v) : '0', x1: esq, x2: w - dir };
            });
            out.barras = fat.map((v, i) => {
                let tom = 'barra_abaixo';
                if (v >= obj[i]) tom = 'barra_ok';
                else if (v >= obj[i] * 0.95) tom = 'barra_perto';
                if (i === 11) tom = (v * DIAS_MES[11]) / DIA_ATUAL >= obj[i] ? 'barra_ok' : 'barra_perto';
                return {
                    key: `b${i}`,
                    x: r1(x(i) - passo * 0.31),
                    w: r1(passo * 0.62),
                    y: r1(y(v)),
                    h: r1(fundo - y(v)),
                    classe: `barra ${tom}${hover === i ? ' barra_hover' : ''}${hover !== null && hover !== i ? ' barra_esbatida' : ''}`
                };
            });
            out.projecao = { x: r1(x(11) - passo * 0.31), w: r1(passo * 0.62), y: r1(y(proj)), h: r1(y(fat[11]) - y(proj)) };
            out.linhaObjetivo = obj.map((v, i) => `${i ? 'L' : 'M'}${r1(x(i))},${r1(y(v))}`).join(' ');
            out.pontosObjetivo = obj.map((v, i) => ({ key: `o${i}`, cx: r1(x(i)), cy: r1(y(v)) }));
            if (hover !== null) {
                const cumprimento = hover === 11 ? (proj / obj[11]) * 100 : (fat[hover] / obj[hover]) * 100;
                out.tooltip = {
                    titulo: capitalizar(MESES_LONGOS[hover]),
                    linhas: [
                        { key: 't1', classe: 'tt-linha tt-linha_fat', texto: `Faturação: ${kEur(fat[hover])}${hover === 11 ? ` (até dia ${DIA_ATUAL})` : ''}` },
                        { key: 't2', classe: 'tt-linha tt-linha_obj', texto: `Objetivo: ${kEur(obj[hover])}` },
                        { key: 't3', classe: 'tt-linha', texto: `${hover === 11 ? 'Projeção' : 'Cumprimento'}: ${NF0.format(cumprimento)}%` }
                    ]
                };
            }
            out.aria = `Faturação mensal da carteira face ao objetivo nos últimos 12 meses. Novembro: ${kEur(fat[11])} até dia ${DIA_ATUAL}, objetivo ${kEur(obj[11])}.`;
        } else {
            const env = this.serie('enviadas');
            const adj = this.serie('adjudicadas');
            const per = this.serie('perdidas');
            const max = maximoRedondo(Math.max(...env) * 1.15);
            const y = (v) => topo + ph - (v / max) * ph;
            out.eixoY = [0, 1, 2, 3, 4].map((k) => {
                const v = (max / 4) * k;
                return { key: `y${k}`, y: r1(y(v)), yTexto: r1(y(v) + 3.5), label: NF0.format(v), x1: esq, x2: w - dir };
            });
            const ptsEnv = env.map((v, i) => [x(i), y(v)]);
            const ptsAdj = adj.map((v, i) => [x(i), y(v)]);
            const linhaEnv = caminhoSuave(ptsEnv);
            const linhaAdj = caminhoSuave(ptsAdj);
            const fecho = ` L${r1(x(11))},${fundo} L${r1(x(0))},${fundo} Z`;
            out.linhaEnviadas = linhaEnv;
            out.areaEnviadas = linhaEnv + fecho;
            out.linhaAdjudicadas = linhaAdj;
            out.areaAdjudicadas = linhaAdj + fecho;
            const pico = env.indexOf(Math.max(...env));
            out.anotacao = { x: r1(x(pico)), y: r1(y(env[pico])), yTexto: r1(y(env[pico]) - 10) };
            if (hover !== null) {
                const taxa = (adj[hover] / (adj[hover] + per[hover])) * 100;
                out.mira = { x: r1(x(hover)), yEnv: r1(y(env[hover])), yAdj: r1(y(adj[hover])) };
                out.tooltip = {
                    titulo: capitalizar(MESES_LONGOS[hover]),
                    linhas: [
                        { key: 't1', classe: 'tt-linha tt-linha_env', texto: `Enviadas: ${env[hover]}` },
                        { key: 't2', classe: 'tt-linha tt-linha_adj', texto: `Adjudicadas: ${adj[hover]}` },
                        { key: 't3', classe: 'tt-linha', texto: `Taxa de adjudicação: ${pct(taxa)}` }
                    ]
                };
            }
            out.aria = `Propostas enviadas e adjudicadas por mês nos últimos 12 meses. Pico em ${MESES_LONGOS[pico]} com ${env[pico]} propostas enviadas.`;
        }

        if (out.tooltip) {
            let classe = 'tooltip';
            if (hover < 2) classe += ' tooltip_esq';
            else if (hover > 9) classe += ' tooltip_dir';
            out.tooltip.classe = classe;
            out.tooltip.dica = this.mesFunil === hover ? 'Clique para voltar ao período' : 'Clique para ver o funil deste mês';
            out.tooltip.estilo = `left: ${r1((x(hover) / w) * 100)}%`;
        }
        return out;
    }

    get mostrarMira() {
        return !this.modoFaturacao && this.indiceHover !== null;
    }

    get legendaEnviadasClasse() {
        return `legenda-item${this.mostrarEnviadas ? '' : ' legenda-item_off'}`;
    }

    get legendaAdjudicadasClasse() {
        return `legenda-item${this.mostrarAdjudicadas ? '' : ' legenda-item_off'}`;
    }

    get enviadasPressed() {
        return String(this.mostrarEnviadas);
    }

    get adjudicadasPressed() {
        return String(this.mostrarAdjudicadas);
    }

    get dadosEvolucao() {
        const fat = this.serie('faturacao');
        const obj = this.serie('objetivo');
        const env = this.serie('enviadas');
        const adj = this.serie('adjudicadas');
        return MESES_LONGOS.map((m, i) => ({
            key: `d${i}`,
            mes: m,
            fat: kEur(fat[i]),
            obj: kEur(obj[i]),
            env: env[i],
            adj: adj[i]
        }));
    }

    handleModoEvolucao(event) {
        this.modoEvolucao = event.currentTarget.dataset.id;
        this.indiceHover = null;
    }

    toggleEnviadas() {
        this.mostrarEnviadas = !this.mostrarEnviadas;
    }

    toggleAdjudicadas() {
        this.mostrarAdjudicadas = !this.mostrarAdjudicadas;
    }

    handleHoverMes(event) {
        this.indiceHover = Number(event.currentTarget.dataset.index);
    }

    limparHover() {
        this.indiceHover = null;
    }

    handleSelecionarMes(event) {
        const idx = Number(event.currentTarget.dataset.index);
        this.definirMesFunil(this.mesFunil === idx ? null : idx);
    }

    limparMesFunil() {
        this.definirMesFunil(null);
    }

    definirMesFunil(idx) {
        const token = ++this._tokenFunil;
        this.funilAPensar = true;
        this.depois(this.reduzirMovimento ? 0 : 900, () => {
            if (token !== this._tokenFunil) return;
            this.mesFunil = idx;
            this.funilAPensar = false;
        });
    }

    get funilSubtitulo() {
        if (this.funilAPensar) return 'A calcular o funil…';
        if (this.mesFunil === null) return 'Clique numa fase para filtrar · ou num mês do gráfico';
        return `${capitalizar(MESES_LONGOS[this.mesFunil])} · propostas desse mês`;
    }

    get temMesFunil() {
        return this.mesFunil !== null;
    }

    get rotuloMesFunil() {
        return this.mesFunil === null ? '' : capitalizar(MESES_LONGOS[this.mesFunil]);
    }

    funilDoMes(m) {
        const cs = this.canaisAtivos();
        const ativas = this.propostas.filter((p) => cs.includes(p.canal) && ESTADOS_ATIVOS.includes(p.estado));
        const valorMedio = ativas.length ? ativas.reduce((t, p) => t + p.valor, 0) / ativas.length : 60;
        const env = this.serie('enviadas')[m];
        const adj = this.serie('adjudicadas')[m];
        const per = this.serie('perdidas')[m];
        const fracoes = [0.22, 0.12, 0.06, 0.3, 0.3];
        return FASES_FUNIL.map((f, k) => {
            if (f.fluxo) return { ...f, contagem: f.id === 'Adjudicada' ? adj : per, valor: null };
            const variacao = 0.85 + (((m + 3) * 37 + k * 11) % 30) / 100;
            const contagem = Math.max(0, Math.round(env * fracoes[k] * variacao));
            return { ...f, contagem, valor: contagem * valorMedio * variacao };
        });
    }

    // ---------- funil ----------

    get funil() {
        const cs = this.canaisAtivos();
        const i = this.indicadores;
        const props = this.propostas.filter((p) => cs.includes(p.canal));
        const mes = this.mesFunil;
        const historico = mes !== null && mes !== 11;
        const linhas = historico
            ? this.funilDoMes(mes)
            : FASES_FUNIL.map((f) => {
                  if (f.fluxo) return { ...f, contagem: f.id === 'Adjudicada' ? i.adj : i.per, valor: null };
                  const ps = props.filter((p) => p.estado === f.id);
                  return { ...f, contagem: ps.length, valor: ps.reduce((t, p) => t + p.valor, 0) };
              });
        if (mes === 11) {
            linhas.forEach((l) => {
                if (l.fluxo) l.contagem = this.serie(l.id === 'Adjudicada' ? 'adjudicadas' : 'perdidas')[11];
            });
        }
        const textoFluxo = mes === null ? this.textoPeriodo : `em ${MESES_LONGOS[mes]}`;
        const max = Math.max(...linhas.map((l) => l.contagem), 1);
        return linhas.map((l, idx) => {
            const ativo = this.filtroEstado === l.id;
            return {
                ...l,
                valorTexto: l.fluxo ? textoFluxo : kEur(l.valor),
                classe: `funil-linha${ativo ? ' funil-linha_ativa' : ''}${l.fluxo ? ' funil-linha_fluxo' : ''}`,
                barraClasse: `funil-fill funil-fill_${idx}`,
                estilo: `transform: scaleX(${Math.max(0.02, l.contagem / max).toFixed(3)})`,
                pressed: String(ativo),
                aria: `${l.label}: ${l.contagem} propostas, ${l.fluxo ? textoFluxo : kEur(l.valor)}. Filtrar a tabela`
            };
        });
    }

    get cicloTexto() {
        const i = this.indicadores;
        if (this.mesFunil !== null) {
            const ciclo = this.serieMedia('ciclo')[this.mesFunil];
            return {
                atual: `${NF1.format(ciclo)} dias`,
                antes: `${sinal(((ciclo - i.cicloInicial) / i.cicloInicial) * 100, 0)}% vs. dezembro (${NF1.format(i.cicloInicial)} dias)`
            };
        }
        return {
            atual: `${NF1.format(i.ciclo)} dias`,
            antes: `${sinal(((i.ciclo - i.cicloInicial) / i.cicloInicial) * 100, 0)}% vs. dezembro (${NF1.format(i.cicloInicial)} dias)`
        };
    }

    handleFunil(event) {
        const id = event.currentTarget.dataset.estado;
        this.filtroEstado = this.filtroEstado === id ? 'ativas' : id;
        this.verTodas = false;
    }

    // ---------- propostas ----------

    get filtrosEstado() {
        const cs = this.canaisAtivos();
        const props = this.propostas.filter((p) => cs.includes(p.canal));
        const contar = (id) => this.filtrarPorEstado(props, id).length;
        const lista = [...FILTROS_ESTADO];
        if (!lista.some((f) => f.id === this.filtroEstado)) {
            lista.unshift({ id: this.filtroEstado, label: this.filtroEstado });
        }
        return lista.map((f) => ({
            ...f,
            contagem: contar(f.id),
            classe: `filtro${this.filtroEstado === f.id ? ' filtro_ativo' : ''}`,
            pressed: String(this.filtroEstado === f.id)
        }));
    }

    filtrarPorEstado(lista, filtro) {
        const visiveis = lista.filter((p) => p.estado !== 'Substituída');
        switch (filtro) {
            case 'todas':
                return visiveis;
            case 'ativas':
                return visiveis.filter((p) => ESTADOS_ATIVOS.includes(p.estado));
            case 'semana':
                return visiveis.filter((p) => p.fechoSemana && ESTADOS_ATIVOS.includes(p.estado));
            case 'fechadas':
                return visiveis.filter((p) => ESTADOS_FECHADOS.includes(p.estado));
            default:
                return visiveis.filter((p) => p.estado === filtro);
        }
    }

    get propostasFiltradas() {
        const cs = this.canaisAtivos();
        const q = this.pesquisa.trim().toLowerCase();
        let lista = this.filtrarPorEstado(
            this.propostas.filter((p) => cs.includes(p.canal)),
            this.filtroEstado
        );
        if (q) lista = lista.filter((p) => p.cliente.toLowerCase().includes(q) || p.numero.toLowerCase().includes(q));
        const k = this.ordenarPor;
        const dir = this.ordemAsc ? 1 : -1;
        return [...lista].sort((a, b) => {
            if (typeof a[k] === 'string') return a[k].localeCompare(b[k], 'pt') * dir;
            return (a[k] - b[k]) * dir;
        });
    }

    get propostasVisiveis() {
        const lista = this.propostasFiltradas;
        return (this.verTodas ? lista : lista.slice(0, 5)).map((p) => this.decorarProposta(p));
    }

    decorarProposta(p) {
        const s = this.semaforo(p.margem);
        const tipo = p.alertaTipo || 'info';
        const icones = { bloqueio: 'utility:lock', aviso: 'utility:warning', info: 'utility:info' };
        return {
            ...p,
            versaoLabel: `v${p.versao}`,
            canalLabel: ROTULO_CANAL[p.canal],
            canalClasse: `pill-canal pill-canal_${p.canal}`,
            linhasTexto: `${NF0.format(p.linhas)} linhas`,
            valorTexto: p.valor ? kEur(p.valor) : '—',
            margemTexto: p.linhas ? pct(p.margem) : '—',
            margemClasse: p.linhas ? `semaforo semaforo_${s}` : 'semaforo',
            descontoTexto: p.linhas ? pct(p.desconto) : '—',
            descontoClasse: p.desconto > LIMITE_DESCONTO ? 'num num_alerta' : 'num',
            estadoClasse: `estado estado_${slug(p.estado)}`,
            alertaClasse: `alerta-linha alerta-linha_${tipo}`,
            alertaIcone: icones[tipo],
            linhaClasse: p.destacada ? 'linha-nova' : '',
            contaId: this.contaIdDe(p.cliente),
            menuAlt: `Ações da proposta ${p.numero}`
        };
    }

    get colunasTabela() {
        return COLUNAS.map((c) => {
            const ativa = this.ordenarPor === c.id;
            let seta = '';
            if (ativa) seta = this.ordemAsc ? '▲' : '▼';
            let ariaSort = 'none';
            if (ativa) ariaSort = this.ordemAsc ? 'ascending' : 'descending';
            return {
                ...c,
                classe: `${c.num ? 'th_num' : ''}${c.oculto ? ' th_acoes' : ''}`,
                seta,
                ariaSort: c.ordenavel ? ariaSort : null
            };
        });
    }

    get resumoTabela() {
        const lista = this.propostasFiltradas;
        const total = lista.reduce((t, p) => t + p.valor, 0);
        return `${lista.length} propostas · ${kEur(total)} em valor anual`;
    }

    get semResultados() {
        return this.propostasFiltradas.length === 0;
    }

    get temMaisPropostas() {
        return this.propostasFiltradas.length > 8;
    }

    get textoVerTodas() {
        return this.verTodas ? 'Mostrar menos' : `Ver todas (${this.propostasFiltradas.length})`;
    }

    handleFiltro(event) {
        this.filtroEstado = event.currentTarget.dataset.id;
        this.verTodas = false;
    }

    handlePesquisa(event) {
        this.pesquisa = event.target.value || '';
    }

    handleOrdenar(event) {
        const id = event.currentTarget.dataset.id;
        if (this.ordenarPor === id) this.ordemAsc = !this.ordemAsc;
        else {
            this.ordenarPor = id;
            this.ordemAsc = id === 'cliente' || id === 'numero';
        }
    }

    toggleVerTodas() {
        this.verTodas = !this.verTodas;
    }

    limparFiltros() {
        this.filtroEstado = 'todas';
        this.pesquisa = '';
    }

    handleAbrirProposta(event) {
        const p = this.propostas.find((x) => x.id === event.currentTarget.dataset.id);
        if (p) this.abrirProposta(p.numero);
    }

    handleMenuProposta(event) {
        const p = this.propostas.find((x) => x.id === event.currentTarget.dataset.id);
        if (!p) return;
        this.executarAcaoProposta(event.detail.value, p.numero);
    }

    novoNumero() {
        const numero = `PRO-2026-0${this.proximoNumero}`;
        this.proximoNumero += 1;
        return numero;
    }

    atualizarProposta(numero, patch) {
        this.propostas = this.propostas.map((p) =>
            p.numero === numero && p.estado !== 'Substituída' ? { ...p, ...patch } : p
        );
    }

    mudarEstado(numero, estado) {
        const p = this.propostaAtual(numero);
        if (!p) return;
        const patch = { estado, atualizada: `Hoje, ${this.horaAgora()}`, ordem: 400 + this.proximoNumero };
        if (estado === 'Aprovada') {
            patch.alerta = 'Aprovada por Ana Ribeiro · pronta a enviar';
            patch.alertaTipo = 'info';
            patch.fechoSemana = true;
        } else if (estado === 'Enviada') {
            patch.alerta = `PDF enviado · modelo ${p.canal === 'mc' ? 'Masterchef' : 'Recheio'}`;
            patch.alertaTipo = 'info';
        } else if (estado === 'Adjudicada') {
            patch.alerta = 'Adjudicada · Cardex a ativar em SAP/POS';
            patch.alertaTipo = 'info';
            if (p.estado !== 'Adjudicada') {
                this.deltaAdjudicadas = { ...this.deltaAdjudicadas, [p.canal]: this.deltaAdjudicadas[p.canal] + 1 };
            }
        }
        this.atualizarProposta(numero, patch);
        if (estado !== 'Em aprovação') this.concluirAcoesDe(numero, ['lembrar']);
        if (estado === 'Enviada') this.concluirAcoesDe(numero, ['enviar']);
    }

    executarAcaoProposta(acao, numero) {
        const p = this.propostaAtual(numero);
        if (!p) return;
        const modelo = p.canal === 'mc' ? 'Masterchef' : 'Recheio';
        const antes = this.animados;
        if (acao === 'abrir') {
            this.abrirProposta(numero);
            return;
        }
        if (acao === 'pdf') {
            this.toast('PDF gerado', `${numero} v${p.versao} · modelo ${modelo}`, 'success');
            this.registar('utility:file', 'envio', `PDF gerado da ${numero} (modelo ${modelo})`);
            return;
        }
        if (acao === 'abrirSf') {
            this.navegarLista('Quote');
            return;
        }
        if (acao === 'abrirCardex') {
            this.navegarLista('Contract');
            return;
        }
        if (acao === 'lembrar') {
            this.toast('Lembrete enviado', `Ana Ribeiro (Comercial) · ${numero}`, 'success');
            this.registar('utility:notification', 'aprovacao', `Lembrete enviado à Comercial sobre a ${numero}`);
            this.concluirAcoesDe(numero, ['lembrar']);
            return;
        }
        if (acao === 'enviar') {
            if (p.estado === 'Em aprovação') {
                this.toast('Envio bloqueado', 'A proposta aguarda aprovação da Comercial.', 'error');
                return;
            }
            if (p.estado === 'Rascunho') {
                this.toast('Ainda não pode enviar', 'Submeta a proposta antes de a enviar ao cliente.', 'warning');
                return;
            }
            this.mudarEstado(numero, 'Enviada');
            this.toast('Proposta enviada', `${p.cliente} · PDF com o modelo ${modelo}`, 'success');
            this.registar('utility:email', 'envio', `PDF da ${numero} enviado a ${p.cliente}`);
        } else if (acao === 'submeter') {
            if (p.estado !== 'Rascunho') {
                this.toast('Já submetida', `${numero} está em "${p.estado}".`, 'info');
                return;
            }
            const linhas = this.linhasDaProposta(p);
            const abaixo = linhas.filter((l) => l.abaixoCusto).length;
            const motivos = [];
            if (abaixo) motivos.push(`${abaixo} linhas abaixo do custo`);
            if (p.margem < this.vermelho) motivos.push(`margem abaixo de ${this.vermelho}%`);
            if (p.desconto > LIMITE_DESCONTO) motivos.push(`desconto acima de ${LIMITE_DESCONTO}%`);
            if (motivos.length) {
                this.atualizarProposta(numero, {
                    estado: 'Em aprovação',
                    alerta: `${capitalizar(motivos.join(' e '))} · aguarda a Comercial`,
                    alertaTipo: 'bloqueio',
                    atualizada: `Hoje, ${this.horaAgora()}`
                });
                this.toast('Enviada para aprovação', `Ana Ribeiro (Comercial) · ${motivos.join(', ')}`, 'info');
                this.registar('utility:approval', 'aprovacao', `Submeteu a ${numero} para aprovação`);
            } else {
                this.atualizarProposta(numero, {
                    estado: 'Aprovada',
                    alerta: 'Aprovada automaticamente · dentro dos limites',
                    alertaTipo: 'info',
                    atualizada: `Hoje, ${this.horaAgora()}`
                });
                this.toast('Aprovada automaticamente', `${numero} está dentro dos limites de margem e desconto.`, 'success');
                this.registar('utility:success', 'aprovacao', `${numero} aprovada automaticamente`);
            }
        } else if (acao === 'duplicar') {
            const nova = {
                ...p,
                id: `${numero}-v${p.versao + 1}`,
                versao: p.versao + 1,
                estado: 'Rascunho',
                atualizada: `Hoje, ${this.horaAgora()}`,
                ordem: 500 + this.proximoNumero,
                alerta: `Nova ronda de negociação · cópia da v${p.versao}`,
                alertaTipo: 'info',
                destacada: true
            };
            this.proximoNumero += 1;
            this.propostas = [nova, ...this.propostas.map((x) => (x.id === p.id ? { ...x, estado: 'Substituída' } : x))];
            this.toast('Nova versão criada', `${numero} v${nova.versao} (cópia da v${p.versao})`, 'success');
            this.registar('utility:copy', 'envio', `Criou a v${nova.versao} da ${numero}`);
        }
        if (this.modal && this.modal.tipo === 'proposta') this.modal = { ...this.modal };
        this.animarDesde(antes);
    }

    // ---------- cardex ----------

    get cardexItens() {
        const cs = this.canaisAtivos();
        return this.cardex
            .filter((c) => cs.includes(c.canal))
            .map((c) => {
                let nivel = 'ok';
                if (c.dias <= 15) nivel = 'critico';
                else if (c.dias <= 30) nivel = 'atencao';
                return {
                    ...c,
                    canalLabel: ROTULO_CANAL[c.canal],
                    canalClasse: `pill-canal pill-canal_${c.canal}`,
                    meta: `${kEur(c.valor)}/ano · ${c.artigos} artigos`,
                    diasTexto: `${c.dias} dias`,
                    diasClasse: `dias dias_${nivel}`,
                    barraClasse: `cardex-fill cardex-fill_${nivel}`,
                    estilo: `transform: scaleX(${Math.max(0.05, 1 - c.dias / 90).toFixed(3)})`,
                    podeRenovar: !c.estado || !!c.renovacaoId,
                    aria: `Preparar renovação do Cardex de ${c.cliente}`
                };
            });
    }

    get cardexResumo() {
        const i = this.indicadores;
        return `${i.cardex30} nos próximos 30 dias · ${i.cardexSemProposta} sem proposta`;
    }

    handleRenovar(event) {
        this.renovarCardex(event.currentTarget.dataset.id);
    }

    handleVerContratos() {
        this.navegarLista('Contract');
    }

    navegarLista(objectApiName) {
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: { objectApiName, actionName: 'list' },
            state: { filterName: 'Recent' }
        });
    }

    renovarCardex(id) {
        const cx = this.cardex.find((c) => c.id === id);
        if (cx && cx.renovacaoId) {
            this.toast('A abrir a renovação', `${nomeCurto(cx.cliente)} · Cardex termina em ${cx.dias} dias`, 'info');
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: cx.renovacaoId, actionName: 'view' }
            });
            return;
        }
        if (!cx || cx.estado || cx.aProcessar) return;
        this.cardex = this.cardex.map((c) => (c.id === id ? { ...c, aProcessar: true } : c));
        this.acoes = this.acoes.map((a) => (a.efeito === 'renovar' && a.alvo === id ? { ...a, aProcessar: true } : a));
        this.depois(1100, () => {
            const antes = this.animados;
            const numero = this.novoNumero();
            this.cardex = this.cardex.map((c) =>
                c.id === id ? { ...c, aProcessar: false, estado: `Rascunho · ${numero}` } : c
            );
            this.propostas = [
                {
                    id: numero,
                    numero,
                    cliente: cx.cliente,
                    clienteId: cx.clienteId,
                    canal: cx.canal,
                    versao: 1,
                    linhas: cx.artigos,
                    valor: cx.valor,
                    margem: 18.4,
                    desconto: 5.8,
                    estado: 'Rascunho',
                    atualizada: `Hoje, ${this.horaAgora()}`,
                    ordem: 600 + this.proximoNumero,
                    alerta: 'Renovação de Cardex · preços de novembro carregados',
                    alertaTipo: 'info',
                    fechoSemana: true,
                    destacada: true
                },
                ...this.propostas
            ];
            this.concluirAcoesDe(id, ['renovar']);
            this.toast('Renovação preparada', `${numero} · ${cx.cliente} (${cx.artigos} artigos)`, 'success');
            this.registar('utility:refresh', 'envio', `Criou a ${numero}: renovação do Cardex de ${cx.cliente}`);
            this.animarDesde(antes);
        });
    }

    // ---------- margem ----------

    get categorias() {
        const cs = this.canaisAtivos();
        return CATEGORIAS.cc.map((base, idx) => {
            const linhas = cs.map((c) => CATEGORIAS[c][idx]);
            const volume = linhas.reduce((t, l) => t + l.volume, 0);
            const margem = linhas.reduce((t, l) => t + l.margem * l.volume, 0) / volume;
            const desconto = linhas.reduce((t, l) => t + l.desconto * l.volume, 0) / volume;
            const s = this.semaforo(margem);
            return {
                nome: base.nome,
                margem,
                volume,
                desconto,
                barraClasse: `categoria-fill categoria-fill_${s}`,
                estilo: `transform: scaleX(${Math.min(1, margem / 50).toFixed(3)})`,
                valorClasse: `categoria-valor txt_${s}`,
                margemTexto: pct(margem),
                detalhe: `Volume ${kEur(volume)} · desconto médio ${pct(desconto)}`,
                aria: `${base.nome}: margem ${pct(margem)}, volume ${kEur(volume)}. Ver artigos`
            };
        });
    }

    get marcadorVerdeEstilo() {
        return `left: ${r1((this.verde / 50) * 100)}%`;
    }

    get marcadorVermelhoEstilo() {
        return `left: ${r1((this.vermelho / 50) * 100)}%`;
    }

    handleCategoria(event) {
        this.abrirLista('categoria', event.currentTarget.dataset.nome);
    }

    get donut() {
        const cs = this.canaisAtivos();
        let verde = 0;
        let amarelo = 0;
        let vermelho = 0;
        this.propostas
            .filter((p) => cs.includes(p.canal) && ESTADOS_ATIVOS.includes(p.estado))
            .forEach((p) => {
                const fr = Math.min(0.3, Math.max(0.02, (this.verde - p.margem) * 0.025 + 0.06));
                const fa = Math.min(0.3, Math.max(0.05, 0.12 + (this.verde - p.margem) * 0.015));
                const nr = Math.round(p.linhas * fr);
                const na = Math.round(p.linhas * fa);
                vermelho += nr;
                amarelo += na;
                verde += p.linhas - nr - na;
            });
        const total = verde + amarelo + vermelho || 1;
        const base = [
            { id: 'verde', label: `Verde (≥ ${this.verde}%)`, contagem: verde },
            { id: 'amarelo', label: `Amarelo (${this.vermelho}–${this.verde}%)`, contagem: amarelo },
            { id: 'vermelho', label: `Vermelho (< ${this.vermelho}%)`, contagem: vermelho }
        ];
        let acumulado = 0;
        const segmentos = base.map((s) => {
            const comprimento = (s.contagem / total) * DONUT_C;
            const visivel = Math.max(0, comprimento - 3);
            const seg = {
                ...s,
                pct: (s.contagem / total) * 100,
                dash: `${r1(visivel)} ${r1(DONUT_C)}`,
                offset: r1(-acumulado),
                classe: `donut-seg donut-seg_${s.id}${this.donutHover && this.donutHover !== s.id ? ' donut-seg_esbatido' : ''}`,
                legendaClasse: `legenda-donut${this.donutHover === s.id ? ' legenda-donut_ativa' : ''}`,
                pontoClasse: `ponto ponto_${s.id}`,
                contagemTexto: NF0.format(s.contagem),
                pctTexto: pct((s.contagem / total) * 100),
                aria: `${s.label}: ${NF0.format(s.contagem)} linhas. Ver linhas`
            };
            acumulado += comprimento;
            return seg;
        });
        return { total, segmentos };
    }

    get donutCentro() {
        const d = this.donut;
        const s = d.segmentos.find((x) => x.id === this.donutHover);
        if (s) return { valor: s.pctTexto, label: s.id === 'verde' ? 'linhas saudáveis' : `linhas em ${s.id}` };
        return { valor: NF0.format(d.total), label: 'linhas ativas' };
    }

    get donutAria() {
        const d = this.donut;
        return `Semáforo de margem: ${d.segmentos.map((s) => `${s.label} ${s.pctTexto}`).join(', ')}.`;
    }

    handleDonutHover(event) {
        this.donutHover = event.currentTarget.dataset.id;
    }

    limparDonut() {
        this.donutHover = null;
    }

    handleDonutClick(event) {
        this.abrirLista('semaforo', event.currentTarget.dataset.id);
    }

    // ---------- ações prioritárias e alertas ----------

    get acoesVisiveis() {
        return this.acoes
            .filter((a) => !a.removida)
            .slice(0, 5)
            .map((a) => ({
                ...a,
                classe: `acao acao_${a.prioridade}${a.feita ? ' acao_feita' : ''}`,
                iconeClasse: `acao-icone acao-icone_${a.prioridade}`,
                desativado: a.feita || a.aProcessar,
                aria: `${a.cta}: ${a.titulo}`
            }));
    }

    get acoesPendentes() {
        return this.acoes.filter((a) => !a.feita).length;
    }

    get semAcoes() {
        return this.acoesVisiveis.length === 0;
    }

    concluirAcoesDe(alvo, efeitos) {
        const ids = this.acoes.filter((a) => a.alvo === alvo && efeitos.includes(a.efeito) && !a.feita).map((a) => a.id);
        ids.forEach((id) => this.concluirAcao(id));
    }

    concluirAcao(id) {
        this.acoes = this.acoes.map((a) => (a.id === id ? { ...a, feita: true, aProcessar: false } : a));
        this.depois(1800, () => {
            this.acoes = this.acoes.map((a) => (a.id === id ? { ...a, removida: true } : a));
        });
    }

    handleAcao(event) {
        const acao = this.acoes.find((a) => a.id === event.currentTarget.dataset.id);
        if (!acao || acao.feita || acao.aProcessar) return;
        switch (acao.efeito) {
            case 'abrirProposta':
                this.abrirProposta(acao.alvo);
                return;
            case 'verRisco':
                this.abaClientes = 'risco';
                this.zonaFiltro = null;
                this.irPara('clientes');
                return;
            case 'descontinuados':
                this.abrirLista('descontinuados');
                return;
            case 'renovar':
                this.renovarCardex(acao.alvo);
                return;
            default:
                this.processarAcao(acao);
        }
    }

    processarAcao(acao) {
        this.acoes = this.acoes.map((a) => (a.id === acao.id ? { ...a, aProcessar: true } : a));
        this.depois(950, () => {
            const antes = this.animados;
            let mensagem = '';
            if (acao.efeito === 'lembrar') {
                mensagem = 'Lembrete enviado à Ana Ribeiro no Slack';
                this.registar('utility:notification', 'aprovacao', `Lembrete enviado à Comercial sobre a ${acao.alvo}`);
            } else if (acao.efeito === 'enviar') {
                const p = this.propostaAtual(acao.alvo);
                this.mudarEstado(acao.alvo, 'Enviada');
                mensagem = `${acao.alvo} enviada com o modelo Recheio`;
                this.registar('utility:email', 'envio', `PDF da ${acao.alvo} enviado a ${p ? p.cliente : 'cliente'}`);
            } else if (acao.efeito === 'dividir') {
                const n1 = this.novoNumero();
                const n2 = this.novoNumero();
                const base = this.propostaAtual(acao.alvo);
                this.atualizarProposta(acao.alvo, {
                    linhas: 512,
                    valor: 462.0,
                    alerta: `Parte 1 de 3 (Mercearia) · ver ${n1} e ${n2}`,
                    alertaTipo: 'info'
                });
                const comum = { ...base, versao: 1, estado: 'Rascunho', atualizada: `Hoje, ${this.horaAgora()}`, alertaTipo: 'info', destacada: true };
                this.propostas = [
                    { ...comum, id: n1, numero: n1, linhas: 431, valor: 390.0, ordem: 700, alerta: `Parte 2 de 3 (Perecíveis) · ${acao.alvo}` },
                    { ...comum, id: n2, numero: n2, linhas: 297, valor: 268.0, ordem: 701, alerta: `Parte 3 de 3 (Não alimentar) · ${acao.alvo}` },
                    ...this.propostas
                ];
                mensagem = 'Concurso dividido em 3 propostas por categoria (512, 431 e 297 linhas)';
                this.registar('utility:filterList', 'envio', `Dividiu o concurso Vale do Sol em ${acao.alvo}, ${n1} e ${n2}`);
            } else if (acao.efeito === 'avisar') {
                mensagem = 'Aviso enviado por email a 4 clientes';
                this.registar('utility:announcement', 'envio', 'Avisou 4 clientes do fim da promoção "Bons Negócios"');
            }
            this.concluirAcao(acao.id);
            this.toast('Feito', mensagem, 'success');
            this.animarDesde(antes);
        });
    }

    get alertas() {
        const base = [
            { id: 'descontinuados', icone: 'utility:replace', valor: NF0.format(TOTAL_DESCONTINUADOS), titulo: 'Artigos descontinuados', descricao: 'Todos com substituto · 5 em Cardex ativos', cta: 'Ver substitutos', tom: 'aviso' },
            { id: 'abaixoCusto', icone: 'utility:error', valor: NF0.format(TOTAL_ABAIXO_CUSTO), titulo: 'PVP abaixo do custo', descricao: 'No ficheiro de preços de novembro', cta: 'Ver artigos', tom: 'erro' },
            { id: 'promocoes', icone: 'utility:announcement', valor: NF0.format(PROMOCOES_A_TERMINAR), titulo: 'Promoções a terminar', descricao: '"Bons Negócios" termina em 3 dias', cta: 'Avisar clientes', tom: 'info' },
            { id: 'custos', icone: 'utility:sync', valor: NF0.format(CUSTOS_ATUALIZADOS), titulo: 'Custos atualizados em SAP', descricao: 'Desde ontem · 4 propostas a recalcular', cta: 'Recalcular', tom: 'neutro' }
        ];
        return base.map((a) => {
            const feito = !!this.alertasFeitos[a.id];
            return {
                ...a,
                classe: `alerta alerta_${a.tom}${feito ? ' alerta_feito' : ''}`,
                iconeClasse: `alerta-icone alerta-icone_${a.tom}`,
                aProcessar: !!this.alertasProcessar[a.id],
                feito,
                ctaTexto: feito ? 'Feito' : a.cta,
                desativado: feito || !!this.alertasProcessar[a.id],
                aria: `${a.titulo}: ${a.valor}. ${a.cta}`
            };
        });
    }

    handleAlerta(event) {
        const id = event.currentTarget.dataset.id;
        if (id === 'descontinuados' || id === 'abaixoCusto') {
            this.abrirLista(id);
            return;
        }
        if (this.alertasFeitos[id] || this.alertasProcessar[id]) return;
        this.alertasProcessar = { ...this.alertasProcessar, [id]: true };
        this.depois(1000, () => {
            this.alertasProcessar = { ...this.alertasProcessar, [id]: false };
            this.alertasFeitos = { ...this.alertasFeitos, [id]: true };
            if (id === 'promocoes') {
                this.toast('Clientes avisados', 'Email enviado a 4 clientes com linhas em promoção', 'success');
                this.registar('utility:announcement', 'envio', 'Avisou 4 clientes do fim da promoção "Bons Negócios"');
                this.concluirAcoesDe(undefined, ['avisar']);
            } else {
                this.toast('Propostas recalculadas', '4 propostas atualizadas com os novos custos SAP', 'success');
                this.registar('utility:sync', 'sistema', 'Recalculou 4 propostas com os custos SAP de hoje');
            }
        });
    }

    // ---------- atividade ----------

    get feedItens() {
        return this.feed.map((f) => ({
            ...f,
            classe: `feed-item feed-item_${f.tipo}${f.novo ? ' feed-item_novo' : ''}`
        }));
    }

    registar(icone, tipo, texto) {
        this._seqFeed = (this._seqFeed || 0) + 1;
        this.feed = [
            { id: `n${this._seqFeed}`, hora: `Hoje, ${this.horaAgora()}`, icone, tipo, texto, novo: true },
            ...this.feed
        ].slice(0, 9);
    }

    proximoEvento() {
        if (this._indiceEvento >= EVENTOS_AO_VIVO.length) {
            clearInterval(this._intervaloAtividade);
            return;
        }
        const ev = EVENTOS_AO_VIVO[this._indiceEvento];
        this._indiceEvento += 1;
        const antes = this.animados;
        if (ev.efeito) {
            const p = this.propostaAtual(ev.efeito.numero);
            const valido =
                p &&
                ((ev.efeito.estado === 'Aprovada' && p.estado === 'Em aprovação') ||
                    (ev.efeito.estado === 'Adjudicada' && ESTADOS_ATIVOS.includes(p.estado)));
            if (!valido) {
                this.proximoEvento();
                return;
            }
            this.mudarEstado(ev.efeito.numero, ev.efeito.estado);
        }
        this.registar(ev.icone, ev.tipo, ev.texto);
        if (ev.toast) this.toast('Novidade', ev.texto, 'info');
        this.animarDesde(antes);
    }

    // ---------- navegação e cabeçalho ----------

    irPara(ancora) {
        Promise.resolve().then(() => {
            const el = this.template.querySelector(`[data-ancora="${ancora}"]`);
            if (!el) return;
            el.scrollIntoView({ behavior: this.reduzirMovimento ? 'auto' : 'smooth', block: 'center' });
            el.classList.remove('pulso');
            this.depois(30, () => el.classList.add('pulso'));
            this.depois(1600, () => el.classList.remove('pulso'));
        });
    }

    handleCanal(event) {
        const valor = event.currentTarget.dataset.valor;
        if (valor === (this.canalPendente || this.canal)) return;
        this.canalPendente = valor;
        const rotulo = CANAIS.find((o) => o.valor === valor).label;
        this.consultar(`A consultar a carteira · ${rotulo}…`, () => {
            this.canal = valor;
            this.canalPendente = null;
            this.zonaFiltro = null;
        });
    }

    handlePeriodo(event) {
        const valor = event.currentTarget.dataset.valor;
        if (valor === (this.periodoPendente || this.periodo)) return;
        this.periodoPendente = valor;
        const rotulo = PERIODOS.find((o) => o.valor === valor).label;
        this.consultar(`A calcular indicadores · ${rotulo}…`, () => {
            this.periodo = valor;
            this.periodoPendente = null;
        });
    }

    handleAtualizar() {
        if (this.aAtualizar) return;
        this.aAtualizar = true;
        this.consultar('A sincronizar com o SAP e o Salesforce…', () => {
            this.aAtualizar = false;
            if (this.simularAtividade) this.proximoEvento();
        });
    }

    handleDiaStat(event) {
        const id = event.currentTarget.dataset.id;
        if (id === 'visitas') this.irPara('agenda');
        else if (id === 'tarefas') this.irPara('acoes');
        else {
            this.filtroEstado = id === 'aprovacoes' ? 'Em aprovação' : 'semana';
            this.verTodas = false;
            this.irPara('propostas');
        }
    }

    handleKpi(event) {
        const id = event.currentTarget.dataset.id;
        switch (id) {
            case 'faturacao':
                this.modoEvolucao = 'faturacao';
                this.irPara('evolucao');
                break;
            case 'compradores':
                this.abaClientes = 'top';
                this.irPara('territorio');
                break;
            case 'risco':
                this.abaClientes = 'risco';
                this.zonaFiltro = null;
                this.irPara('clientes');
                break;
            case 'propostas':
                this.filtroEstado = 'ativas';
                this.irPara('propostas');
                break;
            case 'taxa':
                this.modoEvolucao = 'propostas';
                this.irPara('evolucao');
                break;
            case 'margem':
                this.abrirLista('margemRisco');
                break;
            case 'desconto':
                this.abrirLista('descontos');
                break;
            default:
                this.irPara('cardex');
        }
    }

    // ---------- modal ----------

    get modalAberto() {
        return !!this.modal;
    }

    get modalProposta() {
        return !!this.modal && this.modal.tipo === 'proposta';
    }

    get modalArtigo() {
        return !!this.modal && this.modal.tipo === 'artigo';
    }

    get modalLista() {
        return !!this.modal && this.modal.tipo === 'lista';
    }

    get modalTitulo() {
        if (!this.modal) return '';
        if (this.modal.tipo === 'artigo') return 'Pesquisa de artigo e simulação de preço';
        if (this.modal.tipo === 'proposta') {
            const p = this.propostaAtual(this.modal.numero);
            return p ? `${p.numero} · v${p.versao}` : '';
        }
        return this.modal.titulo;
    }

    get modalSubtitulo() {
        if (!this.modal) return '';
        if (this.modal.tipo === 'artigo') return 'Custo SAP, PVP de loja e semáforo de margem em tempo real';
        if (this.modal.tipo === 'proposta') {
            const p = this.propostaAtual(this.modal.numero);
            return p ? p.cliente : '';
        }
        return this.modal.subtitulo;
    }

    get modalClasse() {
        return `modal${this.modal && this.modal.tipo === 'lista' ? '' : ' modal_largo'}`;
    }

    get colunasLista() {
        if (!this.modalLista) return [];
        return this.modal.colunas.map((c) => ({ ...c, classe: c.num ? 'th_num' : '' }));
    }

    get listaVazia() {
        return this.modalLista && this.modal.linhas.length === 0;
    }

    abrirModal(modal) {
        this.modal = modal;
        this._focarModal = true;
    }

    fecharModal() {
        this.modal = null;
        this.artigoSelecionado = null;
        this.precoSimulado = null;
    }

    handleModalKeydown(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            this.fecharModal();
        }
    }

    handleFundoModal(event) {
        if (event.target === event.currentTarget) this.fecharModal();
    }

    abrirProposta(numero) {
        if (this.propostaAtual(numero)) this.abrirModal({ tipo: 'proposta', numero });
    }

    linhasDaProposta(p) {
        if (p.numero === 'PRO-2026-0142') {
            return LINHAS_DESTAQUE.map((sap) => {
                const a = CATALOGO.find((c) => c.sap === sap);
                return this.calcLinha(a, a.precoProposta);
            });
        }
        if (!p.linhas) return [];
        const candidatos = CATALOGO.filter((a) => a.precoProposta && a.pv > a.pc);
        const semente = parseInt(p.numero.slice(-3), 10);
        const fatores = [0.6, 1.4, 0.9, 1.1, 0.8, 1.2, 1.0, 0.7];
        return fatores.map((f, k) => {
            const a = candidatos[(semente * 7 + k * 5) % candidatos.length];
            const preco = Math.round(a.pv * (1 - (p.desconto * f) / 100) * 100) / 100;
            return this.calcLinha(a, preco);
        });
    }

    get propostaModal() {
        if (!this.modalProposta) return null;
        const p = this.propostaAtual(this.modal.numero);
        if (!p) return null;
        const d = this.decorarProposta(p);
        const linhas = this.linhasDaProposta(p).map((l, k) => ({
            key: `${l.artigo.sap}-${k}`,
            sap: l.artigo.sap,
            nome: l.artigo.nome,
            categoria: l.artigo.categoria,
            pc: eur(l.artigo.pc),
            pv: eur(l.artigo.pv),
            preco: eur(l.preco),
            desconto: pct(l.desconto),
            descontoClasse: l.desconto > LIMITE_DESCONTO ? 'num num_alerta' : 'num',
            margem: pct(l.markup),
            margemClasse: `semaforo semaforo_${l.semaforo}`,
            abaixoCusto: l.abaixoCusto,
            linhaClasse: l.abaixoCusto ? 'linha-bloqueada' : ''
        }));
        const principal = {
            Rascunho: { id: 'submeter', label: 'Submeter para aprovação' },
            'Em aprovação': { id: 'lembrar', label: 'Lembrar a Comercial' },
            Aprovada: { id: 'enviar', label: 'Enviar ao cliente' },
            Enviada: { id: 'duplicar', label: 'Criar nova versão' },
            'Em negociação': { id: 'duplicar', label: 'Criar nova versão' },
            Adjudicada: { id: 'abrirCardex', label: 'Ver Cardex' },
            Perdida: { id: 'duplicar', label: 'Reabrir como nova versão' }
        }[p.estado] || { id: 'pdf', label: 'Gerar PDF' };
        return {
            ...d,
            linhas,
            temLinhas: linhas.length > 0,
            nota: linhas.length ? `A mostrar ${linhas.length} de ${NF0.format(p.linhas)} linhas` : 'Ainda sem linhas: importe o Excel do cliente ou adicione artigos.',
            bloqueado: p.estado === 'Em aprovação',
            bloqueioTexto: p.alerta || 'Aguarda aprovação da Comercial',
            principal,
            enviarDesativado: p.estado === 'Em aprovação' || p.estado === 'Rascunho'
        };
    }

    handleModalAcao(event) {
        const acao = event.currentTarget.dataset.acao;
        if (this.modalProposta) {
            this.executarAcaoProposta(acao, this.modal.numero);
            if (acao === 'abrirSf' || acao === 'abrirCardex') this.fecharModal();
            return;
        }
        if (acao === 'substituir') {
            this.fecharModal();
            this.toast('Substitutos aplicados', '5 linhas atualizadas em 2 propostas abertas', 'success');
            this.registar('utility:replace', 'sistema', 'Substituiu 5 artigos descontinuados em 2 propostas');
            this.acoes.filter((a) => a.efeito === 'descontinuados' && !a.feita).forEach((a) => this.concluirAcao(a.id));
        } else if (acao === 'reportar') {
            this.fecharModal();
            this.toast('Enviado à Comercial', `Lista de ${TOTAL_ABAIXO_CUSTO} artigos com PVP abaixo do custo`, 'success');
            this.registar('utility:share', 'sistema', 'Reportou artigos com PVP abaixo do custo à Comercial');
        }
    }

    abrirLista(tipo, extra) {
        const comPreco = CATALOGO.filter((a) => a.precoProposta).map((a) => this.calcLinha(a, a.precoProposta));
        const colunasLinha = [
            { id: 'artigo', label: 'Artigo' },
            { id: 'pc', label: 'Custo', num: true },
            { id: 'pv', label: 'PVP', num: true },
            { id: 'preco', label: 'Preço proposto', num: true },
            { id: 'desc', label: 'Desc.', num: true },
            { id: 'margem', label: 'Margem', num: true }
        ];
        const linhaDeCalculo = (l) => ({
            key: l.artigo.sap,
            celulas: [
                { key: 'a', texto: l.artigo.nome, sub: `SAP ${l.artigo.sap} · ${l.artigo.categoria}`, classe: 'cel-artigo' },
                { key: 'pc', texto: eur(l.artigo.pc), classe: 'num' },
                { key: 'pv', texto: eur(l.artigo.pv), classe: 'num' },
                { key: 'p', texto: eur(l.preco), classe: 'num cel-forte' },
                { key: 'd', texto: pct(l.desconto), classe: l.desconto > LIMITE_DESCONTO ? 'num num_alerta' : 'num' },
                { key: 'm', texto: pct(l.markup), classe: 'num', pill: true, pillClasse: `semaforo semaforo_${l.semaforo}` }
            ]
        });
        let modal;
        if (tipo === 'margemRisco') {
            modal = {
                titulo: 'Linhas com margem em risco',
                subtitulo: `Linhas das propostas abertas abaixo de ${this.verde}% de markup sobre o custo`,
                colunas: colunasLinha,
                linhas: comPreco.filter((l) => l.markup < this.verde).sort((a, b) => a.markup - b.markup).map(linhaDeCalculo),
                acao: null
            };
        } else if (tipo === 'descontos') {
            modal = {
                titulo: 'Maiores descontos sobre o PVP',
                subtitulo: `Acima de ${LIMITE_DESCONTO}% a linha requer aprovação da Comercial`,
                colunas: colunasLinha,
                linhas: [...comPreco].sort((a, b) => b.desconto - a.desconto).slice(0, 10).map(linhaDeCalculo),
                acao: null
            };
        } else if (tipo === 'semaforo') {
            const nomes = { verde: 'verde', amarelo: 'amarelo', vermelho: 'vermelho' };
            modal = {
                titulo: `Linhas em ${nomes[extra]}`,
                subtitulo: 'Amostra de linhas das propostas abertas, com preço proposto',
                colunas: colunasLinha,
                linhas: comPreco.filter((l) => l.semaforo === extra).sort((a, b) => a.markup - b.markup).slice(0, 12).map(linhaDeCalculo),
                acao: null
            };
        } else if (tipo === 'categoria') {
            modal = {
                titulo: extra,
                subtitulo: 'Artigos da categoria no ficheiro de preços de novembro',
                colunas: [
                    { id: 'artigo', label: 'Artigo' },
                    { id: 'pc', label: 'Custo', num: true },
                    { id: 'pv', label: 'PVP', num: true },
                    { id: 'mt', label: 'Margem de tabela', num: true },
                    { id: 'p', label: 'Preço proposto', num: true },
                    { id: 'mp', label: 'Margem proposta', num: true }
                ],
                linhas: CATALOGO.filter((a) => a.grupo === extra).map((a) => {
                    const tabela = this.calcLinha(a, a.pv);
                    const proposta = a.precoProposta ? this.calcLinha(a, a.precoProposta) : null;
                    return {
                        key: a.sap,
                        celulas: [
                            { key: 'a', texto: a.nome, sub: `SAP ${a.sap} · ${a.categoria}`, classe: 'cel-artigo' },
                            { key: 'pc', texto: eur(a.pc), classe: 'num' },
                            { key: 'pv', texto: eur(a.pv), classe: 'num' },
                            { key: 'mt', texto: pct(tabela.markup), classe: 'num', pill: true, pillClasse: `semaforo semaforo_${tabela.semaforo}` },
                            { key: 'p', texto: proposta ? eur(proposta.preco) : '—', classe: 'num cel-forte' },
                            proposta
                                ? { key: 'mp', texto: pct(proposta.markup), classe: 'num', pill: true, pillClasse: `semaforo semaforo_${proposta.semaforo}` }
                                : { key: 'mp', texto: '—', classe: 'num' }
                        ]
                    };
                }),
                acao: null
            };
        } else if (tipo === 'descontinuados') {
            modal = {
                titulo: 'Artigos descontinuados e substitutos',
                subtitulo: `${TOTAL_DESCONTINUADOS} artigos descontinuados no ficheiro de novembro · a mostrar ${DESCONTINUADOS.length}`,
                colunas: [
                    { id: 'a', label: 'Artigo descontinuado' },
                    { id: 's', label: 'Substituto' },
                    { id: 'd', label: 'Desde' }
                ],
                linhas: DESCONTINUADOS.map((d) => ({
                    key: d.sap,
                    celulas: [
                        { key: 'a', texto: d.nome, sub: `SAP ${d.sap}`, classe: 'cel-artigo cel-riscado' },
                        { key: 's', texto: d.substitutoNome, sub: `SAP ${d.substitutoSap}`, classe: 'cel-artigo' },
                        { key: 'd', texto: d.desde, classe: '' }
                    ]
                })),
                acao: { id: 'substituir', label: 'Substituir nas propostas abertas' }
            };
        } else if (tipo === 'abaixoCusto') {
            modal = {
                titulo: 'Artigos com PVP abaixo do custo',
                subtitulo: `${TOTAL_ABAIXO_CUSTO} artigos no ficheiro de novembro · os 8 com maior diferença`,
                colunas: [
                    { id: 'a', label: 'Artigo' },
                    { id: 'ar', label: 'Área' },
                    { id: 'pc', label: 'Custo', num: true },
                    { id: 'pv', label: 'PVP', num: true },
                    { id: 'm', label: 'Margem', num: true }
                ],
                linhas: ABAIXO_CUSTO.map((a) => ({
                    key: a.sap,
                    celulas: [
                        { key: 'a', texto: a.nome, sub: `SAP ${a.sap}`, classe: 'cel-artigo' },
                        { key: 'ar', texto: a.area, classe: '' },
                        { key: 'pc', texto: eur(a.pc), classe: 'num' },
                        { key: 'pv', texto: eur(a.pv), classe: 'num' },
                        { key: 'm', texto: pct((a.pv / a.pc - 1) * 100), classe: 'num', pill: true, pillClasse: 'semaforo semaforo_vermelho' }
                    ]
                })),
                acao: { id: 'reportar', label: 'Reportar à Comercial' }
            };
        }
        if (modal) this.abrirModal({ tipo: 'lista', ...modal });
    }

    // ---------- pesquisa de artigo ----------

    abrirPesquisaArtigo() {
        this.artigoPesquisa = '';
        this.artigoSelecionado = null;
        this.precoSimulado = null;
        this.precoCampo = '';
        this.abrirModal({ tipo: 'artigo' });
    }

    get resultadosArtigo() {
        const q = this.artigoPesquisa.trim().toLowerCase();
        const lista = q
            ? CATALOGO.filter((a) => a.sap.includes(q) || a.nome.toLowerCase().includes(q))
            : ARTIGOS_SUGERIDOS.map((sap) => CATALOGO.find((a) => a.sap === sap));
        return lista.slice(0, 8).map((a) => {
            const tabela = this.calcLinha(a, a.pv);
            return {
                ...a,
                classe: `resultado${this.artigoSelecionado === a.sap ? ' resultado_ativo' : ''}`,
                pvTexto: eur(a.pv),
                margemTexto: pct(tabela.markup),
                margemClasse: `semaforo semaforo_${tabela.semaforo}`,
                selecionado: String(this.artigoSelecionado === a.sap)
            };
        });
    }

    get semResultadosArtigo() {
        return this.resultadosArtigo.length === 0;
    }

    get rotuloResultados() {
        return this.artigoPesquisa.trim() ? 'Resultados' : 'Sugestões';
    }

    get precosRapidos() {
        return PRECOS_RAPIDOS;
    }

    get artigoSim() {
        const a = CATALOGO.find((x) => x.sap === this.artigoSelecionado);
        if (!a) return null;
        const preco = this.precoSimulado === null ? a.pv : this.precoSimulado;
        const l = this.calcLinha(a, preco);
        const minimo = Math.min(a.pc, preco) * 0.9;
        const maximo = Math.max(a.pv, preco) * 1.06;
        const pos = (v) => Math.min(100, Math.max(0, ((v - minimo) / (maximo - minimo)) * 100));
        const limVermelho = pos(a.pc * (1 + this.vermelho / 100));
        const limVerde = pos(a.pc * (1 + this.verde / 100));
        let estado;
        if (l.abaixoCusto) {
            estado = { classe: 'sim-estado sim-estado_vermelho', icone: 'utility:lock', texto: 'Abaixo do custo: a proposta fica bloqueada até aprovação da Comercial.' };
        } else if (l.markup < this.vermelho) {
            estado = { classe: 'sim-estado sim-estado_vermelho', icone: 'utility:warning', texto: `Margem abaixo de ${this.vermelho}%: requer aprovação da Comercial.` };
        } else if (l.desconto > LIMITE_DESCONTO) {
            estado = { classe: 'sim-estado sim-estado_amarelo', icone: 'utility:warning', texto: `Desconto acima de ${LIMITE_DESCONTO}% sobre o PVP: requer aprovação.` };
        } else if (l.markup < this.verde) {
            estado = { classe: 'sim-estado sim-estado_amarelo', icone: 'utility:info', texto: `Margem entre ${this.vermelho}% e ${this.verde}%: atenção, mas sem aprovação.` };
        } else {
            estado = { classe: 'sim-estado sim-estado_verde', icone: 'utility:success', texto: 'Dentro dos limites: aprovação automática.' };
        }
        return {
            ...a,
            precoInput: preco.toFixed(2),
            pcTexto: eur(a.pc),
            pvTexto: eur(a.pv),
            precoComIva: eur(preco * (1 + a.iva / 100)),
            ivaTexto: `${a.iva}%`,
            markupTexto: pct(l.markup),
            descontoTexto: pct(l.desconto),
            semaforoClasse: `sim-valor txt_${l.semaforo}`,
            pillClasse: `semaforo semaforo_${l.semaforo}`,
            temSubstituto: !!a.substituto,
            temObs: !!a.obs,
            estado,
            zonaVermelha: `width: ${r1(limVermelho)}%`,
            zonaAmarela: `left: ${r1(limVermelho)}%; width: ${r1(Math.max(0, limVerde - limVermelho))}%`,
            zonaVerde: `left: ${r1(limVerde)}%; width: ${r1(Math.max(0, 100 - limVerde))}%`,
            marcadorPreco: `transform: translateX(${r1(pos(preco))}%)`,
            marcadorCusto: `left: ${r1(pos(a.pc))}%`,
            marcadorPvp: `left: ${r1(pos(a.pv))}%`,
            marcadorClasse: `regua-preco regua-preco_${l.semaforo}`
        };
    }

    handlePesquisaArtigo(event) {
        this.artigoPesquisa = event.target.value || '';
    }

    handleSelecionarArtigo(event) {
        const sap = event.currentTarget.dataset.sap;
        const a = CATALOGO.find((x) => x.sap === sap);
        this.artigoSelecionado = sap;
        this.precoSimulado = null;
        this.precoCampo = a ? a.pv.toFixed(2) : '';
    }

    get semArtigo() {
        return !this.artigoSelecionado;
    }

    handlePrecoArtigo(event) {
        const v = parseFloat(String(event.target.value).replace(',', '.'));
        this.precoSimulado = Number.isFinite(v) && v > 0 ? v : null;
    }

    handlePrecoRapido(event) {
        const a = CATALOGO.find((x) => x.sap === this.artigoSelecionado);
        if (!a) return;
        const id = event.currentTarget.dataset.id;
        let preco = a.pv;
        if (id === 'custo') preco = a.pc;
        else if (id !== 'pv') preco = a.pv * (1 - Number(id) / 100);
        this.precoSimulado = Math.round(preco * 100) / 100;
        this.precoCampo = this.precoSimulado.toFixed(2);
    }

    handleAdicionarArtigo() {
        const sim = this.artigoSim;
        if (!sim) return;
        const destino = this.propostas
            .filter((p) => p.estado === 'Rascunho')
            .sort((a, b) => b.ordem - a.ordem)[0];
        const alvo = destino ? destino.numero : 'nova proposta';
        this.toast('Artigo adicionado', `${sim.nome} a ${eur(Number(sim.precoInput))} · ${alvo}`, 'success');
        this.registar('utility:cart', 'envio', `Adicionou ${sim.sap} à ${alvo} a ${eur(Number(sim.precoInput))}`);
        this.fecharModal();
    }
}
