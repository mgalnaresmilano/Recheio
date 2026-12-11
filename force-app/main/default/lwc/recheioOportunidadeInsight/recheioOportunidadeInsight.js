import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { encodeDefaultFieldValues } from 'lightning/pageReferenceUtils';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import obter from '@salesforce/apex/RecheioOportunidadeController.obter';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import {
    euro, euroCurto, euroSinal, pct, pctSinal, numero, data, dataCurta, mesCurto, mesAno, hora, relativo, mensagemErro
} from 'c/recheioFormato';
import { animar, interpolar, reduzirMovimento } from 'c/recheioMovimento';
import { soma, paraData, somarDias, diasEntre } from 'c/recheioSimulacao';
import {
    ETAPAS, DIAS_APROVACAO, OPCOES, probabilidade, markupDe, precoDe, simular, simularLinha,
    impactoMargem, tomFator, estadoSaude
} from './simulacao';

const RAIO_SAUDE = 52;
const CIRC_SAUDE = 2 * Math.PI * RAIO_SAUDE;
const FOLGA_ARCO = 2.2;
const DURACAO_CONTAGEM = 900;
const DURACAO_SIMULACAO = 650;
const LINHAS_VISIVEIS = 6;
const ESCALA_MARKUP = { min: -20, max: 30 };

const ESTADOS_QUOTE = {
    Draft: 'Rascunho',
    'Needs Review': 'Em revisão',
    'In Review': 'Em revisão',
    Approved: 'Aprovada',
    Rejected: 'Rejeitada',
    Presented: 'Apresentada',
    Accepted: 'Aceite',
    Denied: 'Recusada'
};

const APROVACAO = {
    Approved: { texto: 'Aprovada pela Comercial', classe: 'rch-chip rch-chip--verde' },
    Pending: { texto: 'Pendente da Comercial', classe: 'rch-chip rch-chip--amarelo' },
    Rejected: { texto: 'Rejeitada pela Comercial', classe: 'rch-chip rch-chip--vermelho' },
    Recalled: { texto: 'Pedido retirado', classe: 'rch-chip rch-chip--cinza' }
};

const PAINEIS = {
    valor: 'Valor anual previsto',
    margem: 'Margem em risco',
    linhas: 'Artigos do Cardex em risco',
    prazo: 'Prazo da renovação'
};

const COLUNAS = [
    { campo: 'artigo', rotulo: 'Artigo' },
    { campo: 'familia', rotulo: 'Família' },
    { campo: 'precoCardex', rotulo: 'Preço Cardex', num: true },
    { campo: 'custoAtual', rotulo: 'Custo atual', num: true },
    { campo: 'markup', rotulo: 'Markup' },
    { campo: 'impacto', rotulo: 'Impacto/ano', num: true }
];

const ROTULO_OPCAO = { cardex: 'Cardex', minimo: 'Mínimo', objetivo: 'Objetivo' };
const TITULO_OPCAO = { cardex: 'Manter o preço do Cardex', minimo: 'Preço mínimo', objetivo: 'Preço objetivo' };
const TEXTO_TOM = { vermelho: 'Abaixo do mínimo', amarelo: 'Abaixo do objetivo', verde: 'No objetivo' };

