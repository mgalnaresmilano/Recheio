import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { encodeDefaultFieldValues } from 'lightning/pageReferenceUtils';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import obter from '@salesforce/apex/RecheioConta360Controller.obter';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import {
    euro, euroCurto, euroSinal, pct, pctSinal, numero, data, dataCurta, mesCurto, mesAno, hora, relativo, mensagemErro
} from 'c/recheioFormato';
import { animar, interpolar, reduzirMovimento } from 'c/recheioMovimento';
import { gerador, entre, repartir, soma, paraData, somarDias, diasEntre, isoDia } from 'c/recheioSimulacao';
import { simular, limiar, semaforo, GRUPO } from './simulacao';

const RAIO = 34;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO;
const DURACAO_CONTAGEM = 900;
const SEMANAS = 8;
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const CABECALHO_CALENDARIO = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const ETAPAS = ['Identificação', 'Preparação da proposta', 'Validação de margem', 'Em aprovação', 'Proposta enviada', 'Em negociação'];
const ROTULOS_ETAPA = ['Identificação', 'Preparação', 'Validação', 'Aprovação', 'Enviada', 'Negociação'];
const METRICAS = [
    { id: 'fat', rotulo: 'Faturação' },
    { id: 'margem', rotulo: 'Margem' },
    { id: 'markup', rotulo: 'Markup' }
];
const COLUNAS_FAMILIA = [
    { campo: 'nome', rotulo: 'Família', num: false },
    { campo: 'peso', rotulo: 'Peso', num: false },
    { campo: 'faturacao', rotulo: 'Faturação', num: true },
    { campo: 'markup', rotulo: 'Markup', num: true }
];
const ABC = {
    A: 'Classe A: top 20 % da faturação do território',
    B: 'Classe B: os 30 % seguintes da faturação do território',
    C: 'Classe C: restantes clientes do território'
};
const RISCO = { Baixo: 1, Médio: 2, Alto: 3 };
const ESTADO_MARKUP = { verde: 'No objetivo', amarelo: 'Abaixo do objetivo', vermelho: 'Abaixo do mínimo', cinza: 'Sem dados' };
const ESCALA_MARKUP = 30;
const PAINEIS = {
    fat: 'Faturação dos últimos 12 meses',
    obj: 'Objetivo anual',
    mk: 'Markup médio',
    compra: 'Compras do cliente',
    cred: 'Crédito e faturas em aberto'
};