function decimal(v, casas = 1) {
    return Number(v).toLocaleString('pt-PT', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

function ppSinal(v) {
    let sinal = '';
    if (v > 0) {
        sinal = '+';
    } else if (v < 0) {
        sinal = '−';
    }
    return `${sinal}${decimal(Math.abs(v))} pp`;
}

function pontosTexto(v) {
    if (v === 0) {
        return 'OK';
    }
    return `${v < 0 ? '−' : '+'}${Math.abs(v)}`;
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

function posMarkup(v) {
    const { min, max } = ESCALA_MARKUP;
    return Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
}

function eVazio(v) {
    return v === null || v === undefined;
}

function tomCardex(l) {
    return String(l.semaforo || '').toLowerCase();
}

export default class RecheioOportunidadeInsight extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    dados;
    erro;
    resultado;
    sim;

    kpiAtivo = null;
    precos = {};
    filtroTom = 'todas';
    filtroFamilia = null;
    ordem = 'impacto';
    ordemDesc = true;
    verTodas = false;
    linhaAberta = null;
    fatorAberto = null;
    fatorHover = null;
    flashLinha = null;
    pulsar = null;
    progresso = 1;
    valoresDe = null;
    aAtualizar = false;
    horaAtualizacao = '';

    _cancelar;
    _timeouts = [];

    @wire(obter, { opportunityId: '$recordId' })
    carregar(res) {
        this.resultado = res;
        if (res.data) {
            const antes = this.dados ? this.alvos() : null;
            this.dados = res.data;
            this.sim = simular(res.data);
            this.erro = undefined;
            const ids = new Set(res.data.linhasRisco.map((l) => l.produtoId));
            const mantidos = {};
            Object.keys(this.precos).forEach((k) => {
                if (ids.has(k)) {
                    mantidos[k] = this.precos[k];
                }
            });
            this.precos = mantidos;
            this.horaAtualizacao = hora(new Date());
            this.animarDesde(antes || this.zeros(), DURACAO_CONTAGEM);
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
        if (!this.dados) {
            return { valor: 0, risco: 0, pontuacao: 0, dias: 0, emRisco: 0 };
        }
        const o = this.op;
        const r = this.resumo;
        const s = this.saude;
        const out = {
            valor: o.valor || 0,
            risco: r.impacto,
            pontuacao: s.pontuacao,
            dias: Math.max(0, o.cardexDiasParaFim || 0),
            emRisco: r.vermelho + r.amarelo
        };
        s.fatores.forEach((f, i) => {
            out[`f${i}`] = f.impacto;
        });
        return out;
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
            const de = this.valoresDe[k];
            out[k] = interpolar(eVazio(de) ? alvo[k] : de, alvo[k], this.progresso);
        });
        return out;
    }

    animarDesde(de, duracao) {
        if (this._cancelar) {
            this._cancelar();
        }
        this.valoresDe = de;
        this.progresso = 0;
        this._cancelar = animar(duracao, (e) => {
            this.progresso = e;
        });
    }

    // ---------- estado base ----------
    get carregando() {
        return !this.dados && !this.erro;
    }

    get op() {
        return this.dados ? this.dados.oportunidade : {};
    }

    get prob() {
        return probabilidade(this.op.etapa);
    }

    get subtitulo() {
        const o = this.op;
        return [o.conta, o.tipo, o.canal].filter(Boolean).join(' · ');
    }

    get aprovarAte() {
        const o = this.op;
        return o.cardexFim ? somarDias(o.cardexFim, -(DIAS_APROVACAO + 2)) : null;
    }

    // ---------- simulador de preços ----------
    get linhas() {
        if (!this.dados) {
            return [];
        }
        return this.dados.linhasRisco.map((l) => ({ ...l, sim: simularLinha(l, this.precos[l.produtoId] || 'cardex') }));
    }

    get simulando() {
        return Object.values(this.precos).some((v) => v && v !== 'cardex');
    }

    /** Contagens e margem de um cenário de preços; os artigos fora da lista já estão no verde. */
    cenario(escolher) {
        const d = this.dados;
        const ls = d.linhasRisco;
        const tomBase = (l) => String(l.semaforo || '').toLowerCase();
        const sims = ls.map((l) => simularLinha(l, escolher(l)));
        const baseV = ls.filter((l) => tomBase(l) === 'vermelho').length;
        const baseA = ls.filter((l) => tomBase(l) === 'amarelo').length;
        const vermelho = Math.max(0, (d.linhasVermelho || 0) - baseV + sims.filter((s) => s.tom === 'vermelho').length);
        const amarelo = Math.max(0, (d.linhasAmarelo || 0) - baseA + sims.filter((s) => s.tom === 'amarelo').length);
        const total = d.totalArtigosCardex || ls.length;
        const s = d.saude;
        const iMargem = s.fatores.findIndex((f) => f.nome === 'Margem');
        const margemApex = iMargem >= 0 ? s.fatores[iMargem].impacto : 0;
        const margem = iMargem >= 0 ? impactoMargem(vermelho, amarelo) : 0;
        return {
            vermelho,
            amarelo,
            verde: Math.max(0, total - vermelho - amarelo),
            total,
            impacto: soma(sims, (x) => x.impacto),
            ganho: soma(sims, (x) => x.ganho),
            alteradas: sims.filter((x) => x.opcao !== 'cardex').length,
            comImpacto: sims.filter((x) => x.impacto > 0).length,
            margem,
            iMargem,
            pontuacao: Math.max(0, Math.min(100, s.pontuacao - margemApex + margem))
        };
    }

    get resumo() {
        const r = this.cenario((l) => this.precos[l.produtoId] || 'cardex');
        return { ...r, impactoBase: this.dados.impactoAnual || soma(this.dados.linhasRisco, (l) => l.impactoAnual) };
    }

    /** Opção que sobe o preço; o mínimo não se aplica a linhas que já o cumprem. */
    opcaoQueSobe(l, opcao) {
        return opcao !== 'cardex' && precoDe(l, opcao) > l.precoCardex ? opcao : 'cardex';
    }

    mudarPrecos(novo) {
        const antes = this.alvos();
        this.precos = novo;
        this.animarDesde(antes, DURACAO_SIMULACAO);
    }

    aplicar(opcao, lista) {
        const novo = { ...this.precos };
        let n = 0;
        lista.forEach((l) => {
            const op = this.opcaoQueSobe(l, opcao);
            if (op === 'cardex') {
                delete novo[l.produtoId];
            } else {
                novo[l.produtoId] = op;
                n += 1;
            }
        });
        this.mudarPrecos(novo);
        if (opcao !== 'cardex') {
            this.toast('Simulação aplicada', `${TITULO_OPCAO[opcao]} em ${numero(n)} ${n === 1 ? 'artigo' : 'artigos'}. O Cardex não foi alterado.`, 'info');
        }
    }

    escolherPreco(event) {
        const { id, opcao } = event.currentTarget.dataset;
        const l = this.dados.linhasRisco.find((x) => x.produtoId === id);
        if (!l || (opcao === 'minimo' && l.precoMinimo <= l.precoCardex)) {
            return;
        }
        const novo = { ...this.precos };
        if (opcao === 'cardex') {
            delete novo[id];
        } else {
            novo[id] = opcao;
        }
        this.mudarPrecos(novo);
    }

    simularMinimoVisiveis() {
        this.aplicar('minimo', this.linhasFiltradas);
    }

    simularObjetivoVisiveis() {
        this.aplicar('objetivo', this.linhasFiltradas);
    }

    repor() {
        if (this.simulando) {
            this.mudarPrecos({});
            this.toast('Simulação reposta', 'Os preços voltaram aos do Cardex atual.', 'info');
        }
    }

    // ---------- saúde ----------
    get saude() {
        const s = this.dados.saude;
        if (!this.simulando) {
            return { pontuacao: s.pontuacao, base: s.pontuacao, estado: s.estado, tom: s.tom, fatores: s.fatores.map((f) => ({ ...f })) };
        }
        const r = this.resumo;
        const est = estadoSaude(r.pontuacao);
        const fatores = s.fatores.map((f, i) => {
            if (i !== r.iMargem) {
                return { ...f };
            }
            const detalhe = r.vermelho + r.amarelo === 0
                ? 'Simulação: todos os preços cumprem a política'
                : `Simulação: ${r.vermelho} de ${r.total} artigos em vermelho e ${r.amarelo} abaixo do objetivo`;
            return { ...f, impacto: r.margem, tom: tomFator(r.margem), detalhe, simulado: true };
        });
        return { pontuacao: r.pontuacao, base: s.pontuacao, ...est, fatores };
    }

    get anel() {
        const s = this.saude;
        const a = this.animados;
        const p = Math.max(0, Math.min(100, a.pontuacao));
        const foco = this.fatorHover || this.fatorAberto;
        const segs = [];
        let inicio = p;
        s.fatores.forEach((f, i) => {
            const perda = Math.max(0, -(a[`f${i}`] || 0));
            const comp = Math.min(perda, Math.max(0, 100 - inicio));
            if (comp < 0.2) {
                return;
            }
            const ativo = foco === f.nome;
            let classe = `anel-s__seg anel-s__seg--${f.tom}`;
            if (ativo) {
                classe += ' anel-s__seg--ativo';
            } else if (foco) {
                classe += ' anel-s__seg--apagado';
            }
            segs.push({
                id: f.nome,
                classe,
                estilo: `stroke-dasharray:${Math.max(0.5, (comp / 100) * CIRC_SAUDE - FOLGA_ARCO).toFixed(2)} ${CIRC_SAUDE.toFixed(2)};stroke-dashoffset:${(-((inicio / 100) * CIRC_SAUDE + FOLGA_ARCO / 2)).toFixed(2)}`
            });
            inicio += comp;
        });
        const hover = this.fatorHover ? s.fatores.find((f) => f.nome === this.fatorHover) : null;
        return {
            estiloValor: `stroke-dasharray:${Math.max(0.01, (p / 100) * CIRC_SAUDE).toFixed(2)} ${CIRC_SAUDE.toFixed(2)}`,
            classeValor: `anel-s__valor anel-s__valor--${s.tom}${foco ? ' anel-s__valor--apagado' : ''}`,
            segs,
            numero: hover ? pontosTexto(hover.impacto) : String(Math.round(a.pontuacao)),
            rotulo: hover ? `pontos · ${hover.nome}` : 'de 100',
            classeNumero: hover ? `anel-s__num anel-s__num--${hover.tom}` : 'anel-s__num'
        };
    }

    get estadoSaude() {
        const s = this.saude;
        return { texto: s.estado, classe: `rch-chip rch-chip--${s.tom}` };
    }

    get comparacaoSaude() {
        const s = this.saude;
        return this.simulando && s.pontuacao !== s.base ? `${s.base} → ${s.pontuacao} pts com os preços simulados` : '';
    }

    get fatores() {
        return this.saude.fatores.map((f) => {
            const aberto = this.fatorAberto === f.nome;
            let classe = 'fator';
            if (aberto) {
                classe += ' fator--aberto';
            }
            if (this.fatorHover === f.nome) {
                classe += ' fator--hover';
            }
            if (f.simulado) {
                classe += ' fator--simulado';
            }
            return {
                id: f.nome,
                nome: f.nome,
                detalhe: f.detalhe,
                ponto: `rch-ponto rch-ponto--${f.tom}`,
                impacto: pontosTexto(f.impacto),
                impactoClasse: f.impacto === 0 ? 'impacto impacto--ok' : `impacto impacto--${f.tom}`,
                classe,
                aberto,
                expandido: aberto ? 'true' : 'false',
                simulado: !!f.simulado,
                info: aberto ? this.infoFator(f) : null
            };
        });
    }

    infoFator(f) {
        const o = this.op;
        const base = this.saude.base;
        const acao = (id, rotulo, icone, forte = false) => ({
            id,
            rotulo,
            icone,
            classe: forte ? 'rch-botao-mini rch-botao-mini--forte' : 'rch-botao-mini'
        });
        if (f.nome === 'Prazo') {
            const folga = o.fecho && o.cardexFim ? diasEntre(o.fecho, o.cardexFim) : null;
            return {
                texto: `O ${o.cardexAnterior || 'Cardex atual'} termina a ${data(o.cardexFim)}. Sem a renovação aprovada e no SAP, o cliente passa a pagar o preço de loja a ${data(somarDias(o.cardexFim, 1))}.`,
                potencial: folga !== null ? `Folga de ${folga} ${folga === 1 ? 'dia' : 'dias'} entre o fecho previsto e o fim do Cardex.` : '',
                acoes: [acao('cronologia', 'Ver cronologia', 'utility:date_time', true), acao('tarefa-prazo', 'Criar tarefa', 'utility:add')]
            };
        }
        if (f.nome === 'Margem') {
            const minimo = this.cenario((l) => this.opcaoQueSobe(l, 'minimo'));
            const objetivo = this.cenario((l) => this.opcaoQueSobe(l, 'objetivo'));
            return {
                texto: 'Cada artigo em vermelho tira 3 pontos (até 25) e cada artigo abaixo do objetivo tira 1 (até 10), com o custo de hoje no Cost Book.',
                potencial: `Preço mínimo nas linhas em risco: ${pontosTexto(minimo.pontuacao - base)} pts · preço objetivo: ${pontosTexto(objetivo.pontuacao - base)} pts.`,
                acoes: [
                    acao('ver-vermelho', 'Ver linhas em vermelho', 'utility:filterList', true),
                    acao('sim-minimo', 'Simular preço mínimo', 'utility:magicwand'),
                    acao('sim-objetivo', 'Simular preço objetivo', 'utility:magicwand')
                ]
            };
        }
        if (f.nome === 'Tendência do cliente') {
            return {
                texto: `${f.detalhe}. A renovação é a altura de recuperar volume nas famílias que o cliente deixou de comprar no Recheio.`,
                potencial: '',
                acoes: [acao('conta', 'Abrir a Conta 360', 'utility:open', true)]
            };
        }
        if (f.nome === 'Concorrência') {
            const top = [...this.dados.linhasRisco]
                .sort((a, b) => b.quantidade * b.precoCardex - a.quantidade * a.precoCardex)
                .slice(0, 3)
                .map((l) => l.artigo.split(' ').slice(0, 2).join(' '));
            return {
                texto: `${f.detalhe}. Antes de enviar a proposta, confirme o preço dos artigos com mais peso: ${top.join(', ')}.`,
                potencial: '',
                acoes: [acao('tarefa-concorrencia', 'Criar tarefa de comparação', 'utility:add', true), acao('conta', 'Abrir a conta', 'utility:open')]
            };
        }
        if (f.nome === 'Próximo passo') {
            const p = this.passos[0];
            return {
                texto: p ? `O próximo passo é “${p.assunto}” (${p.quandoTexto.toLowerCase()}).` : 'Não há tarefas nem reuniões marcadas para esta renovação.',
                potencial: '',
                acoes: [acao('nova-tarefa', 'Nova tarefa', 'utility:add', true), acao('nova-reuniao', 'Nova reunião', 'utility:event')]
            };
        }
        if (f.nome === 'Proposta') {
            const temVersoes = this.dados.versoes.length > 0;
            return {
                texto: temVersoes
                    ? `${f.detalhe}. Abra a versão atual para rever as linhas e o pedido de aprovação.`
                    : 'Reveja os preços em risco no simulador e peça ao Agente Recheio que crie a proposta a partir do Cardex.',
                potencial: '',
                acoes: temVersoes
                    ? [acao('versoes', 'Ver versões', 'utility:layers', true)]
                    : [acao('simulador', 'Abrir o simulador', 'utility:magicwand', true), acao('agente', 'Copiar pedido para o agente', 'utility:copy')]
            };
        }
        return { texto: f.detalhe, potencial: '', acoes: [] };
    }

    abrirFator(event) {
        const id = event.currentTarget.dataset.id;
        this.fatorAberto = this.fatorAberto === id ? null : id;
    }

    entrarFator(event) {
        this.fatorHover = event.currentTarget.dataset.id;
    }

    sairFator() {
        this.fatorHover = null;
    }

    acaoFator(event) {
        this.executar(event.currentTarget.dataset.acao);
    }

    executar(acao) {
        const o = this.op;
        const acoes = {
            cronologia: () => {
                this.kpiAtivo = 'prazo';
                this.irPara('kpis');
            },
            'tarefa-prazo': () => this.novaTarefa(`Fechar a renovação antes de ${dataCurta(o.cardexFim)}`),
            'ver-vermelho': () => {
                this.filtroTom = 'vermelho';
                this.filtroFamilia = null;
                this.irPara('linhas');
            },
            'sim-minimo': () => this.aplicar('minimo', this.dados.linhasRisco),
            'sim-objetivo': () => this.aplicar('objetivo', this.dados.linhasRisco),
            conta: () => this.navegar(o.contaId),
            'tarefa-concorrencia': () => {
                const f = this.dados.saude.fatores.find((x) => x.nome === 'Concorrência');
                const quem = f && /^(.+?) a disputar/.test(f.detalhe) ? f.detalhe.match(/^(.+?) a disputar/)[1] : 'a concorrência';
                this.novaTarefa(`Comparar os preços da renovação com ${quem}`);
            },
            'nova-tarefa': () => this.novaTarefa(),
            'nova-reuniao': () => this.novaReuniao(),
            versoes: () => this.irPara('versoes'),
            simulador: () => this.irPara('linhas'),
            agente: () => this.copiar(this.pedidoAgente, 'Pedido copiado: cole-o no Agente Recheio'),
            tarefa: () => this.novaTarefa(`Enviar a proposta para aprovação até ${dataCurta(this.aprovarAte)}`)
        };
        if (acoes[acao]) {
            acoes[acao]();
        }
    }

    // ---------- cabeçalho ----------
    get chips() {
        const o = this.op;
        const out = [];
        if (this.simulando) {
            out.push({ id: 'sim', alvo: 'repor', texto: 'Simulação ativa', icone: 'utility:undo', dica: 'Preços simulados só neste ecrã. Clique para repor os do Cardex.' });
        }
        if (o.etapa) {
            const i = ETAPAS.findIndex((e) => e.nome === o.etapa);
            out.push({
                id: 'etapa',
                alvo: 'valor',
                texto: o.etapa,
                dica: `${i >= 0 ? `Etapa ${i + 1} de ${ETAPAS.length} · ` : ''}probabilidade ${this.prob} %. Clique para ver o valor ponderado.`
            });
        }
        if (!eVazio(o.valor)) {
            out.push({ id: 'valor', alvo: 'valor', texto: euroCurto(o.valor), dica: `Valor anual previsto da renovação: ${euro(o.valor)}.` });
        }
        if (!eVazio(o.diasParaFecho)) {
            const d = o.diasParaFecho;
            out.push({
                id: 'fecho',
                alvo: 'prazo',
                texto: d >= 0 ? `Fecho em ${d} ${d === 1 ? 'dia' : 'dias'}` : 'Fecho ultrapassado',
                dica: `Fecho previsto a ${data(o.fecho)}. Clique para ver o prazo da renovação.`
            });
        }
        return out.map((c) => ({ ...c, classe: c.id === 'sim' ? 'rch-chip rch-chip-int rch-dica rch-dica--dir chip-sim' : 'rch-chip rch-chip-int rch-dica rch-dica--dir' }));
    }

    clicarChip(event) {
        const alvo = event.currentTarget.dataset.alvo;
        if (alvo === 'repor') {
            this.repor();
        } else {
            this.kpiAtivo = alvo;
        }
    }

    // ---------- KPIs ----------
    get kpis() {
        if (!this.dados) {
            return [];
        }
        const o = this.op;
        const a = this.animados;
        const r = this.resumo;
        const prob = this.prob;
        const dias = o.cardexDiasParaFim;
        const temDias = !eVazio(dias);
        const decorridos = temDias ? Math.max(0, Math.min(100, ((365 - Math.max(0, dias)) / 365) * 100)) : 0;
        let valorDias = '—';
        if (temDias) {
            valorDias = dias < 0 ? 'Terminado' : `${Math.round(a.dias)} ${dias === 1 ? 'dia' : 'dias'}`;
        }
        const lista = [
            {
                id: 'valor',
                icone: 'utility:money',
                rotulo: 'Valor anual previsto',
                valor: euroCurto(a.valor),
                det: `${prob} % de probabilidade · ponderado ${euroCurto(((o.valor || 0) * prob) / 100)}`,
                spark: sparkline(this.sim.meses.map((m) => m.previsto))
            },
            {
                id: 'margem',
                icone: 'utility:warning',
                rotulo: 'Margem em risco',
                valor: euroCurto(a.risco),
                det: this.simulando
                    ? `${euroCurto(r.impactoBase - r.impacto)} recuperados na simulação`
                    : `${numero(r.comImpacto)} artigos abaixo do mínimo · por ano`,
                detClasse: this.simulando ? 'rch-kpi__det rch-pos' : 'rch-kpi__det',
                tom: r.impacto > 0 ? 'perigo' : '',
                mini: this.miniRisco
            },
            {
                id: 'linhas',
                icone: 'utility:rows',
                rotulo: 'Artigos em risco',
                valor: `${Math.round(a.emRisco)} de ${numero(r.total)}`,
                det: `${numero(r.vermelho)} em vermelho · ${numero(r.amarelo)} em amarelo`,
                tom: r.vermelho > 0 ? 'alerta' : '',
                pilha: [
                    { id: 'v', classe: 'pilha__seg pilha__seg--vermelho', estilo: `width:${(r.vermelho / (r.total || 1)) * 100}%` },
                    { id: 'a', classe: 'pilha__seg pilha__seg--amarelo', estilo: `width:${(r.amarelo / (r.total || 1)) * 100}%` },
                    { id: 'g', classe: 'pilha__seg pilha__seg--verde', estilo: `width:${(r.verde / (r.total || 1)) * 100}%` }
                ]
            },
            {
                id: 'prazo',
                icone: 'utility:clock',
                rotulo: 'Fim do Cardex',
                valor: valorDias,
                det: o.cardexFim ? `Termina a ${data(o.cardexFim)} · fecho a ${dataCurta(o.fecho)}` : 'Sem Cardex anterior',
                tom: temDias && dias <= 30 ? 'perigo' : '',
                barra: temDias,
                barraEstilo: `width:${decorridos}%`,
                barraClasse: temDias && dias <= 30 ? 'rch-barra-prog__valor rch-barra-prog__valor--perigo' : 'rch-barra-prog__valor'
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

    get miniRisco() {
        const ls = [...this.linhas].sort((a, b) => b.impactoAnual - a.impactoAnual).slice(0, 10);
        const max = Math.max(1, ...ls.map((l) => l.impactoAnual));
        return ls.map((l) => {
            const emRisco = l.sim.impacto > 0;
            return {
                id: l.produtoId,
                classe: emRisco ? 'mini-barra' : 'mini-barra mini-barra--ok',
                estilo: `height:${emRisco ? Math.max(8, (l.sim.impacto / max) * 100) : 8}%`
            };
        });
    }

    abrirKpi(event) {
        const id = event.currentTarget.dataset.id;
        this.kpiAtivo = this.kpiAtivo === id ? null : id;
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

    get detalhe() {
        if (!this.kpiAtivo || !this.dados) {
            return null;
        }
        const id = this.kpiAtivo;
        const o = this.op;
        const subs = {
            valor: `Distribuição mensal prevista para ${this.sim.ano} face ao Cardex atual · ${o.conta}`,
            margem: 'Margem anual que falta para levar cada artigo ao preço mínimo, com o custo de hoje e o volume do Cardex',
            linhas: `Semáforo dos ${numero(this.resumo.total)} artigos do Cardex com o custo atual${this.simulando ? ' e os preços simulados' : ''}`,
            prazo: `Datas que contam para renovar sem que o cliente perca os preços do Cardex`
        };
        return {
            titulo: PAINEIS[id],
            sub: subs[id],
            eValor: id === 'valor',
            eMargem: id === 'margem',
            eLinhas: id === 'linhas',
            ePrazo: id === 'prazo'
        };
    }

    get detValor() {
        const o = this.op;
        const m = this.sim.meses;
        const prob = this.prob;
        const ant = this.sim.anteriorTotal;
        const anoAnt = String(this.sim.ano - 1);
        const variacao = ant ? ((o.valor || 0) / ant - 1) * 100 : 0;
        let pico = 0;
        m.forEach((x, i) => {
            if (x.previsto > m[pico].previsto) {
                pico = i;
            }
        });
        const idx = ETAPAS.findIndex((e) => e.nome === o.etapa);
        return {
            stats: [
                { id: 'a', rotulo: 'Valor anual previsto', valor: euro(o.valor), det: `vigência ${this.sim.ano}`, classe: 'rch-stat' },
                { id: 'b', rotulo: 'Probabilidade', valor: `${prob} %`, det: `etapa ${o.etapa}`, classe: 'rch-stat' },
                { id: 'c', rotulo: 'Valor ponderado', valor: euro(((o.valor || 0) * prob) / 100), det: 'valor × probabilidade', classe: 'rch-stat' },
                {
                    id: 'd',
                    rotulo: `Face a ${anoAnt}`,
                    valor: pctSinal(variacao),
                    det: `${euroCurto(ant)} no Cardex atual`,
                    classe: variacao < 0 ? 'rch-stat rch-stat--neg' : 'rch-stat rch-stat--pos'
                }
            ],
            serie: m.map((x, i) => ({
                rotulo: mesCurto(x.mes),
                valor: x.previsto,
                comparacao: x.anterior,
                destaque: i === pico,
                detalhe: mesAno(x.mes),
                linhas: [
                    { id: 'a', rotulo: 'Previsto', valor: euro(x.previsto) },
                    { id: 'b', rotulo: anoAnt, valor: euro(x.anterior) },
                    { id: 'c', rotulo: 'Variação', valor: pctSinal((x.previsto / x.anterior - 1) * 100) },
                    { id: 'd', rotulo: 'Ponderado', valor: euro((x.previsto * prob) / 100) }
                ]
            })),
            legendaAtual: `Previsão ${this.sim.ano}`,
            legendaComparacao: anoAnt,
            nota: `Pico previsto em ${mesAno(m[pico].mes)} (${euro(m[pico].previsto)}), com a época alta da restauração.`,
            etapas: ETAPAS.map((e, i) => {
                let classe = 'prob';
                if (i === idx) {
                    classe += ' prob--atual';
                } else if (i < idx) {
                    classe += ' prob--feita';
                }
                return {
                    id: e.nome,
                    nome: e.nome,
                    prob: `${e.prob} %`,
                    ponderado: euroCurto(((o.valor || 0) * e.prob) / 100),
                    estilo: `width:${e.prob}%`,
                    classe,
                    marca: i === idx ? 'agora' : ''
                };
            })
        };
    }

    get detMargem() {
        const r = this.resumo;
        const base = this.saude.base;
        const ls = this.linhas.filter((l) => l.impactoAnual > 0).sort((a, b) => b.impactoAnual - a.impactoAnual);
        const max = Math.max(1, ...ls.map((l) => l.impactoAnual));
        const top3 = soma(ls.slice(0, 3), (l) => l.impactoAnual);
        const minimo = this.cenario((l) => this.opcaoQueSobe(l, 'minimo'));
        const objetivo = this.cenario((l) => this.opcaoQueSobe(l, 'objetivo'));
        const cenarios = [
            { id: 'minimo', c: minimo, titulo: 'Preço mínimo nas linhas em risco', texto: 'Cada artigo sobe até ao limiar vermelho da sua família.' },
            { id: 'objetivo', c: objetivo, titulo: 'Preço objetivo em todas', texto: 'Devolve todos os artigos ao verde da política de margem.' }
        ];
        const igual = (opcao) => this.linhas.every((l) => (this.precos[l.produtoId] || 'cardex') === this.opcaoQueSobe(l, opcao));
        let atual = null;
        if (this.simulando && igual('minimo')) {
            atual = 'minimo';
        } else if (this.simulando && igual('objetivo')) {
            atual = 'objetivo';
        }
        return {
            stats: [
                {
                    id: 'a',
                    rotulo: 'Margem em risco por ano',
                    valor: euro(r.impacto),
                    det: this.simulando ? `era ${euro(r.impactoBase)} sem simulação` : `${numero(ls.length)} artigos abaixo do preço mínimo`,
                    classe: r.impacto > 0 ? 'rch-stat rch-stat--neg' : 'rch-stat rch-stat--pos'
                },
                { id: 'b', rotulo: 'Maior impacto', valor: ls[0] ? euro(ls[0].impactoAnual) : '—', det: ls[0] ? ls[0].artigo : '', classe: 'rch-stat' },
                {
                    id: 'c',
                    rotulo: 'Concentração',
                    valor: pct((top3 / (r.impactoBase || 1)) * 100, 0),
                    det: 'do impacto está nos 3 maiores artigos',
                    classe: 'rch-stat'
                },
                {
                    id: 'd',
                    rotulo: 'Margem extra com preço mínimo',
                    valor: euroSinal(minimo.ganho),
                    det: `por ano · saúde ${pontosTexto(minimo.pontuacao - base)} pts`,
                    classe: 'rch-stat rch-stat--pos'
                }
            ],
            ranking: ls.map((l, i) => ({
                id: l.produtoId,
                artigo: l.artigo,
                meta: `${l.familia} · ${numero(l.quantidade)} un./ano`,
                valor: euro(l.impactoAnual),
                estilo: `width:${(l.impactoAnual / max) * 100}%;animation-delay:${i * 50}ms`,
                estiloSim: `width:${(l.sim.impacto / max) * 100}%`,
                simulado: l.sim.opcao !== 'cardex',
                simTexto: l.sim.impacto > 0 ? `faltam ${euro(l.sim.impacto)}` : 'recuperado',
                classe: l.sim.opcao !== 'cardex' ? 'rank rch-linha-int rank--simulado' : 'rank rch-linha-int'
            })),
            cenarios: cenarios.map((x) => ({
                id: x.id,
                titulo: x.titulo,
                texto: x.texto,
                ganho: euroSinal(x.c.ganho),
                pontos: `${x.c.pontuacao} pts (${pontosTexto(x.c.pontuacao - base)})`,
                resultado: `${x.c.vermelho} em vermelho · ${x.c.amarelo} em amarelo`,
                classe: atual === x.id ? 'cenario rch-clicavel rch-elevar cenario--ativo' : 'cenario rch-clicavel rch-elevar',
                pressionado: atual === x.id ? 'true' : 'false'
            }))
        };
    }

    aplicarCenario(event) {
        this.aplicar(event.currentTarget.dataset.id, this.dados.linhasRisco);
    }

    get detLinhas() {
        const r = this.resumo;
        const grupos = {};
        this.linhas.forEach((l) => {
            const g = grupos[l.familia] || (grupos[l.familia] = { nome: l.familia, linhas: [], impacto: 0 });
            g.linhas.push(l);
            g.impacto += l.sim.impacto;
        });
        const fams = Object.values(grupos).sort((a, b) => b.impacto - a.impacto || b.linhas.length - a.linhas.length);
        const t = r.total || 1;
        return {
            stats: [
                { id: 'a', rotulo: 'Em vermelho', valor: numero(r.vermelho), det: 'abaixo do mínimo da família', classe: r.vermelho ? 'rch-stat rch-stat--neg' : 'rch-stat' },
                { id: 'b', rotulo: 'Em amarelo', valor: numero(r.amarelo), det: 'abaixo do objetivo', classe: r.amarelo ? 'rch-stat rch-stat--alerta' : 'rch-stat' },
                { id: 'c', rotulo: 'No objetivo', valor: numero(r.verde), det: 'cumprem a política com o custo atual', classe: 'rch-stat rch-stat--pos' },
                { id: 'd', rotulo: 'Artigos no Cardex', valor: numero(r.total), det: this.op.cardexAnterior || '', classe: 'rch-stat' }
            ],
            pilha: [
                { id: 'v', classe: 'pilha-g__seg pilha-g__seg--vermelho rch-dica rch-dica--esq', estilo: `width:${(r.vermelho / t) * 100}%`, dica: `${r.vermelho} em vermelho · ${pct((r.vermelho / t) * 100, 0)}`, texto: r.vermelho || '' },
                { id: 'a', classe: 'pilha-g__seg pilha-g__seg--amarelo rch-dica', estilo: `width:${(r.amarelo / t) * 100}%`, dica: `${r.amarelo} em amarelo · ${pct((r.amarelo / t) * 100, 0)}`, texto: r.amarelo || '' },
                { id: 'g', classe: 'pilha-g__seg pilha-g__seg--verde rch-dica rch-dica--dir', estilo: `width:${(r.verde / t) * 100}%`, dica: `${r.verde} no objetivo · ${pct((r.verde / t) * 100, 0)}`, texto: r.verde || '' }
            ],
            familias: fams.map((g) => ({
                id: g.nome,
                nome: g.nome,
                meta: `${numero(g.linhas.length)} ${g.linhas.length === 1 ? 'artigo' : 'artigos'} em risco`,
                pontos: g.linhas.map((l) => ({ id: l.produtoId, classe: `rch-ponto rch-ponto--${l.sim.tom}` })),
                impacto: g.impacto > 0 ? euro(g.impacto) : 'sem impacto',
                classe: this.filtroFamilia === g.nome ? 'fam-r rch-linha-int fam-r--ativa' : 'fam-r rch-linha-int'
            }))
        };
    }

    filtrarFamilia(event) {
        this.filtroFamilia = event.currentTarget.dataset.id;
        this.filtroTom = 'todas';
        this.kpiAtivo = null;
        this.irPara('linhas');
    }

    get detPrazo() {
        const o = this.op;
        if (!o.cardexFim) {
            return { semCardex: true };
        }
        const hoje = this.sim.hoje;
        const fim = paraData(o.cardexFim);
        const aprovar = this.aprovarAte;
        const marcos = [
            { id: 'hoje', data: hoje, rotulo: 'Hoje', tipo: 'hoje' },
            ...this.dados.proximosPassos.filter((p) => p.data).map((p) => ({ id: p.id, data: paraData(p.data), rotulo: p.assunto, tipo: 'passo', registo: p.id })),
            { id: 'aprovar', data: aprovar, rotulo: 'Aprovar a proposta até', tipo: 'limite' },
            o.fecho ? { id: 'fecho', data: paraData(o.fecho), rotulo: 'Fecho previsto da oportunidade', tipo: 'fecho' } : null,
            { id: 'fim', data: fim, rotulo: `Fim do ${o.cardexAnterior || 'Cardex atual'}`, tipo: 'fim', registo: o.cardexAnteriorId },
            o.vigenciaInicio ? { id: 'vig', data: paraData(o.vigenciaInicio), rotulo: 'Início da vigência proposta', tipo: 'vigencia' } : null
        ]
            .filter(Boolean)
            .sort((a, b) => a.data - b.data);
        const ini = somarDias(marcos[0].data, -3);
        const total = diasEntre(ini, somarDias(marcos[marcos.length - 1].data, 4)) || 1;
        const pos = (d) => (diasEntre(ini, d) / total) * 100;
        const folga = o.fecho ? diasEntre(o.fecho, fim) : null;
        const ateAprovar = diasEntre(hoje, aprovar);
        const eixo = [0, 1, 2, 3, 4].map((i) => {
            const d = somarDias(ini, Math.round((total * i) / 4));
            return { id: `x${i}`, texto: dataCurta(d), estilo: `left:${(i / 4) * 100}%` };
        });
        return {
            stats: [
                { id: 'a', rotulo: 'Dias até ao fecho', valor: numero(o.diasParaFecho), det: data(o.fecho), classe: 'rch-stat' },
                {
                    id: 'b',
                    rotulo: 'Dias até ao fim do Cardex',
                    valor: numero(o.cardexDiasParaFim),
                    det: data(fim),
                    classe: o.cardexDiasParaFim <= 30 ? 'rch-stat rch-stat--neg' : 'rch-stat'
                },
                {
                    id: 'c',
                    rotulo: 'Folga',
                    valor: folga !== null ? `${folga} ${folga === 1 ? 'dia' : 'dias'}` : '—',
                    det: 'entre o fecho e o fim do Cardex',
                    classe: folga !== null && folga <= 3 ? 'rch-stat rch-stat--alerta' : 'rch-stat'
                },
                {
                    id: 'd',
                    rotulo: 'Aprovar até',
                    valor: data(aprovar),
                    det: `${relativo(ateAprovar)} · a aprovação leva ~${DIAS_APROVACAO} dias úteis`,
                    classe: ateAprovar <= 7 ? 'rch-stat rch-stat--alerta' : 'rch-stat'
                }
            ],
            feito: `width:${pos(hoje)}%`,
            zona: `left:${pos(aprovar)}%;width:${Math.max(0, pos(fim) - pos(aprovar))}%`,
            marcos: marcos.map((m) => {
                const p = pos(m.data);
                let lado = '';
                if (p > 70) {
                    lado = ' rch-dica--dir';
                } else if (p < 25) {
                    lado = ' rch-dica--esq';
                }
                return {
                    id: m.id,
                    classe: `marco marco--${m.tipo} rch-dica${lado}`,
                    estilo: `left:${p}%`,
                    dica: `${m.rotulo} · ${data(m.data)}`,
                    registo: m.registo || ''
                };
            }),
            eixo,
            lista: marcos.map((m) => ({
                id: m.id,
                classe: `marco-l rch-linha-int marco-l--${m.tipo}`,
                dia: m.data.getDate(),
                mes: mesCurto(m.data),
                rotulo: m.rotulo,
                quando: relativo(diasEntre(hoje, m.data)),
                registo: m.registo || '',
                temRegisto: !!m.registo
            })),
            nota: `Se a renovação não estiver aprovada e no SAP até ${data(fim)}, o cliente passa a pagar o preço de loja a ${data(somarDias(fim, 1))}.`
        };
    }

    abrirMarco(event) {
        const id = event.currentTarget.dataset.id;
        if (id) {
            this.navegar(id);
        }
    }

    // ---------- linhas em risco ----------
    get temRisco() {
        return !!this.dados && this.dados.linhasRisco.length > 0;
    }

    get resumoRisco() {
        const r = this.resumo;
        return `${numero(r.vermelho)} em vermelho e ${numero(r.amarelo)} em amarelo, de ${numero(r.total)} artigos do Cardex`;
    }

    get semCardexMensagem() {
        return this.op.cardexAnteriorId
            ? 'Todos os preços do Cardex anterior cumprem a política com o custo atual.'
            : 'Esta oportunidade não renova um Cardex: não há preços anteriores a rever.';
    }

    get filtrosTom() {
        const ls = this.linhas;
        const n = (tom) => ls.filter((l) => tomCardex(l) === tom).length;
        const ops = [
            { id: 'todas', rotulo: 'Todas', n: ls.length, ponto: '' },
            { id: 'vermelho', rotulo: 'Vermelho', n: n('vermelho'), ponto: 'rch-ponto rch-ponto--vermelho' },
            { id: 'amarelo', rotulo: 'Amarelo', n: n('amarelo'), ponto: 'rch-ponto rch-ponto--amarelo' }
        ];
        if (n('verde') > 0 || this.filtroTom === 'verde') {
            ops.push({ id: 'verde', rotulo: 'Verde', n: n('verde'), ponto: 'rch-ponto rch-ponto--verde' });
        }
        return ops.map((o) => ({
            ...o,
            classe: o.id === this.filtroTom ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op',
            pressionado: o.id === this.filtroTom ? 'true' : 'false'
        }));
    }

    escolherTom(event) {
        this.filtroTom = event.currentTarget.dataset.id;
        this.verTodas = false;
    }

    get filtrosFamilia() {
        const contagem = {};
        this.linhas.forEach((l) => {
            contagem[l.familia] = (contagem[l.familia] || 0) + 1;
        });
        const fams = Object.keys(contagem).sort((a, b) => contagem[b] - contagem[a] || a.localeCompare(b, 'pt'));
        return [{ id: '', rotulo: 'Todas as famílias', n: this.linhas.length }, ...fams.map((f) => ({ id: f, rotulo: f, n: contagem[f] }))].map((o) => {
            const ativo = (this.filtroFamilia || '') === o.id;
            return { ...o, classe: ativo ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op', pressionado: ativo ? 'true' : 'false' };
        });
    }

    escolherFamilia(event) {
        this.filtroFamilia = event.currentTarget.dataset.id || null;
        this.verTodas = false;
    }

    get colunas() {
        return COLUNAS.map((c) => {
            const ativa = this.ordem === c.campo;
            let icone = 'utility:sort';
            if (ativa) {
                icone = this.ordemDesc ? 'utility:arrowdown' : 'utility:arrowup';
            }
            let classe = c.num ? 'col col--num' : 'col';
            if (ativa) {
                classe += ' col--ativa';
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
            this.ordemDesc = !['artigo', 'familia', 'markup'].includes(campo);
        }
    }

    /** Filtra e ordena pelos valores do Cardex para que a linha não salte enquanto se simula o preço. */
    get linhasFiltradas() {
        let ls = this.linhas;
        if (this.filtroTom !== 'todas') {
            ls = ls.filter((l) => tomCardex(l) === this.filtroTom);
        }
        if (this.filtroFamilia) {
            ls = ls.filter((l) => l.familia === this.filtroFamilia);
        }
        const campo = this.ordem;
        const dir = this.ordemDesc ? -1 : 1;
        const valor = (l) => {
            if (campo === 'impacto') {
                return l.impactoAnual + (100 - l.markup) / 1e6;
            }
            return l[campo] || 0;
        };
        return [...ls].sort((a, b) => {
            if (campo === 'artigo' || campo === 'familia') {
                return dir * String(a[campo]).localeCompare(String(b[campo]), 'pt');
            }
            return dir * (valor(a) - valor(b));
        });
    }

    get linhasTabela() {
        const ls = this.linhasFiltradas;
        const aberta = ls.findIndex((l) => l.produtoId === this.linhaAberta);
        const vis = this.verTodas || aberta >= LINHAS_VISIVEIS ? ls : ls.slice(0, LINHAS_VISIVEIS);
        return vis.map((l) => this.vistaLinha(l));
    }

    get semLinhasFiltro() {
        return this.temRisco && this.linhasFiltradas.length === 0;
    }

    get temMaisLinhas() {
        return this.linhasFiltradas.length > LINHAS_VISIVEIS;
    }

    get textoVerTodas() {
        return this.verTodas ? 'Ver menos' : `Ver as ${this.linhasFiltradas.length} linhas`;
    }

    alternarLinhas() {
        this.verTodas = !this.verTodas;
    }

    get textoAplicar() {
        const n = this.linhasFiltradas.length;
        return `Simular nas ${numero(n)} ${n === 1 ? 'linha visível' : 'linhas visíveis'}:`;
    }

    vistaLinha(l) {
        const s = l.sim;
        const aberta = this.linhaAberta === l.produtoId;
        const custo = this.sim.custos[l.produtoId];
        let classe = 'lr';
        if (aberta) {
            classe += ' lr--aberta';
        }
        if (s.opcao !== 'cardex') {
            classe += ' lr--simulada';
        }
        if (this.flashLinha === l.produtoId) {
            classe += ' rch-flash';
        }
        const zV = posMarkup(l.limiarVermelho);
        const zA = posMarkup(l.limiarVerde);
        let impacto = '—';
        if (s.impacto > 0) {
            impacto = euro(s.impacto);
        } else if (l.impactoAnual > 0) {
            impacto = 'Recuperado';
        }
        return {
            id: l.produtoId,
            artigo: l.artigo,
            sap: `SAP ${l.codigoSap}`,
            familia: l.familia,
            limTexto: `mín. ${pct(l.limiarVermelho, 0)} · obj. ${pct(l.limiarVerde, 0)}`,
            precoCardex: euro(l.precoCardex),
            custo: euro(l.custoAtual),
            subida: custo ? pctSinal(custo.subida) : '',
            subidaDica: custo ? `Custo ${pctSinal(custo.subida)} em 6 meses: ${custo.motivo}` : '',
            markupTexto: pct(s.markup),
            chip: `rch-chip rch-chip--${s.tom} rch-dica rch-dica--dir`,
            dicaMarkup: `${TEXTO_TOM[s.tom]} · mínimo ${pct(l.limiarVermelho, 0)}, objetivo ${pct(l.limiarVerde, 0)}`,
            zonaV: `width:${zV}%`,
            zonaA: `width:${zA - zV}%`,
            zonaG: `width:${100 - zA}%`,
            marca: `left:${posMarkup(s.markup)}%`,
            marcaBase: `left:${posMarkup(l.markup)}%`,
            mostrarBase: s.opcao !== 'cardex',
            impacto,
            impactoClasse: s.impacto > 0 ? 'rch-num lr__impacto' : 'rch-num lr__impacto lr__impacto--ok',
            opcoes: OPCOES.map((op) => {
                const p = precoDe(l, op);
                const off = op === 'minimo' && l.precoMinimo <= l.precoCardex;
                const ativo = s.opcao === op;
                return {
                    id: op,
                    rotulo: ROTULO_OPCAO[op],
                    classe: ativo ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op',
                    pressionado: ativo ? 'true' : 'false',
                    desativado: off,
                    titulo: off ? 'O preço do Cardex já cumpre o mínimo' : `${TITULO_OPCAO[op]}: ${euro(p)} · markup ${pct(markupDe(p, l.custoAtual))}`
                };
            }),
            precoProposto: euro(s.preco),
            precoClasse: s.opcao !== 'cardex' ? 'lr__proposto lr__proposto--novo' : 'lr__proposto',
            classe,
            aberta,
            expandido: aberta ? 'true' : 'false',
            detalhe: aberta ? this.detalheLinha(l) : null
        };
    }

    detalheLinha(l) {
        const c = this.sim.custos[l.produtoId];
        const qtd = l.quantidade || 0;
        const valores = c ? c.pontos.map((p) => p.valor) : [];
        const max = valores.length ? Math.max(...valores) : 1;
        const min = valores.length ? Math.min(...valores) : 0;
        const piso = min - (max - min || max * 0.1) * 0.6;
        return {
            opcoes: OPCOES.map((op) => {
                const s = simularLinha(l, op);
                const ativo = l.sim.opcao === op;
                const off = op === 'minimo' && l.precoMinimo <= l.precoCardex;
                let classe = 'opcao-p rch-clicavel';
                if (ativo) {
                    classe += ' opcao-p--ativa';
                }
                if (off) {
                    classe += ' opcao-p--off';
                }
                return {
                    id: op,
                    titulo: TITULO_OPCAO[op],
                    preco: euro(s.preco),
                    markup: `markup ${pct(s.markup)}`,
                    chip: `rch-chip rch-chip--${s.tom}`,
                    estado: TEXTO_TOM[s.tom],
                    margem: `${euro(s.margem)} de margem por ano`,
                    delta: op === 'cardex' ? 'preço em vigor' : `${euroSinal(s.ganho)} por ano face ao Cardex`,
                    classe,
                    desativado: off,
                    pressionado: ativo ? 'true' : 'false'
                };
            }),
            custos: c
                ? c.pontos.map((p, i) => ({
                    id: `c${i}`,
                    classe: `custo-c rch-dica${i === c.pontos.length - 1 ? ' custo-c--atual' : ''}${i >= c.pontos.length - 2 ? ' rch-dica--dir' : ''}`,
                    estilo: `height:${Math.max(6, ((p.valor - piso) / (max - piso)) * 100)}%;animation-delay:${i * 50}ms`,
                    dica: `${mesAno(p.mes)}: custo ${euro(p.valor)}`,
                    rotulo: mesCurto(p.mes)
                }))
                : [],
            custoTexto: c ? `Custo ${pctSinal(c.subida)} em 6 meses: ${c.motivo}.` : '',
            factos: [
                { id: 'q', rotulo: 'Volume anual', valor: `${numero(qtd)} un.`, det: `${numero(qtd / 12)} un. por mês` },
                { id: 'f', rotulo: 'Faturação no Cardex', valor: euro(qtd * l.precoCardex), det: 'por ano, ao preço atual' },
                { id: 'p', rotulo: 'PVP na loja', valor: euro(l.pvp), det: l.pvp ? `Cardex ${pctSinal((l.precoCardex / l.pvp - 1) * 100)} face ao PVP` : '' },
                { id: 'l', rotulo: 'Política da família', valor: `${pct(l.limiarVermelho, 0)} / ${pct(l.limiarVerde, 0)}`, det: 'markup mínimo / objetivo' }
            ],
            sap: l.codigoSap
        };
    }

    abrirLinha(event) {
        const id = event.currentTarget.dataset.id;
        this.linhaAberta = this.linhaAberta === id ? null : id;
    }

    focarLinha(event) {
        const id = event.currentTarget.dataset.id;
        this.kpiAtivo = null;
        this.filtroTom = 'todas';
        this.filtroFamilia = null;
        this.linhaAberta = id;
        this.flashLinha = null;
        this.depois(40, () => {
            const el = this.template.querySelector(`[data-linha="${id}"]`);
            if (el && el.scrollIntoView) {
                el.scrollIntoView({ behavior: reduzirMovimento() ? 'auto' : 'smooth', block: 'center' });
            }
            this.flashLinha = id;
            this.depois(1300, () => {
                this.flashLinha = null;
            });
        });
    }

    abrirArtigo(event) {
        this.navegar(event.currentTarget.dataset.id);
    }

    copiarSap(event) {
        this.copiar(event.currentTarget.dataset.sap, 'Código SAP copiado');
    }

    // ---------- faixa da simulação ----------
    get faixaSimulacao() {
        if (!this.simulando) {
            return null;
        }
        const r = this.resumo;
        const s = this.saude;
        return {
            texto: `${numero(r.alteradas)} ${r.alteradas === 1 ? 'preço simulado' : 'preços simulados'}`,
            ganho: `${euroSinal(r.ganho)} de margem por ano`,
            saude: `Saúde ${s.base} → ${s.pontuacao}`,
            saudeClasse: `rch-chip rch-chip--${s.tom}`,
            risco: r.impacto > 0 ? `${euro(r.impacto)} ainda em risco` : 'Sem margem em risco'
        };
    }

    get textoSimulacao() {
        const o = this.op;
        const r = this.resumo;
        const s = this.saude;
        const linhas = this.linhas
            .filter((l) => l.sim.opcao !== 'cardex')
            .map((l) => `• ${l.artigo} (SAP ${l.codigoSap}): ${euro(l.precoCardex)} → ${euro(l.sim.preco)} (${ROTULO_OPCAO[l.sim.opcao].toLowerCase()}) · markup ${pct(l.sim.markup)}`);
        return [
            `Simulação de preços · ${o.nome}`,
            ...linhas,
            `Margem extra: ${euroSinal(r.ganho)} por ano · saúde ${s.base} → ${s.pontuacao} (${s.estado})`
        ].join('\n');
    }

    get pedidoAgente() {
        const o = this.op;
        const base = `Cria a proposta de renovação do ${o.cardexAnterior || 'Cardex'} para ${o.conta}`;
        if (!this.simulando) {
            return `${base}, com o preço mínimo nas linhas em vermelho.`;
        }
        const linhas = this.linhas
            .filter((l) => l.sim.opcao !== 'cardex')
            .map((l) => `${l.artigo} a ${euro(l.sim.preco)}`);
        return `${base}, com estes preços: ${linhas.join('; ')}.`;
    }

    copiarSimulacao() {
        this.copiar(this.textoSimulacao, 'Resumo da simulação copiado');
    }

    tarefaSimulacao() {
        this.novoRegisto('Task', {
            WhatId: this.recordId,
            Subject: 'Rever os preços da renovação com a simulação',
            Description: this.textoSimulacao
        });
    }

    // ---------- Cardex e próximos passos ----------
    get temCardex() {
        return !!this.op.cardexAnteriorId;
    }

    get cardexTexto() {
        const d = this.op.cardexDiasParaFim;
        if (eVazio(d)) {
            return '';
        }
        return d < 0 ? `Terminou a ${data(this.op.cardexFim)}` : `Termina a ${data(this.op.cardexFim)} · faltam ${d} dias`;
    }

    get cardexClasse() {
        const d = this.op.cardexDiasParaFim;
        if (!eVazio(d) && d <= 30) {
            return 'rch-chip rch-chip--vermelho';
        }
        return !eVazio(d) && d <= 60 ? 'rch-chip rch-chip--amarelo' : 'rch-chip rch-chip--verde';
    }

    get vigencia() {
        const o = this.op;
        return o.vigenciaInicio ? `${data(o.vigenciaInicio)} – ${data(o.vigenciaFim)}` : 'Por definir';
    }

    get cronologia() {
        const o = this.op;
        const ini = this.sim.cardexInicio;
        if (!ini || !o.vigenciaFim) {
            return null;
        }
        const fimTotal = paraData(o.vigenciaFim);
        const total = diasEntre(ini, fimTotal) || 1;
        const pos = (d) => Math.max(0, Math.min(100, (diasEntre(ini, d) / total) * 100));
        const fimAtual = pos(o.cardexFim);
        const iniNova = o.vigenciaInicio ? pos(o.vigenciaInicio) : fimAtual;
        const hoje = this.sim.hoje;
        const anoAtual = paraData(o.cardexFim).getFullYear();
        return {
            atual: `width:${fimAtual}%`,
            feito: `width:${pos(hoje)}%`,
            nova: `left:${iniNova}%;width:${100 - iniNova}%`,
            hoje: `left:${pos(hoje)}%`,
            fecho: o.fecho ? `left:${pos(o.fecho)}%` : '',
            temFecho: !!o.fecho,
            dicaAtual: `${o.cardexAnterior || 'Cardex atual'}: ${data(ini)} – ${data(o.cardexFim)}`,
            dicaNova: `Vigência proposta: ${this.vigencia}`,
            dicaHoje: `Hoje · ${data(hoje)}`,
            dicaFecho: `Fecho previsto · ${data(o.fecho)}`,
            rotuloAtual: `Cardex ${anoAtual}`,
            rotuloNova: o.vigenciaInicio ? `Vigência ${paraData(o.vigenciaInicio).getFullYear()}` : 'Nova vigência'
        };
    }

    get passos() {
        const hoje = this.sim ? this.sim.hoje : new Date();
        return (this.dados ? this.dados.proximosPassos : []).map((p) => {
            const d = p.data ? paraData(p.data) : null;
            const delta = d ? diasEntre(hoje, d) : null;
            let classeData = 'rch-data';
            if (p.atrasada) {
                classeData += ' rch-data--atrasada';
            } else if (delta === 0) {
                classeData += ' rch-data--hoje';
            }
            let quandoClasse = 'rch-chip rch-chip--cinza';
            if (p.atrasada) {
                quandoClasse = 'rch-chip rch-chip--vermelho';
            } else if (delta !== null && delta <= 1) {
                quandoClasse = 'rch-chip rch-chip--amarelo';
            }
            return {
                ...p,
                dia: d ? d.getDate() : '—',
                mes: d ? mesCurto(d) : '',
                classeData,
                quandoClasse,
                quandoTexto: p.atrasada ? `Atrasada · ${relativo(delta)}` : relativo(delta) || 'Sem data'
            };
        });
    }

    get temPassos() {
        return this.passos.length > 0;
    }

    // ---------- versões ----------
    get temVersoes() {
        return !!this.dados && this.dados.versoes.length > 0;
    }

    get versoes() {
        const lista = this.dados.versoes;
        return lista.map((v, i) => {
            const ant = i > 0 ? lista[i - 1] : null;
            const atual = i === lista.length - 1;
            const aprov = APROVACAO[v.aprovacao]
                || (v.requerAprovacao
                    ? { texto: 'Requer aprovação', classe: 'rch-chip rch-chip--amarelo' }
                    : { texto: 'Dentro da política', classe: 'rch-chip rch-chip--verde' });
            const deltas = [];
            if (ant) {
                if (!eVazio(v.total) && !eVazio(ant.total)) {
                    const dt = v.total - ant.total;
                    deltas.push({ id: 't', texto: `${euroSinal(dt)} no total`, classe: dt >= 0 ? 'delta delta--pos' : 'delta delta--neg' });
                }
                if (!eVazio(v.markup) && !eVazio(ant.markup)) {
                    const dm = v.markup - ant.markup;
                    deltas.push({ id: 'm', texto: `${ppSinal(dm)} de markup`, classe: dm >= 0 ? 'delta delta--pos' : 'delta delta--neg' });
                }
                const dv = (v.linhasVermelho || 0) - (ant.linhasVermelho || 0);
                if (dv) {
                    deltas.push({ id: 'v', texto: `${dv > 0 ? '+' : '−'}${Math.abs(dv)} em vermelho`, classe: dv < 0 ? 'delta delta--pos' : 'delta delta--neg' });
                }
            }
            return {
                ...v,
                rotulo: `v${eVazio(v.numero) ? i + 1 : numero(v.numero)}`,
                estadoTexto: ESTADOS_QUOTE[v.estado] || v.estado,
                aprovTexto: aprov.texto,
                aprovClasse: aprov.classe,
                totalTexto: euroCurto(v.total),
                markupTexto: pct(v.markup),
                vermelhoTexto: `${numero(v.linhasVermelho || 0)} em vermelho`,
                descontoTexto: `${numero(v.linhasDesconto || 0)} com desconto acima`,
                criadaTexto: dataCurta(v.criada),
                classe: `versao rch-clicavel rch-elevar rch-entrada${atual ? ' versao--atual' : ''}`,
                estilo: `animation-delay:${i * 70}ms`,
                atual,
                deltas,
                temDeltas: deltas.length > 0
            };
        });
    }

    get passosProposta() {
        const r = this.resumo;
        const s = this.saude;
        const lista = [
            {
                id: 'p1',
                n: '1',
                titulo: 'Rever os preços em risco',
                texto: this.simulando
                    ? `${numero(r.alteradas)} preços simulados · saúde ${s.base} → ${s.pontuacao}`
                    : `${numero(r.vermelho)} artigos abaixo do mínimo com o custo atual`,
                feito: this.simulando,
                botao: this.simulando ? 'Rever simulação' : 'Abrir o simulador',
                icone: 'utility:magicwand',
                acao: 'simulador'
            },
            {
                id: 'p2',
                n: '2',
                titulo: 'Criar a proposta com o Agente Recheio',
                texto: 'O agente cria a proposta a partir do Cardex e aplica os preços revistos.',
                feito: false,
                botao: 'Copiar pedido para o agente',
                icone: 'utility:copy',
                acao: 'agente'
            },
            {
                id: 'p3',
                n: '3',
                titulo: 'Enviar para aprovação comercial',
                texto: this.aprovarAte
                    ? `Aprovar até ${dataCurta(this.aprovarAte)} para entrar no SAP antes de ${dataCurta(this.op.cardexFim)}.`
                    : 'A Comercial aprova as linhas fora da política.',
                feito: false,
                botao: 'Criar tarefa',
                icone: 'utility:add',
                acao: 'tarefa'
            }
        ];
        return lista.map((p) => ({ ...p, classe: p.feito ? 'passo-p passo-p--feito' : 'passo-p', numeroClasse: p.feito ? 'passo-p__n passo-p__n--feito' : 'passo-p__n' }));
    }

    acaoPasso(event) {
        this.executar(event.currentTarget.dataset.acao);
    }

    get classeLinhas() {
        return this.pulsar === 'linhas' ? 'rch-cartao rch-entrada atraso-2 rch-pulso' : 'rch-cartao rch-entrada atraso-2';
    }

    get classePassos() {
        return this.pulsar === 'passos' ? 'passos rch-pulso' : 'passos';
    }

    get classeVersoes() {
        return this.pulsar === 'versoes' ? 'rch-cartao rch-entrada atraso-3 rch-pulso' : 'rch-cartao rch-entrada atraso-3';
    }

    // ---------- ações reais ----------
    navegar(id) {
        if (!id) {
            return;
        }
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: id, actionName: 'view' }
        });
    }

    abrir(event) {
        event.preventDefault();
        event.stopPropagation();
        this.navegar(event.currentTarget.dataset.id);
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
        this.novoRegisto('Event', { WhatId: this.recordId, Subject: `Reunião de renovação · ${this.op.conta || ''}`.trim() });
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
                this.toast(mensagem, texto.length > 160 ? `${texto.slice(0, 157)}…` : texto);
                return true;
            })
            .catch(() => {
                this.toast('Copie manualmente', texto, 'info');
                return false;
            });
    }

    irPara(ancora) {
        this.depois(20, () => {
            const el = this.template.querySelector(`[data-ancora="${ancora}"]`);
            if (el && el.scrollIntoView) {
                el.scrollIntoView({ behavior: reduzirMovimento() ? 'auto' : 'smooth', block: ancora === 'kpis' ? 'start' : 'center' });
            }
        });
        this.pulsar = null;
        this.depois(40, () => {
            this.pulsar = ancora;
            this.depois(2400, () => {
                this.pulsar = null;
            });
        });
    }
}