function decimal(v, casas = 1) {
    return Number(v).toLocaleString('pt-PT', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

function textoDias(dias) {
    if (dias === null || dias === undefined) {
        return '—';
    }
    if (dias === 0) {
        return 'Hoje';
    }
    return `Há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

function sparkline(valores) {
    const vs = (valores || []).map(Number).filter((v) => Number.isFinite(v));
    if (vs.length < 2) {
        return null;
    }
    const max = Math.max(...vs);
    const min = Math.min(...vs);
    const r = max - min || 1;
    const pts = vs
        .map((v, i) => `${((i / (vs.length - 1)) * 100).toFixed(1)},${(25 - ((v - min) / r) * 21).toFixed(1)}`)
        .join(' ');
    return { linha: pts, area: `0,28 ${pts} 100,28` };
}

function papelDe(cargo) {
    const c = String(cargo || '');
    if (/compras/i.test(c)) {
        return 'Decide o Cardex';
    }
    if (/s[óo]cio|gerente|administra/i.test(c)) {
        return 'Aprova';
    }
    if (/financ/i.test(c)) {
        return 'Pagamentos';
    }
    if (/cozinha|chef/i.test(c)) {
        return 'Utilizador';
    }
    return 'Contacto';
}

function bala(markup, lim) {
    return {
        zonaV: `width:${(lim.vermelho / ESCALA_MARKUP) * 100}%`,
        zonaA: `width:${((lim.verde - lim.vermelho) / ESCALA_MARKUP) * 100}%`,
        zonaG: `width:${((ESCALA_MARKUP - lim.verde) / ESCALA_MARKUP) * 100}%`,
        marca: `left:${Math.min(100, Math.max(0, ((markup || 0) / ESCALA_MARKUP) * 100))}%`
    };
}

export default class RecheioConta360 extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    dados;
    erro;
    resultado;
    sim;

    unidade = GRUPO;
    kpiAtivo = null;
    metrica = 'fat';
    comparar = false;
    mesSel = null;
    ordem = 'faturacao';
    ordemDesc = true;
    familiaAberta = null;
    ausenteAberta = null;
    contactoAberto = null;
    talaoSel = null;
    progresso = 1;
    valoresDe = null;
    aAtualizar = false;
    horaAtualizacao = '';
    cartaoCopiado = false;
    pulsar = null;

    _cancelar;
    _timeouts = [];

    @wire(obter, { accountId: '$recordId' })
    carregar(res) {
        this.resultado = res;
        if (res.data) {
            const antes = this.dados ? this.alvos() : null;
            this.dados = res.data;
            this.sim = simular(res.data);
            this.erro = undefined;
            if (!this.sim.vistas[this.unidade]) {
                this.unidade = GRUPO;
            }
            this.horaAtualizacao = hora(new Date());
            this.animarDesde(antes || this.zeros());
        } else if (res.error) {
            this.erro = mensagemErro(res.error);
            this.dados = undefined;
        }
    }

    // O agente lateral dispara um RefreshEvent depois de cada ação.
    connectedCallback() {
        this._refresco = registerRefreshHandler(this, () => this.atualizar().then(() => true));
    }

    disconnectedCallback() {
        unregisterRefreshHandler(this._refresco);
        if (this._cancelar) {
            this._cancelar();
        }
        this._timeouts.forEach((t) => clearTimeout(t));
    }

    depois(ms, fn) {
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._timeouts.push(setTimeout(fn, ms));
    }

    esperar(ms) {
        return new Promise((resolve) => {
            this.depois(ms, resolve);
        });
    }

    toast(title, message, variant = 'success') {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    atualizar() {
        this.aAtualizar = true;
        return Promise.all([refreshApex(this.resultado), this.esperar(reduzirMovimento() ? 0 : 700)]).finally(() => {
            this.aAtualizar = false;
            this.horaAtualizacao = hora(new Date());
        });
    }

    get classeAtualizar() {
        return this.aAtualizar ? 'rch-botao-icone rch-botao-icone--a-rodar' : 'rch-botao-icone';
    }

    // ---------- contagens animadas ----------
    alvos() {
        const v = this.vista;
        const f = this.ficha;
        const c = this.dados ? this.dados.cardex : null;
        return {
            fat: v ? v.fat12m || 0 : 0,
            cumprimento: v ? v.cumprimento || 0 : 0,
            markup: v ? v.markup || 0 : 0,
            credito: f.creditoDisponivel || 0,
            creditoPct: f.creditoPct || 0,
            cardex: c && c.diasParaFim !== null && c.diasParaFim !== undefined ? Math.max(0, c.diasParaFim) : 0
        };
    }

    zeros() {
        const z = this.alvos();
        Object.keys(z).forEach((k) => {
            z[k] = 0;
        });
        return z;
    }

    get animados() {
        const alvo = this.alvos();
        if (this.progresso >= 1 || !this.valoresDe) {
            return alvo;
        }
        const out = {};
        Object.keys(alvo).forEach((k) => {
            out[k] = interpolar(this.valoresDe[k], alvo[k], this.progresso);
        });
        return out;
    }

    animarDesde(de) {
        if (this._cancelar) {
            this._cancelar();
        }
        this.valoresDe = de;
        this.progresso = 0;
        this._cancelar = animar(DURACAO_CONTAGEM, (e) => {
            this.progresso = e;
        });
    }

    // ---------- estado base ----------
    get carregando() {
        return !this.dados && !this.erro;
    }

    get ficha() {
        return this.dados ? this.dados.ficha : {};
    }

    get vista() {
        if (!this.sim) {
            return null;
        }
        return this.sim.vistas[this.unidade] || this.sim.vistas[GRUPO];
    }

    get eUnidade() {
        return this.unidade !== GRUPO && !!this.sim && !!this.sim.vistas[this.unidade];
    }

    get unidadeAtual() {
        return this.eUnidade ? this.sim.unidades.find((u) => u.id === this.unidade) : null;
    }

    get subtitulo() {
        const f = this.ficha;
        return [f.segmento, f.canal, f.loja ? `Loja ${f.loja}` : null, f.cidade].filter(Boolean).join(' · ');
    }

    get eGrupo() {
        return this.ficha.restaurantes && this.ficha.restaurantes.length > 0;
    }

    get temPai() {
        return !!this.ficha.grupoId;
    }

    get textoFiltro() {
        const u = this.unidadeAtual;
        if (u) {
            return `A ver ${u.nome}: ${pct(u.peso * 100, 0)} da faturação do grupo. O Cardex, o crédito e os contactos são do grupo.`;
        }
        const n = this.ficha.restaurantes.length;
        return `Grupo com ${n} ${n === 1 ? 'restaurante' : 'restaurantes'}. Os números somam o grupo e os seus restaurantes: escolha um para o ver à parte.`;
    }

    get filtroUnidades() {
        if (!this.sim || !this.sim.unidades.length) {
            return [];
        }
        const todas = [
            { id: GRUPO, rotulo: 'Todo o grupo', det: '' },
            ...this.sim.unidades.map((u) => ({ id: u.id, rotulo: u.curto, det: pct(u.peso * 100, 0) }))
        ];
        return todas.map((o) => ({
            ...o,
            classe: o.id === this.unidade ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op',
            pressionado: o.id === this.unidade ? 'true' : 'false'
        }));
    }

    escolherUnidade(event) {
        const id = event.currentTarget.dataset.id;
        if (id === this.unidade) {
            return;
        }
        const antes = this.alvos();
        this.unidade = id;
        this.mesSel = null;
        this.familiaAberta = null;
        this.talaoSel = null;
        this.animarDesde(antes);
    }

    // ---------- cabeçalho ----------
    get chips() {
        const f = this.ficha;
        const out = [];
        if (f.estado) {
            const anos = f.clienteDesde && this.sim ? Math.floor(diasEntre(f.clienteDesde, this.sim.hoje) / 365.25) : null;
            out.push({
                id: 'estado',
                texto: f.estado,
                aoVivo: f.estado === 'Ativo',
                dica: f.clienteDesde ? `Cliente desde ${data(f.clienteDesde)}${anos ? ` · ${anos} anos` : ''}. Clique para ver a relação comercial.` : 'Estado do cliente'
            });
        }
        if (f.abc) {
            out.push({
                id: 'abc',
                texto: `Cliente ${f.abc}`,
                dica: `${ABC[f.abc] || 'Classificação ABC'}${f.territorio ? ` ${f.territorio}` : ''}.`
            });
        }
        if (f.cartao) {
            out.push({
                id: 'cartao',
                texto: this.cartaoCopiado ? 'Número copiado' : `Cartão ${f.cartao}`,
                icone: this.cartaoCopiado ? 'utility:check' : 'utility:copy',
                dica: 'Cartão de cliente Recheio. Clique para copiar o número.'
            });
        }
        return out;
    }

    clicarChip(event) {
        const id = event.currentTarget.dataset.id;
        if (id === 'cartao') {
            this.copiar(this.ficha.cartao, 'Número do cartão copiado').then((ok) => {
                if (ok) {
                    this.cartaoCopiado = true;
                    this.depois(1800, () => {
                        this.cartaoCopiado = false;
                    });
                }
            });
        } else {
            this.irPara('relacao');
        }
    }

    // ---------- KPIs ----------
    get kpis() {
        const v = this.vista;
        if (!v) {
            return [];
        }
        const f = this.ficha;
        const a = this.animados;
        const varNeg = v.variacao !== null && v.variacao !== undefined && v.variacao < 0;
        const cumpr = v.cumprimento;
        const dias = v.diasSemComprar;
        const temCredito = f.limiteCredito !== null && f.limiteCredito !== undefined;
        const alertaObj = cumpr !== null && cumpr !== undefined && cumpr < 85;
        const perigoCredito = f.creditoPct !== null && f.creditoPct !== undefined && f.creditoPct > 85;
        const lista = [
            {
                id: 'fat',
                icone: 'utility:money',
                rotulo: 'Faturação 12 meses',
                valor: euroCurto(a.fat),
                det: v.variacao !== null && v.variacao !== undefined ? `${pctSinal(v.variacao)} vs ano anterior` : 'Sem histórico',
                detClasse: varNeg ? 'rch-kpi__det rch-neg' : 'rch-kpi__det rch-pos',
                tom: varNeg ? 'alerta' : '',
                spark: sparkline(v.meses.map((m) => m.faturacao))
            },
            {
                id: 'obj',
                icone: 'utility:target',
                rotulo: 'Objetivo anual',
                valor: cumpr !== null && cumpr !== undefined ? pct(a.cumprimento, 0) : '—',
                det: v.objetivo ? `de ${euroCurto(v.objetivo)}` : 'Sem objetivo definido',
                tom: alertaObj ? 'alerta' : '',
                barra: cumpr !== null && cumpr !== undefined,
                barraEstilo: `width:${Math.min(100, a.cumprimento || 0)}%`,
                barraClasse: alertaObj ? 'rch-barra-prog__valor rch-barra-prog__valor--alerta' : 'rch-barra-prog__valor'
            },
            {
                id: 'mk',
                icone: 'utility:trending',
                rotulo: 'Markup médio',
                valor: pct(a.markup),
                det: 'Sobre custo, últimos 12 meses',
                spark: sparkline(v.meses.map((m) => m.markup))
            },
            {
                id: 'compra',
                icone: 'utility:cart',
                rotulo: 'Última compra',
                valor: textoDias(dias),
                det: v.ultimaCompra ? data(v.ultimaCompra) : 'Sem compras',
                detClasse: dias !== null && dias !== undefined && dias > 21 ? 'rch-kpi__det rch-neg' : 'rch-kpi__det',
                tom: dias !== null && dias !== undefined && dias > 21 ? 'perigo' : '',
                pontos: this.pontosCompra
            },
            {
                id: 'cred',
                icone: 'utility:currency',
                rotulo: this.eUnidade ? 'Crédito do grupo' : 'Crédito disponível',
                valor: temCredito ? euroCurto(a.credito) : '—',
                det: temCredito ? `Limite ${euroCurto(f.limiteCredito)} · ${f.condicaoPagamento || 'sem condição'}` : 'Pronto pagamento',
                tom: perigoCredito ? 'perigo' : '',
                barra: f.creditoPct !== null && f.creditoPct !== undefined,
                barraEstilo: `width:${Math.min(100, a.creditoPct || 0)}%`,
                barraClasse: perigoCredito ? 'rch-barra-prog__valor rch-barra-prog__valor--perigo' : 'rch-barra-prog__valor'
            }
        ];
        return lista.map((k, i) => {
            const ativo = this.kpiAtivo === k.id;
            let classe = 'rch-kpi kpi rch-clicavel rch-elevar rch-entrada';
            if (k.tom) {
                classe += ` rch-kpi--${k.tom}`;
            }
            if (ativo) {
                classe += ' kpi--ativo';
            }
            return {
                ...k,
                classe,
                detClasse: k.detClasse || 'rch-kpi__det',
                expandido: ativo ? 'true' : 'false',
                estilo: `animation-delay:${i * 60}ms`,
                mais: ativo ? 'Fechar detalhe' : 'Ver detalhe',
                iconeMais: ativo ? 'utility:chevronup' : 'utility:chevrondown'
            };
        });
    }

    get pontosCompra() {
        if (!this.sim) {
            return null;
        }
        const hoje = this.sim.hoje;
        const porDia = {};
        this.taloesVista.forEach((t) => {
            porDia[t.iso] = (porDia[t.iso] || 0) + t.valor;
        });
        const max = Math.max(1, ...Object.values(porDia));
        const out = [];
        for (let i = 27; i >= 0; i--) {
            const iso = isoDia(somarDias(hoje, -i));
            const v = porDia[iso] || 0;
            out.push({
                id: iso,
                classe: v ? 'ponto ponto--compra' : 'ponto',
                estilo: `height:${v ? Math.max(35, (v / max) * 100) : 18}%`
            });
        }
        return out;
    }

    abrirKpi(event) {
        const id = event.currentTarget.dataset.id;
        this.kpiAtivo = this.kpiAtivo === id ? null : id;
        this.talaoSel = null;
    }

    fecharKpi() {
        this.kpiAtivo = null;
    }

    teclaDetalhe(event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            const id = this.kpiAtivo;
            this.fecharKpi();
            const kpi = this.template.querySelector(`.kpi[data-id="${id}"]`);
            if (kpi) {
                kpi.focus();
            }
        }
    }

    // ---------- painel de detalhe do KPI ----------
    get detalhe() {
        if (!this.kpiAtivo || !this.vista) {
            return null;
        }
        const id = this.kpiAtivo;
        const v = this.vista;
        const f = this.ficha;
        const quem = this.unidadeAtual ? this.unidadeAtual.nome : f.nome;
        const subs = {
            fat: `${this.periodoMeses} · ${quem}`,
            obj: v.objetivo ? `Acumulado do ano face ao objetivo de ${euro(v.objetivo)} · ${quem}` : 'Sem objetivo anual definido',
            mk: `Markup sobre custo por mês e por família, com os limiares da política de margem (${f.canal || 'Cash & Carry'})`,
            compra: `Talões das últimas ${SEMANAS} semanas${f.loja ? ` na loja ${f.loja}` : ''} · ${quem}`,
            cred: f.limiteCredito !== null && f.limiteCredito !== undefined
                ? `Limite de ${euro(f.limiteCredito)} · condição ${f.condicaoPagamento || 'por definir'}${this.eUnidade ? ' · crédito do grupo' : ''}`
                : 'Cliente a pronto pagamento'
        };
        return {
            titulo: PAINEIS[id],
            sub: subs[id],
            eFat: id === 'fat',
            eObj: id === 'obj',
            eMk: id === 'mk',
            eCompra: id === 'compra',
            eCred: id === 'cred'
        };
    }

    get detFat() {
        const v = this.vista;
        const anterior = soma(v.anterior);
        const dif = v.fat12m - anterior;
        const media = v.fat12m / (v.meses.length || 1);
        let melhor = 0;
        v.meses.forEach((m, i) => {
            if (m.faturacao > v.meses[melhor].faturacao) {
                melhor = i;
            }
        });
        const yoy = [...v.yoy].sort((a, b) => a.delta - b.delta);
        const maxDelta = Math.max(1, ...yoy.map((y) => Math.abs(y.delta)));
        return {
            stats: [
                { id: 'a', rotulo: 'Últimos 12 meses', valor: euro(v.fat12m), det: this.periodoMeses, classe: 'rch-stat' },
                { id: 'b', rotulo: 'Ano anterior', valor: euro(anterior), det: 'mesmo período', classe: 'rch-stat' },
                {
                    id: 'c',
                    rotulo: 'Diferença',
                    valor: euroSinal(dif),
                    det: `${pctSinal(v.variacao)} face ao ano anterior`,
                    classe: dif < 0 ? 'rch-stat rch-stat--neg' : 'rch-stat rch-stat--pos'
                },
                {
                    id: 'd',
                    rotulo: 'Média mensal',
                    valor: euro(media),
                    det: v.meses.length ? `Melhor mês: ${mesAno(v.meses[melhor].mes)}` : '',
                    classe: 'rch-stat'
                }
            ],
            serie: v.meses.map((m, i) => ({
                rotulo: mesCurto(m.mes),
                valor: m.faturacao,
                comparacao: v.anterior[i],
                detalhe: mesAno(m.mes),
                linhas: [
                    { id: 'a', rotulo: 'Este período', valor: euro(m.faturacao) },
                    { id: 'b', rotulo: 'Ano anterior', valor: euro(v.anterior[i]) },
                    { id: 'c', rotulo: 'Variação', valor: v.anterior[i] ? pctSinal((m.faturacao / v.anterior[i] - 1) * 100) : '—' }
                ]
            })),
            explicacao: yoy.map((y) => ({
                id: y.nome,
                nome: y.nome,
                deltaTexto: euroSinal(y.delta),
                pctTexto: pctSinal(y.deltaPct),
                classeValor: y.delta < 0 ? 'yoy__valor rch-neg' : 'yoy__valor rch-pos',
                estiloNeg: `width:${y.delta < 0 ? (Math.abs(y.delta) / maxDelta) * 100 : 0}%`,
                estiloPos: `width:${y.delta > 0 ? (y.delta / maxDelta) * 100 : 0}%`,
                dica: `${y.nome}: ${euro(y.anterior)} no ano anterior → ${euroSinal(y.delta)} (${pctSinal(y.deltaPct)})`
            }))
        };
    }

    get detObj() {
        const v = this.vista;
        if (!v.objetivo || !v.meses.length) {
            return { semObjetivo: true };
        }
        const ultimo = paraData(v.meses[v.meses.length - 1].mes);
        const ano = ultimo.getFullYear();
        const doAno = v.meses.filter((m) => paraData(m.mes).getFullYear() === ano);
        let acum = 0;
        const serie = doAno.map((m) => {
            acum += m.faturacao;
            const n = paraData(m.mes).getMonth() + 1;
            const ritmo = (v.objetivo * n) / 12;
            return {
                rotulo: mesCurto(m.mes),
                valor: acum,
                comparacao: ritmo,
                detalhe: `${mesAno(m.mes)} · acumulado`,
                linhas: [
                    { id: 'a', rotulo: 'Acumulado', valor: euro(acum) },
                    { id: 'b', rotulo: 'Objetivo acumulado', valor: euro(ritmo) },
                    { id: 'c', rotulo: 'Desvio', valor: euroSinal(acum - ritmo) }
                ]
            };
        });
        const feitos = ultimo.getMonth() + 1;
        const restantes = 12 - feitos;
        const recentes = v.meses.slice(-3);
        const mediaRecente = soma(recentes, (m) => m.faturacao) / (recentes.length || 1);
        const previsao = acum + mediaRecente * restantes;
        const falta = Math.max(0, v.objetivo - acum);
        const ritmoAtual = (v.objetivo * feitos) / 12;
        const pctPrevisao = (previsao / v.objetivo) * 100;
        let nota = `Objetivo de ${ano} cumprido: ${euroSinal(acum - v.objetivo)} acima.`;
        let notaClasse = 'nota-det nota-det--ok';
        if (falta > 0 && restantes > 0) {
            const porMes = falta / restantes;
            nota = `Para cumprir o objetivo faltam ${euro(falta)}: ${euro(porMes)} por mês até dezembro, ${decimal(porMes / (mediaRecente || 1))}× a média dos últimos 3 meses.`;
            notaClasse = pctPrevisao < 95 ? 'nota-det nota-det--alerta' : 'nota-det';
        } else if (falta > 0) {
            nota = `O ano fechou ${euro(falta)} abaixo do objetivo.`;
            notaClasse = 'nota-det nota-det--alerta';
        }
        return {
            stats: [
                { id: 'a', rotulo: 'Objetivo anual', valor: euro(v.objetivo), det: String(ano), classe: 'rch-stat' },
                {
                    id: 'b',
                    rotulo: `Acumulado ${ano}`,
                    valor: euro(acum),
                    det: `${pct((acum / v.objetivo) * 100, 0)} do objetivo · jan–${mesCurto(ultimo)}`,
                    classe: 'rch-stat'
                },
                {
                    id: 'c',
                    rotulo: 'Desvio face ao ritmo',
                    valor: euroSinal(acum - ritmoAtual),
                    det: `ritmo esperado ${euroCurto(ritmoAtual)}`,
                    classe: acum < ritmoAtual ? 'rch-stat rch-stat--neg' : 'rch-stat rch-stat--pos'
                },
                {
                    id: 'd',
                    rotulo: 'Previsão de fecho',
                    valor: euro(previsao),
                    det: `${pct(pctPrevisao, 0)} do objetivo, ao ritmo dos últimos 3 meses`,
                    classe: pctPrevisao < 95 ? 'rch-stat rch-stat--alerta' : 'rch-stat rch-stat--pos'
                }
            ],
            serie,
            referencia: { valor: v.objetivo, rotulo: 'Objetivo' },
            nota,
            notaClasse
        };
    }

    get detMk() {
        const v = this.vista;
        const canal = this.ficha.canal;
        const padrao = limiar(canal, null);
        const comMk = v.meses.filter((m) => m.markup !== null && m.markup !== undefined);
        let melhor = null;
        let pior = null;
        comMk.forEach((m) => {
            if (!melhor || m.markup > melhor.markup) {
                melhor = m;
            }
            if (!pior || m.markup < pior.markup) {
                pior = m;
            }
        });
        const familias = v.familias
            .map((fam) => {
                const l = limiar(canal, fam.nome);
                const s = semaforo(fam.markup, l);
                return {
                    id: fam.nome,
                    nome: fam.nome,
                    folga: (fam.markup || 0) - l.verde,
                    markupTexto: pct(fam.markup),
                    limTexto: `mín. ${l.vermelho} % · obj. ${l.verde} %`,
                    chip: `rch-chip rch-chip--${s}`,
                    estadoTexto: ESTADO_MARKUP[s],
                    abaixo: s !== 'verde',
                    ...bala(fam.markup, l)
                };
            })
            .sort((a, b) => a.folga - b.folga);
        const abaixo = familias.filter((x) => x.abaixo).length;
        return {
            stats: [
                { id: 'a', rotulo: 'Markup 12 meses', valor: pct(v.markup), det: `objetivo ${padrao.verde} % · mínimo ${padrao.vermelho} %`, classe: 'rch-stat' },
                { id: 'b', rotulo: 'Melhor mês', valor: melhor ? pct(melhor.markup) : '—', det: melhor ? mesAno(melhor.mes) : '', classe: 'rch-stat rch-stat--pos' },
                { id: 'c', rotulo: 'Mês mais fraco', valor: pior ? pct(pior.markup) : '—', det: pior ? mesAno(pior.mes) : '', classe: 'rch-stat' },
                {
                    id: 'd',
                    rotulo: 'Famílias abaixo do objetivo',
                    valor: `${numero(abaixo)} de ${numero(familias.length)}`,
                    det: abaixo ? 'clique numa família para ver os artigos' : 'todas no objetivo',
                    classe: abaixo ? 'rch-stat rch-stat--alerta' : 'rch-stat rch-stat--pos'
                }
            ],
            serie: comMk.map((m) => ({
                rotulo: mesCurto(m.mes),
                valor: m.markup,
                detalhe: mesAno(m.mes),
                linhas: [
                    { id: 'a', rotulo: 'Markup', valor: pct(m.markup) },
                    { id: 'b', rotulo: 'Faturação', valor: euro(m.faturacao) },
                    { id: 'c', rotulo: 'Margem bruta', valor: euro(m.faturacao - m.custo) }
                ]
            })),
            referencias: [
                { valor: padrao.vermelho, rotulo: 'Mínimo', tom: 'vermelho' },
                { valor: padrao.verde, rotulo: 'Objetivo', tom: 'verde' }
            ],
            familias
        };
    }

    get taloesVista() {
        if (!this.sim) {
            return [];
        }
        const l = this.sim.taloes;
        return this.eUnidade ? l.filter((t) => t.unidadeId === this.unidade) : l;
    }

    get talaoSelecionadoId() {
        const l = this.taloesVista;
        if (!l.length) {
            return null;
        }
        return this.talaoSel && l.some((t) => t.id === this.talaoSel) ? this.talaoSel : l[l.length - 1].id;
    }

    get detCompra() {
        const lista = this.taloesVista;
        if (!lista.length) {
            return { semCompras: true };
        }
        const hoje = this.sim.hoje;
        const ultimo = lista[lista.length - 1];
        const intervalos = lista.slice(1).map((t, i) => diasEntre(lista[i].data, t.data));
        const intervalo = intervalos.length ? soma(intervalos) / intervalos.length : null;
        const medio = soma(lista, (t) => t.valor) / lista.length;
        const artigos = soma(lista, (t) => t.artigos) / lista.length;
        const ult30 = lista.filter((t) => diasEntre(t.data, hoje) <= 30);
        return {
            stats: [
                {
                    id: 'a',
                    rotulo: 'Última compra',
                    valor: data(ultimo.data),
                    det: `${DIAS_SEMANA[ultimo.data.getDay()]} · ${ultimo.hora}${ultimo.unidade ? ` · ${ultimo.unidade}` : ''}`,
                    classe: 'rch-stat'
                },
                {
                    id: 'b',
                    rotulo: 'Compras em 30 dias',
                    valor: numero(ult30.length),
                    det: `${euroCurto(soma(ult30, (t) => t.valor))} · ${numero(lista.length)} em ${SEMANAS} semanas`,
                    classe: 'rch-stat'
                },
                {
                    id: 'c',
                    rotulo: 'Frequência',
                    valor: intervalo ? `cada ${decimal(intervalo)} dias` : '—',
                    det: 'sobretudo à terça e à sexta',
                    classe: 'rch-stat'
                },
                { id: 'd', rotulo: 'Talão médio', valor: euro(medio), det: `${numero(artigos)} artigos por compra`, classe: 'rch-stat' }
            ],
            cabecalho: CABECALHO_CALENDARIO.map((d, i) => ({ id: `c${i}`, texto: d })),
            semanas: this.calendario,
            taloes: this.ultimosTaloes,
            talao: this.talaoDetalhe
        };
    }

    get calendario() {
        const hoje = this.sim.hoje;
        const isoHoje = isoDia(hoje);
        const porDia = {};
        this.taloesVista.forEach((t) => {
            (porDia[t.iso] = porDia[t.iso] || []).push(t);
        });
        const max = Math.max(1, ...Object.values(porDia).map((ts) => soma(ts, (t) => t.valor)));
        const sel = this.talaoSelecionadoId;
        const dow = (hoje.getDay() + 6) % 7;
        const inicio = somarDias(hoje, -dow - 7 * (SEMANAS - 1));
        const semanas = [];
        for (let s = 0; s < SEMANAS; s++) {
            const dias = [];
            for (let d = 0; d < 7; d++) {
                const dia = somarDias(inicio, s * 7 + d);
                const iso = isoDia(dia);
                const ts = porDia[iso] || [];
                const valor = soma(ts, (t) => t.valor);
                const nivel = valor ? Math.min(4, Math.max(1, Math.ceil((valor / max) * 4))) : 0;
                let classe = `cal__dia rch-dica cal__dia--n${nivel}`;
                if (iso === isoHoje) {
                    classe += ' cal__dia--hoje';
                }
                if (iso > isoHoje) {
                    classe += ' cal__dia--futuro';
                }
                if (ts.some((t) => t.id === sel)) {
                    classe += ' cal__dia--sel';
                }
                if (d >= 4) {
                    classe += ' rch-dica--dir';
                }
                const quando = `${DIAS_SEMANA[dia.getDay()]}, ${dataCurta(dia)}`;
                dias.push({
                    id: iso,
                    classe,
                    talaoId: ts.length ? ts[ts.length - 1].id : '',
                    dica: ts.length
                        ? `${quando} · ${euro(valor)} · ${numero(soma(ts, (t) => t.artigos))} artigos`
                        : `${quando} · ${iso > isoHoje ? 'por vir' : 'sem compras'}`
                });
            }
            semanas.push({ id: `s${s}`, dias });
        }
        return semanas;
    }

    get ultimosTaloes() {
        const sel = this.talaoSelecionadoId;
        return this.taloesVista
            .slice(-6)
            .reverse()
            .map((t) => ({
                id: t.id,
                quando: `${DIAS_CURTOS[t.data.getDay()]} ${dataCurta(t.data)}`,
                hora: t.hora,
                onde: t.unidade || (this.ficha.loja ? `Loja ${this.ficha.loja}` : ''),
                artigos: `${numero(t.artigos)} art.`,
                valor: euro(t.valor),
                pagamento: t.pagamento,
                classe: t.id === sel ? 'talao-l rch-linha-int talao-l--sel' : 'talao-l rch-linha-int'
            }));
    }

    get talaoDetalhe() {
        const t = this.taloesVista.find((x) => x.id === this.talaoSelecionadoId);
        if (!t) {
            return null;
        }
        const rnd = gerador(`${this.recordId}-${t.id}`);
        const fams = this.vista.familias.slice(0, 6);
        const valores = repartir(t.valor, fams.map((f) => (f.peso || 1) * entre(rnd, 0.55, 1.45)));
        const linhas = fams.map((f, i) => ({ nome: f.nome, valor: valores[i] })).sort((a, b) => b.valor - a.valor);
        const topo = linhas.slice(0, 4);
        const resto = soma(linhas.slice(4), (l) => l.valor);
        if (resto > 0) {
            topo.push({ nome: 'Outras famílias', valor: resto });
        }
        return {
            numero: t.numero,
            quando: `${DIAS_SEMANA[t.data.getDay()]}, ${data(t.data)} · ${t.hora}`,
            onde: [this.ficha.loja ? `Loja ${this.ficha.loja}` : null, t.unidade].filter(Boolean).join(' · '),
            artigos: `${numero(t.artigos)} artigos`,
            valor: euro(t.valor),
            pagamento: t.pagamento,
            linhas: topo.map((l, i) => ({
                id: `l${i}`,
                nome: l.nome,
                valor: euro(l.valor),
                estilo: `width:${(l.valor / t.valor) * 100}%`
            }))
        };
    }

    selecionarTalao(event) {
        const id = event.currentTarget.dataset.id;
        if (id) {
            this.talaoSel = id;
        }
    }

    get detCred() {
        const f = this.ficha;
        if (f.limiteCredito === null || f.limiteCredito === undefined) {
            return { semCredito: true };
        }
        const uso = f.creditoPct || 0;
        let tom = 'verde';
        if (uso > 85) {
            tom = 'vermelho';
        } else if (uso > 70) {
            tom = 'amarelo';
        }
        const faturas = this.sim.faturas.map((x) => {
            let estado = `A vencer · ${x.dias} dias`;
            let chip = 'rch-chip rch-chip--verde';
            if (x.dias < 0) {
                estado = `Vencida há ${-x.dias} dias`;
                chip = 'rch-chip rch-chip--vermelho';
            } else if (x.dias === 0) {
                estado = 'Vence hoje';
                chip = 'rch-chip rch-chip--amarelo';
            } else if (x.dias <= 7) {
                estado = `Vence em ${x.dias} ${x.dias === 1 ? 'dia' : 'dias'}`;
                chip = 'rch-chip rch-chip--amarelo';
            }
            return {
                id: x.id,
                numero: x.numero,
                emissao: dataCurta(x.emissao),
                vencimento: data(x.vencimento),
                estado,
                chip,
                valor: euro(x.valor)
            };
        });
        const proximas = this.sim.faturas.filter((x) => x.dias >= 0 && x.dias <= 7);
        return {
            anel: {
                dash: CIRCUNFERENCIA.toFixed(1),
                offset: (CIRCUNFERENCIA * (1 - Math.min(100, uso) / 100)).toFixed(1),
                classe: `anel__valor anel__valor--${tom}`,
                texto: pct(uso, 0)
            },
            stats: [
                { id: 'a', rotulo: 'Limite', valor: euro(f.limiteCredito), det: f.condicaoPagamento || '', classe: 'rch-stat' },
                { id: 'b', rotulo: 'Utilizado', valor: euro(f.creditoUtilizado), det: `${numero(faturas.length)} faturas em aberto`, classe: 'rch-stat' },
                {
                    id: 'c',
                    rotulo: 'Disponível',
                    valor: euro(f.creditoDisponivel),
                    det: `${pct(100 - uso, 0)} do limite`,
                    classe: tom === 'verde' ? 'rch-stat rch-stat--pos' : 'rch-stat rch-stat--alerta'
                },
                {
                    id: 'd',
                    rotulo: 'Prazo médio de pagamento',
                    valor: this.sim.prazoMedioPagamento ? `${this.sim.prazoMedioPagamento} dias` : '—',
                    det: 'sem incidentes nos últimos 12 meses',
                    classe: 'rch-stat'
                }
            ],
            faturas,
            temFaturas: faturas.length > 0,
            nota: proximas.length
                ? `${numero(proximas.length)} ${proximas.length === 1 ? 'fatura vence' : 'faturas vencem'} nos próximos 7 dias: ${euro(soma(proximas, (x) => x.valor))}.`
                : 'Nenhuma fatura vence nos próximos 7 dias.',
            historico: this.sim.historicoCredito.map((h) => ({
                rotulo: mesCurto(h.mes),
                valor: h.pct,
                detalhe: mesAno(h.mes),
                linhas: [
                    { id: 'a', rotulo: 'Utilização', valor: pct(h.pct, 0) },
                    { id: 'b', rotulo: 'Valor', valor: euro((f.limiteCredito * h.pct) / 100) }
                ]
            })),
            referencias: [{ valor: 85, rotulo: 'Alerta', tom: 'vermelho' }]
        };
    }

    irParaFamilia(event) {
        const nome = event.currentTarget.dataset.nome;
        this.kpiAtivo = null;
        this.mesSel = null;
        this.familiaAberta = nome;
        this.irPara('familias');
    }

    // ---------- gráfico mensal ----------
    get temMeses() {
        return !!this.vista && this.vista.meses.length > 0;
    }

    get periodoMeses() {
        const meses = this.vista ? this.vista.meses : [];
        return meses.length ? `${mesAno(meses[0].mes)} – ${mesAno(meses[meses.length - 1].mes)}` : '';
    }

    get metricas() {
        return METRICAS.map((m) => ({
            ...m,
            classe: m.id === this.metrica ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op',
            pressionado: m.id === this.metrica ? 'true' : 'false'
        }));
    }

    escolherMetrica(event) {
        this.metrica = event.currentTarget.dataset.id;
    }

    alternarComparar() {
        this.comparar = !this.comparar;
    }

    get classeComparar() {
        return this.comparar ? 'rch-interruptor rch-interruptor--ativo' : 'rch-interruptor';
    }

    get compararPressionado() {
        return this.comparar ? 'true' : 'false';
    }

    get tituloGrafico() {
        return { fat: 'Faturação mensal', margem: 'Margem bruta mensal', markup: 'Markup mensal' }[this.metrica];
    }

    get formatoGrafico() {
        return this.metrica === 'markup' ? 'pct' : 'euro';
    }

    get legendaAtual() {
        return this.comparar ? 'Últimos 12 meses' : '';
    }

    get comprasPorMes() {
        return this.vista.meses.map((m) => {
            const d = paraData(m.mes);
            const ano = d.getFullYear();
            const mes = d.getMonth();
            let n = 0;
            for (let dia = 1; dia <= new Date(ano, mes + 1, 0).getDate(); dia++) {
                const dow = new Date(ano, mes, dia).getDay();
                if (dow === 2 || dow === 5) {
                    n += 1;
                }
            }
            return this.unidadeAtual ? Math.max(1, Math.round(n * this.unidadeAtual.peso * 1.4)) : n;
        });
    }

    get serieMeses() {
        const v = this.vista;
        const met = this.metrica;
        const compras = this.comprasPorMes;
        const n = v.meses.length;
        return v.meses.map((m, i) => {
            const margem = m.faturacao - m.custo;
            const ant = v.anterior[i];
            const mkAnt = v.markupAnterior[i];
            const margemAnt = mkAnt !== null && mkAnt !== undefined ? ant * (mkAnt / (100 + mkAnt)) : null;
            let valor = m.faturacao;
            let comparacao = ant;
            if (met === 'margem') {
                valor = margem;
                comparacao = margemAnt;
            } else if (met === 'markup') {
                valor = m.markup;
                comparacao = mkAnt;
            }
            const linhas = [
                { id: 'a', rotulo: 'Faturação', valor: euro(m.faturacao) },
                { id: 'b', rotulo: 'Margem bruta', valor: euro(margem) },
                { id: 'c', rotulo: 'Markup', valor: pct(m.markup) },
                { id: 'd', rotulo: 'Compras', valor: numero(compras[i]) }
            ];
            if (this.comparar) {
                linhas.push({
                    id: 'e',
                    rotulo: 'Ano anterior',
                    valor: met === 'markup' ? pct(mkAnt) : euro(comparacao)
                });
            }
            return {
                rotulo: mesCurto(m.mes),
                valor,
                comparacao: this.comparar ? comparacao : null,
                destaque: i === n - 1,
                detalhe: mesAno(m.mes),
                linhas
            };
        });
    }

    get referenciaGrafico() {
        if (this.metrica === 'markup' || !this.vista) {
            return null;
        }
        const v = this.vista;
        const total = soma(v.meses, (m) => (this.metrica === 'margem' ? m.faturacao - m.custo : m.faturacao));
        return { valor: v.meses.length ? total / v.meses.length : 0, rotulo: 'Média' };
    }

    get referenciasGrafico() {
        if (this.metrica !== 'markup') {
            return [];
        }
        const l = limiar(this.ficha.canal, null);
        return [
            { valor: l.vermelho, rotulo: 'Mínimo', tom: 'vermelho' },
            { valor: l.verde, rotulo: 'Objetivo', tom: 'verde' }
        ];
    }

    selecionarMes(event) {
        this.mesSel = event.detail.indice;
        this.familiaAberta = null;
    }

    limparMes() {
        this.mesSel = null;
    }

    get mesDetalhe() {
        if (this.mesSel === null || this.mesSel === undefined || !this.vista) {
            return null;
        }
        const v = this.vista;
        const i = this.mesSel;
        const m = v.meses[i];
        if (!m) {
            return null;
        }
        const ant = i > 0 ? v.meses[i - 1] : null;
        const total = m.faturacao || 1;
        const cores = {};
        v.familias.forEach((f, j) => {
            cores[f.nome] = j % 10;
        });
        const fams = [...v.mesesFamilias[i]].sort((a, b) => b.faturacao - a.faturacao);
        const varMes = ant && ant.faturacao ? (m.faturacao / ant.faturacao - 1) * 100 : null;
        let classeVar = 'mini';
        if (varMes !== null) {
            classeVar = varMes < 0 ? 'mini mini--neg' : 'mini mini--pos';
        }
        return {
            titulo: mesAno(m.mes),
            stats: [
                { id: 'a', rotulo: 'Faturação', valor: euro(m.faturacao), classe: 'mini' },
                { id: 'b', rotulo: 'Margem bruta', valor: euro(m.faturacao - m.custo), classe: 'mini' },
                { id: 'c', rotulo: 'Markup', valor: pct(m.markup), classe: 'mini' },
                { id: 'd', rotulo: ant ? `vs ${mesCurto(ant.mes)}` : 'vs mês anterior', valor: varMes !== null ? pctSinal(varMes) : '—', classe: classeVar },
                { id: 'e', rotulo: 'Compras', valor: numero(this.comprasPorMes[i]), classe: 'mini' }
            ],
            segmentos: fams.map((x, j) => ({
                id: x.nome,
                classe: `segmento rch-dica fam-${cores[x.nome] !== undefined ? cores[x.nome] : 9}${j >= fams.length - 3 ? ' rch-dica--dir' : ''}`,
                estilo: `width:${(x.faturacao / total) * 100}%;animation-delay:${j * 40}ms`,
                dica: `${x.nome}: ${euro(x.faturacao)} · ${pct((x.faturacao / total) * 100)} · markup ${pct(x.markup)}`
            })),
            legenda: fams.slice(0, 6).map((x) => ({
                id: x.nome,
                nome: x.nome,
                valor: euroCurto(x.faturacao),
                marca: `legenda__marca fam-${cores[x.nome] !== undefined ? cores[x.nome] : 9}`
            }))
        };
    }

    // ---------- famílias ----------
    get colunasFamilia() {
        return COLUNAS_FAMILIA.map((c) => {
            const ativa = this.ordem === c.campo;
            let icone = 'utility:sort';
            if (ativa) {
                icone = this.ordemDesc ? 'utility:arrowdown' : 'utility:arrowup';
            }
            let classe = c.num ? 'fams__col fams__col--num' : 'fams__col';
            if (ativa) {
                classe += ' fams__col--ativa';
            }
            return { ...c, classe, icone, rotuloAria: `Ordenar por ${c.rotulo.toLowerCase()}` };
        });
    }

    ordenar(event) {
        const campo = event.currentTarget.dataset.campo;
        if (this.ordem === campo) {
            this.ordemDesc = !this.ordemDesc;
        } else {
            this.ordem = campo;
            this.ordemDesc = campo !== 'nome';
        }
    }

    get metaFamilias() {
        if (this.mesSel !== null && this.vista && this.vista.meses[this.mesSel]) {
            return `${mesAno(this.vista.meses[this.mesSel].mes)} · mês selecionado no gráfico`;
        }
        return '12 meses · clique numa família para ver os artigos';
    }

    get emMes() {
        return this.mesSel !== null && this.mesSel !== undefined && !!this.vista && !!this.vista.meses[this.mesSel];
    }

    get familiasLinhas() {
        const v = this.vista;
        if (!v) {
            return [];
        }
        const canal = this.ficha.canal;
        const cores = {};
        v.familias.forEach((f, j) => {
            cores[f.nome] = j % 10;
        });
        let base = v.familias.map((f) => ({ ...f, base12m: f.faturacao }));
        if (this.emMes) {
            const doMes = v.mesesFamilias[this.mesSel];
            const total = soma(doMes, (x) => x.faturacao) || 1;
            base = doMes.map((x) => {
                const f12 = v.familias.find((f) => f.nome === x.nome);
                return { ...x, peso: (x.faturacao / total) * 100, base12m: f12 ? f12.faturacao : x.faturacao };
            });
        }
        const campo = this.ordem;
        const dir = this.ordemDesc ? -1 : 1;
        base.sort((a, b) => {
            if (campo === 'nome') {
                return dir * a.nome.localeCompare(b.nome, 'pt');
            }
            return dir * ((a[campo] || 0) - (b[campo] || 0));
        });
        return base.map((f) => {
            const l = limiar(canal, f.nome);
            const s = semaforo(f.markup, l);
            const aberta = this.familiaAberta === f.nome;
            return {
                id: f.nome,
                nome: f.nome,
                pesoTexto: pct(f.peso),
                faturacaoTexto: this.emMes ? euro(f.faturacao) : euroCurto(f.faturacao),
                markupTexto: pct(f.markup),
                markupClasse: `rch-num mk mk--${s} rch-dica rch-dica--dir`,
                dicaMarkup: `${ESTADO_MARKUP[s]} · mínimo ${l.vermelho} %, objetivo ${l.verde} %`,
                barraEstilo: `width:${Math.max(2, f.peso || 0)}%`,
                marcaClasse: `fam-marca fam-${cores[f.nome] !== undefined ? cores[f.nome] : 9}`,
                classe: aberta ? 'linha-fam linha-fam--aberta' : 'linha-fam',
                aberta,
                expandido: aberta ? 'true' : 'false',
                detalhe: aberta ? this.detalheFamilia(f, l) : null
            };
        });
    }

    detalheFamilia(f, l) {
        const sim = this.sim.artigos[this.vista.id] || this.sim.artigos[GRUPO];
        const art = sim[f.nome];
        const k = f.base12m ? f.faturacao / f.base12m : 1;
        const lista = art ? art.lista : [];
        const maxValor = Math.max(1, ...lista.map((a) => a.valor * k));
        const serie = this.vista.mesesFamilias.map((mes) => {
            const x = mes.find((y) => y.nome === f.nome);
            return x ? x.faturacao : 0;
        });
        const sp = sparkline(serie);
        let melhor = 0;
        serie.forEach((v, i) => {
            if (v > serie[melhor]) {
                melhor = i;
            }
        });
        return {
            titulo: this.emMes ? `Artigos mais comprados · ${mesAno(this.vista.meses[this.mesSel].mes)}` : 'Artigos mais comprados · 12 meses',
            limTexto: `Política: mínimo ${l.vermelho} % · objetivo ${l.verde} %`,
            artigos: lista.map((a) => {
                const s = semaforo(a.markup, l);
                return {
                    id: a.id,
                    nome: a.nome,
                    meta: `SAP ${a.sap} · ${numero(Math.max(1, Math.round(a.quantidade * k)))} un. · ${euro(a.preco)}/un.`,
                    valor: euro(a.valor * k),
                    estilo: `width:${((a.valor * k) / maxValor) * 100}%`,
                    chip: `rch-chip rch-chip--${s}`,
                    markup: pct(a.markup)
                };
            }),
            resto: art && art.resto > 0 ? `Mais ${numero(art.outros)} artigos: ${euro(art.resto * k)}` : '',
            spark: sp,
            melhor: serie.length ? `Melhor mês: ${mesAno(this.vista.meses[melhor].mes)} · ${euroCurto(serie[melhor])}` : ''
        };
    }

    abrirFamilia(event) {
        const nome = event.currentTarget.dataset.nome;
        this.familiaAberta = this.familiaAberta === nome ? null : nome;
    }

    get temAusentes() {
        return !!this.dados && this.dados.familiasAusentes.length > 0;
    }

    get ausentes() {
        return this.dados.familiasAusentes.map((nome) => {
            const a = this.sim.ausentes[nome];
            const aberta = this.ausenteAberta === nome;
            return {
                nome,
                classe: aberta ? 'ausente rch-dica ausente--aberta' : 'ausente rch-dica',
                dica: a ? `Potencial estimado: ${euroCurto(a.potencial)} por ano` : '',
                expandido: aberta ? 'true' : 'false'
            };
        });
    }

    get ausenteDetalhe() {
        if (!this.ausenteAberta || !this.sim) {
            return null;
        }
        const a = this.sim.ausentes[this.ausenteAberta];
        if (!a) {
            return null;
        }
        return {
            nome: this.ausenteAberta,
            potencial: euro(a.potencial),
            mensal: euro(a.potencial / 12),
            pesoTexto: pct((a.potencial / (this.ficha.faturacao12m || 1)) * 100),
            artigos: a.artigos.map((x) => ({ ...x, precoTexto: `${euro(x.preco)}/un.` }))
        };
    }

    abrirAusente(event) {
        const nome = event.currentTarget.dataset.nome;
        this.ausenteAberta = this.ausenteAberta === nome ? null : nome;
    }

    criarTarefaAusente() {
        this.novaTarefa(`Apresentar ${this.ausenteAberta} Masterchef`);
    }

    // ---------- Cardex ----------
    get cardex() {
        return this.dados ? this.dados.cardex : null;
    }

    get cardexVista() {
        const c = this.cardex;
        const dias = c.diasParaFim;
        const total = c.diasTotais || 365;
        const a = this.animados;
        const restanteAnim = Math.max(0, Math.min(1, (a.cardex || 0) / total));
        let tom = 'verde';
        if (dias !== null && dias !== undefined && dias <= 30) {
            tom = 'vermelho';
        } else if (dias !== null && dias !== undefined && dias <= 60) {
            tom = 'amarelo';
        }
        const decorridos = dias !== null && dias !== undefined ? Math.max(0, Math.min(total, total - dias)) : 0;
        const pctFeito = (decorridos / total) * 100;
        const idx = c.renovacaoEtapa ? ETAPAS.indexOf(c.renovacaoEtapa) : -1;
        let rotuloDias = 'dias';
        if (dias !== null && dias !== undefined && dias < 0) {
            rotuloDias = 'Expirado';
        } else if (dias === 1) {
            rotuloDias = 'dia';
        }
        return {
            nome: c.nome,
            dias: dias !== null && dias !== undefined ? Math.round(a.cardex) : '—',
            rotuloDias,
            periodo: `${data(c.inicio)} – ${data(c.fim)}`,
            artigos: c.nArtigos !== null && c.nArtigos !== undefined ? `${numero(c.nArtigos)} artigos` : '',
            valor: c.valorAnual !== null && c.valorAnual !== undefined ? `${euroCurto(c.valorAnual)} / ano` : '',
            insignia: c.insignia,
            sap: c.estadoSap ? `SAP: ${c.estadoSap}${c.referenciaSap ? ` · ${c.referenciaSap}` : ''}` : '',
            sapClasse: c.estadoSap === 'Confirmado' ? 'rch-chip rch-chip--verde rch-dica' : 'rch-chip rch-chip--amarelo rch-dica',
            dicaSap: c.estadoSap === 'Confirmado'
                ? `Contrato sincronizado com o SAP${c.referenciaSap ? ` (${c.referenciaSap})` : ''}: os preços já estão nas caixas da loja.`
                : 'A aguardar confirmação do SAP.',
            dash: `${CIRCUNFERENCIA.toFixed(1)}`,
            offset: `${(CIRCUNFERENCIA * (1 - restanteAnim)).toFixed(1)}`,
            anelClasse: `anel__valor anel__valor--${tom}`,
            dicaAnel: `${numero(decorridos)} de ${numero(total)} dias decorridos (${pct(pctFeito, 0)}). Clique para abrir o Cardex.`,
            estiloFeito: `width:${pctFeito}%`,
            estiloHoje: `left:${pctFeito}%`,
            classeLinha: `linha-tempo linha-tempo--${tom}`,
            inicioCurto: dataCurta(c.inicio),
            fimCurto: dataCurta(c.fim),
            alerta: dias !== null && dias !== undefined && dias <= 30 && dias >= 0,
            temRenovacao: !!c.renovacaoId,
            renovacaoNome: c.renovacaoNome,
            renovacaoEtapa: c.renovacaoEtapa,
            etapaTexto: idx >= 0 ? `Etapa ${idx + 1} de ${ETAPAS.length}` : c.renovacaoEtapa,
            etapas: ROTULOS_ETAPA.map((r, i) => {
                let classe = 'etapa rch-dica';
                if (i < idx) {
                    classe += ' etapa--feita';
                } else if (i === idx) {
                    classe += ' etapa--atual';
                }
                if (i >= ROTULOS_ETAPA.length - 2) {
                    classe += ' rch-dica--dir';
                } else if (i < 2) {
                    classe += ' rch-dica--esq';
                }
                return { id: `e${i}`, classe, dica: `${i + 1}. ${ETAPAS[i]}${i === idx ? ' · etapa atual' : ''}` };
            })
        };
    }

    abrirCardex(event) {
        event.preventDefault();
        if (this.cardex) {
            this.navegar(this.cardex.id);
        }
    }

    abrirRenovacao(event) {
        event.preventDefault();
        if (this.cardex && this.cardex.renovacaoId) {
            this.navegar(this.cardex.renovacaoId);
        }
    }

    // ---------- ações, oportunidades, contactos ----------
    get acoes() {
        const hoje = this.sim ? this.sim.hoje : new Date();
        return (this.dados ? this.dados.acoes : []).map((a) => {
            const reuniao = a.tipo === 'Reunião';
            const quando = a.inicio || a.data;
            const d = quando ? paraData(quando) : null;
            const delta = d ? diasEntre(hoje, d) : null;
            const horaTexto = reuniao && a.inicio ? hora(a.inicio) : '';
            let classeData = 'rch-data';
            if (a.atrasada) {
                classeData += ' rch-data--atrasada';
            } else if (delta === 0) {
                classeData += ' rch-data--hoje';
            }
            let quandoClasse = 'rch-chip rch-chip--cinza';
            if (a.atrasada) {
                quandoClasse = 'rch-chip rch-chip--vermelho';
            } else if (delta !== null && delta <= 1) {
                quandoClasse = 'rch-chip rch-chip--amarelo';
            }
            return {
                ...a,
                icone: reuniao ? 'standard:event' : 'standard:task',
                dia: d ? d.getDate() : '—',
                mes: d ? mesCurto(d) : '',
                horaTexto,
                classeData,
                meta: [a.tipo, horaTexto, a.relacionado].filter(Boolean).join(' · '),
                quandoClasse,
                quandoTexto: a.atrasada ? `Atrasada · ${relativo(delta)}` : relativo(delta) || 'Sem data',
                prioridade: a.prioridade === 'High' ? 'Alta' : null
            };
        });
    }

    get temAcoes() {
        return this.acoes.length > 0;
    }

    get oportunidades() {
        const hoje = this.sim ? this.sim.hoje : new Date();
        return (this.dados ? this.dados.oportunidades : []).map((o) => {
            const idx = ETAPAS.indexOf(o.etapa);
            const dias = o.fecho ? diasEntre(hoje, o.fecho) : null;
            let fecho = '';
            if (dias !== null) {
                fecho = dias >= 0 ? `fecha em ${dias} ${dias === 1 ? 'dia' : 'dias'}` : `fecho ultrapassado há ${-dias} dias`;
            }
            return {
                ...o,
                meta: [o.tipo, fecho].filter(Boolean).join(' · '),
                etapaTexto: idx >= 0 ? `${o.etapa} · ${idx + 1}/${ETAPAS.length}` : o.etapa,
                progresso: `width:${idx >= 0 ? ((idx + 1) / ETAPAS.length) * 100 : 8}%`,
                valorTexto: euroCurto(o.valor),
                aprovacao: o.estadoAprovacao && o.estadoAprovacao !== 'Não requerida' ? o.estadoAprovacao : null
            };
        });
    }

    get temOportunidades() {
        return this.oportunidades.length > 0;
    }

    get contactos() {
        return (this.dados ? this.dados.contactos : []).map((c, i) => {
            const aberto = this.contactoAberto === c.id;
            return {
                ...c,
                iniciais: (c.nome || '?')
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join(''),
                avatar: `avatar avatar--${i % 4}`,
                papel: papelDe(c.cargo),
                classe: aberto ? 'contacto contacto--aberto' : 'contacto',
                aberto,
                expandido: aberto ? 'true' : 'false',
                tel: c.telefone ? `tel:${c.telefone.replace(/\s/g, '')}` : null,
                mail: c.email ? `mailto:${c.email}` : null
            };
        });
    }

    get temContactos() {
        return this.contactos.length > 0;
    }

    abrirContacto(event) {
        const id = event.currentTarget.dataset.id;
        this.contactoAberto = this.contactoAberto === id ? null : id;
    }

    copiarEmail(event) {
        const email = event.currentTarget.dataset.email;
        this.copiar(email, 'Email copiado');
    }

    // ---------- relação comercial ----------
    get classeRelacao() {
        return this.pulsar === 'relacao' ? 'rch-cartao relacao rch-entrada rch-pulso' : 'rch-cartao relacao rch-entrada';
    }

    get classeFamilias() {
        return this.pulsar === 'familias' ? 'rch-cartao rch-entrada rch-pulso' : 'rch-cartao rch-entrada';
    }

    get relacao() {
        const f = this.ficha;
        const hoje = this.sim ? this.sim.hoje : new Date();
        const anos = f.clienteDesde ? Math.floor(diasEntre(f.clienteDesde, hoje) / 365.25) : null;
        return [
            { id: 'desde', rotulo: 'Cliente desde', valor: data(f.clienteDesde), det: anos !== null ? `${anos} ${anos === 1 ? 'ano' : 'anos'}` : '' },
            { id: 'uv', rotulo: 'Última visita', valor: data(f.ultimaVisita), det: f.ultimaVisita ? relativo(diasEntre(hoje, f.ultimaVisita)) : '' },
            { id: 'pv', rotulo: 'Próxima visita', valor: data(f.proximaVisita), det: f.proximaVisita ? relativo(diasEntre(hoje, f.proximaVisita)) : '' },
            {
                id: 'pag',
                rotulo: 'Pagamento',
                valor: f.condicaoPagamento || 'Pronto pagamento',
                det: f.limiteCredito !== null && f.limiteCredito !== undefined ? `limite ${euroCurto(f.limiteCredito)}` : ''
            },
            { id: 'nif', rotulo: 'NIF', valor: f.nif || '—', det: f.territorio ? `Território ${f.territorio}` : '' }
        ];
    }

    get risco() {
        const f = this.ficha;
        const nivel = RISCO[f.risco] || 0;
        return {
            concorrente: f.concorrente,
            texto: f.risco ? `Risco de perda ${f.risco.toLowerCase()}` : 'Risco por avaliar',
            segmentos: [1, 2, 3].map((n) => ({
                id: `r${n}`,
                classe: n <= nivel ? `risco__seg risco__seg--on risco__seg--n${nivel}` : 'risco__seg'
            }))
        };
    }

    get temNotas() {
        return !!(this.ficha.preferencias || this.ficha.concorrente);
    }

    // ---------- ações reais ----------
    navegar(id) {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: id, actionName: 'view' }
        });
    }

    abrir(event) {
        event.preventDefault();
        event.stopPropagation();
        const id = event.currentTarget.dataset.id;
        if (id) {
            this.navegar(id);
        }
    }

    novoRegisto(objeto, campos) {
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: { objectApiName: objeto, actionName: 'new' },
            state: { defaultFieldValues: encodeDefaultFieldValues(campos), navigationLocation: 'RELATED_LIST' }
        });
    }

    novaTarefa(assunto) {
        const campos = { WhatId: this.recordId };
        if (typeof assunto === 'string') {
            campos.Subject = assunto;
        }
        this.novoRegisto('Task', campos);
    }

    novaReuniao() {
        this.novoRegisto('Event', { WhatId: this.recordId, Subject: `Visita · ${this.ficha.nome}` });
    }

    copiar(texto, mensagem) {
        const area = typeof navigator !== 'undefined' ? navigator.clipboard : null;
        if (!area || !texto) {
            this.toast('Copie manualmente', texto || '', 'info');
            return Promise.resolve(false);
        }
        return area
            .writeText(texto)
            .then(() => {
                this.toast(mensagem, texto);
                return true;
            })
            .catch(() => {
                this.toast('Copie manualmente', texto, 'info');
                return false;
            });
    }

    irPara(ancora) {
        const el = this.template.querySelector(`[data-ancora="${ancora}"]`);
        if (el && el.scrollIntoView) {
            el.scrollIntoView({ behavior: reduzirMovimento() ? 'auto' : 'smooth', block: 'center' });
        }
        this.pulsar = null;
        this.depois(30, () => {
            this.pulsar = ancora;
            this.depois(2400, () => {
                this.pulsar = null;
            });
        });
    }
}
