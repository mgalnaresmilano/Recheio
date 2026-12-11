import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import painel from '@salesforce/apex/RecheioContratoController.painel';
import gerarDocumento from '@salesforce/apex/RecheioContratoController.gerarDocumento';
import gerarRevisaoInterna from '@salesforce/apex/RecheioContratoController.gerarRevisaoInterna';
import enviarAssinatura from '@salesforce/apex/RecheioContratoController.enviarAssinatura';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import { euro, euroCurto, pct, numero, data, dataCurta, hora, relativo, mensagemErro, classeSemaforo } from 'c/recheioFormato';
import { animar, interpolar, reduzirMovimento } from 'c/recheioMovimento';

const DURACAO_CONTAGEM = 900;
const INTERVALO_ACOMPANHAR = 8000;
const LIMITE_ACOMPANHAR = 8 * 60 * 1000;
const MINUTOS_DOCUMENTO = 5;
const LINHAS_VISIVEIS = 10;
const ESCALA_MARKUP = 50;
const DIA = 24 * 60 * 60 * 1000;

const ANTES_DA_ASSINATURA = ['Draft', 'In Approval Process', 'Negotiating'];

const ASSINATURA = ['Por enviar', 'Enviado', 'Aberto pelo cliente', 'Assinado'];
const SAP = ['Pendente', 'Enviado', 'Confirmado'];

const AVISOS_ASSINATURA = {
    'Aberto pelo cliente': { titulo: 'O cliente abriu o envelope', variante: 'info' },
    Assinado: { titulo: 'Contrato assinado pelas duas partes', variante: 'success' },
    Recusado: { titulo: 'O cliente recusou o envelope', variante: 'warning' }
};

const PAINEIS = {
    valor: 'Valor anual do Cardex',
    margem: 'Margem do contrato',
    poupanca: 'Poupança do cliente',
    vigencia: 'Vigência e prazos'
};

const SEMAFOROS = [
    { id: 'Verde', rotulo: 'Verde', texto: 'No objetivo' },
    { id: 'Amarelo', rotulo: 'Amarelo', texto: 'Abaixo do objetivo' },
    { id: 'Vermelho', rotulo: 'Vermelho', texto: 'Abaixo do mínimo, aprovado' }
];

const COLUNAS = [
    { campo: 'artigo', rotulo: 'Artigo' },
    { campo: 'familia', rotulo: 'Família' },
    { campo: 'quantidade', rotulo: 'Qtd./ano', num: true },
    { campo: 'pvp', rotulo: 'PVP', num: true },
    { campo: 'preco', rotulo: 'Preço Cardex', num: true },
    { campo: 'desconto', rotulo: 'Desconto', num: true },
    { campo: 'total', rotulo: 'Total/ano', num: true },
    { campo: 'markup', rotulo: 'Markup', num: true }
];

const TOKENS = {
    CardexNome: 'Cardex',
    Cliente: 'Cliente',
    NIF: 'NIF',
    NumeroArtigos: 'N.º de artigos',
    Restaurantes: 'Estabelecimentos',
    VigenciaInicio: 'Início',
    VigenciaFim: 'Fim',
    Loja: 'Loja',
    Canal: 'Canal',
    TetoRevisao: 'Teto de revisão',
    PreAvisoRevisao: 'Pré-aviso de revisão',
    CondicaoPagamento: 'Pagamento',
    VolumeRappel: 'Volume do rappel',
    Rappel: 'Rappel',
    ValorAnual: 'Valor anual',
    PreAvisoRenovacao: 'Pré-aviso de renovação'
};

function eVazio(v) {
    return v === null || v === undefined;
}

function paraData(v) {
    if (!v) {
        return null;
    }
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s);
}

function hoje() {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
}

function diasAte(v) {
    const d = paraData(v);
    return d ? Math.round((d.getTime() - hoje().getTime()) / DIA) : null;
}

function somarDias(v, n) {
    const d = paraData(v);
    if (!d) {
        return null;
    }
    const r = new Date(d.getTime());
    r.setDate(r.getDate() + n);
    return r;
}

function dataHora(v) {
    return v ? `${data(v)} · ${hora(v)}` : '';
}

function tamanho(bytes) {
    if (!bytes) {
        return '';
    }
    return bytes >= 1048576 ? `${(bytes / 1048576).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB` : `${Math.round(bytes / 1024)} KB`;
}

function dias(n) {
    return `${numero(n)} ${Math.abs(n) === 1 ? 'dia' : 'dias'}`;
}

function semAcentos(s) {
    return String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function iniciais(nome) {
    return String(nome || '?')
        .split(/\s+/)
        .filter((p) => p.length > 2)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('');
}

export default class RecheioContrato360 extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    dados;
    erro;
    resultado;

    kpiAtivo = null;
    filtroSemaforo = 'todas';
    filtroFamilia = null;
    procura = '';
    ordem = 'total';
    ordemDesc = true;
    verTodas = false;
    filtroCategoria = null;
    procuraClausula = '';
    abertas = {};
    pulsar = null;
    progresso = 1;
    valoresDe = null;
    aAtualizar = false;
    horaAtualizacao = '';
    aEnviar = false;
    pedidoDocumento = null;
    pedidoInterna = null;

    _cancelar;
    _acompanhar;
    _desde = null;
    _timeouts = [];

    @wire(painel, { contratoId: '$recordId' })
    carregar(res) {
        this.resultado = res;
        if (res.data) {
            const antes = this.dados;
            this.dados = res.data;
            this.erro = undefined;
            this.horaAtualizacao = hora(new Date());
            if (!antes) {
                this.abertas = this.primeiraClausula();
            }
            this.avisarMudancas(antes, res.data);
            this.animarDesde(antes ? this.alvos(antes) : this.zeros(), DURACAO_CONTAGEM);
            this.acompanhar();
        } else if (res.error) {
            this.erro = mensagemErro(res.error);
            this.dados = undefined;
        }
    }

    // O agente lateral e as ações standard disparam um RefreshEvent.
    connectedCallback() {
        this._refresco = registerRefreshHandler(this, () => this.atualizar().then(() => true));
    }

    disconnectedCallback() {
        unregisterRefreshHandler(this._refresco);
        if (this._cancelar) {
            this._cancelar();
        }
        clearTimeout(this._acompanhar);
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

    atualizar(silencioso = false) {
        if (!this.resultado) {
            return Promise.resolve();
        }
        if (!silencioso) {
            this.aAtualizar = true;
        }
        const pausa = silencioso || reduzirMovimento() ? 0 : 700;
        return Promise.all([refreshApex(this.resultado), this.esperar(pausa)]).finally(() => {
            this.aAtualizar = false;
            this.horaAtualizacao = hora(new Date());
            // Sem dados novos o wire não volta a correr: o acompanhamento reagenda-se aqui.
            this.acompanhar();
        });
    }

    recomecarAcompanhamento() {
        this._desde = null;
    }

    get classeAtualizar() {
        return this.aAtualizar ? 'rch-botao-icone rch-botao-icone--a-rodar' : 'rch-botao-icone';
    }

    // ---------- acompanhamento ao vivo (documento, DocuSign, SAP) ----------
    get documentoPendente() {
        if (this.pdfCliente) {
            return false;
        }
        const criado = paraData(this.c.criadoEm);
        const recente = criado && Date.now() - criado.getTime() < MINUTOS_DOCUMENTO * 60 * 1000;
        return Boolean(this.pedidoDocumento || recente);
    }

    get internaPendente() {
        return Boolean(this.pedidoInterna) && !this.revisaoInterna;
    }

    get aAcompanhar() {
        if (!this.dados) {
            return false;
        }
        const c = this.c;
        const assinatura = c.estadoAssinatura === 'Enviado' || c.estadoAssinatura === 'Aberto pelo cliente';
        const sap = c.estado === 'Activated' && (c.estadoSap === 'Pendente' || c.estadoSap === 'Enviado');
        return assinatura || sap || this.documentoPendente || this.internaPendente;
    }

    acompanhar() {
        clearTimeout(this._acompanhar);
        if (!this.aAcompanhar) {
            this._desde = null;
            return;
        }
        const agora = Date.now();
        this._desde = this._desde || agora;
        if (agora - this._desde > LIMITE_ACOMPANHAR) {
            return;
        }
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._acompanhar = setTimeout(() => this.atualizar(true), INTERVALO_ACOMPANHAR);
    }

    avisarMudancas(antes, depois) {
        if (!antes) {
            return;
        }
        const a = antes.contrato;
        const d = depois.contrato;
        if (a.estadoAssinatura !== d.estadoAssinatura && AVISOS_ASSINATURA[d.estadoAssinatura]) {
            const aviso = AVISOS_ASSINATURA[d.estadoAssinatura];
            this.toast(aviso.titulo, d.estadoAssinatura === 'Assinado' ? `${d.nome} · Cardex ativo.` : d.nome, aviso.variante);
            this.realcar('assinatura');
        } else if (a.estadoSap !== d.estadoSap && d.estadoSap === 'Confirmado') {
            this.toast('Condições confirmadas em SAP/POS', d.referenciaSap ? `Referência ${d.referenciaSap}` : d.nome);
            this.realcar('assinatura');
        }
        const tinhaPdf = antes.documentos.some((x) => !x.interno && x.extensao === 'pdf');
        if (!tinhaPdf && this.pdfCliente) {
            this.pedidoDocumento = null;
            this.toast('Documento do contrato pronto', 'Word e PDF com a marca Recheio, prontos para DocuSign.');
            this.realcar('documentos');
        }
        const tinhaInterna = antes.documentos.some((x) => x.interno);
        if (!tinhaInterna && this.revisaoInterna) {
            this.pedidoInterna = null;
            this.toast('Revisão interna pronta', 'Custos, margens e semáforo por artigo. Só para a equipa Recheio.');
            this.realcar('documentos');
        }
    }

    // ---------- contagens animadas ----------
    alvos(d = this.dados) {
        if (!d) {
            return { valor: 0, margem: 0, poupanca: 0, dias: 0 };
        }
        const c = d.contrato;
        return {
            valor: c.valorAnual || 0,
            margem: c.margem || 0,
            poupanca: c.poupanca || 0,
            dias: Math.abs(this.vigencia(c).dias || 0)
        };
    }

    zeros() {
        return { valor: 0, margem: 0, poupanca: 0, dias: 0 };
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

    get c() {
        return this.dados ? this.dados.contrato : {};
    }

    get linhas() {
        return this.dados ? this.dados.linhas : [];
    }

    get clausulas() {
        return this.dados ? this.dados.clausulas : [];
    }

    get subtitulo() {
        const c = this.c;
        return [c.numero ? `Contrato n.º ${c.numero}` : null, c.conta, c.canal, c.loja ? `Loja ${c.loja}` : null].filter(Boolean).join(' · ');
    }

    vigencia(c) {
        const paraInicio = diasAte(c.inicio);
        const paraFim = eVazio(c.diasFim) ? diasAte(c.fim) : c.diasFim;
        const inicio = paraData(c.inicio);
        const fim = paraData(c.fim);
        const total = inicio && fim ? Math.max(1, (fim.getTime() - inicio.getTime()) / DIA) : 365;
        if (!eVazio(paraInicio) && paraInicio > 0) {
            return { fase: 'antes', dias: paraInicio, decorrido: 0, total };
        }
        if (!eVazio(paraFim) && paraFim < 0) {
            return { fase: 'fim', dias: paraFim, decorrido: 100, total };
        }
        const decorrido = eVazio(paraFim) ? 0 : Math.max(0, Math.min(100, ((total - paraFim) / total) * 100));
        return { fase: 'vigente', dias: paraFim, decorrido, total };
    }

    get vig() {
        return this.vigencia(this.c);
    }

    get pdfCliente() {
        return this.dados ? this.dados.documentos.find((d) => !d.interno && d.extensao === 'pdf') : null;
    }

    get revisaoInterna() {
        return this.dados ? this.dados.documentos.find((d) => d.interno && d.extensao === 'pdf') || this.dados.documentos.find((d) => d.interno) : null;
    }

    // ---------- cabeçalho ----------
    get chips() {
        const c = this.c;
        const v = this.vig;
        const out = [];
        if (c.estadoAssinatura) {
            out.push({ id: 'assinatura', alvo: 'assinatura', texto: `DocuSign · ${c.estadoAssinatura}`, dica: 'Envelope de assinatura do cliente e da Recheio.' });
        }
        if (c.estadoSap && c.estado === 'Activated') {
            out.push({ id: 'sap', alvo: 'assinatura', texto: `SAP/POS · ${c.estadoSap}`, dica: 'Condições do Cardex nos sistemas de caixa das lojas.' });
        }
        if (!eVazio(v.dias)) {
            let texto = `Termina em ${dias(v.dias)}`;
            if (v.fase === 'antes') {
                texto = `Começa em ${dias(v.dias)}`;
            } else if (v.fase === 'fim') {
                texto = 'Vigência terminada';
            }
            out.push({ id: 'vigencia', alvo: 'vigencia', texto, dica: `Vigência de ${data(c.inicio)} a ${data(c.fim)}. Clique para ver os prazos.` });
        }
        return out.map((x) => ({ ...x, classe: 'rch-chip rch-chip-int rch-dica rch-dica--dir' }));
    }

    clicarChip(event) {
        const alvo = event.currentTarget.dataset.alvo;
        if (PAINEIS[alvo]) {
            this.kpiAtivo = alvo;
            this.irPara('kpis');
        } else {
            this.irPara(alvo);
        }
    }

    // ---------- KPIs ----------
    get kpis() {
        if (!this.dados) {
            return [];
        }
        const c = this.c;
        const a = this.animados;
        const v = this.vig;
        const fams = this.familias.slice(0, 8);
        const maxFam = Math.max(1, ...fams.map((f) => f.total));
        const s = this.semaforos;
        const total = this.linhas.length || 1;
        let valorDias = '—';
        let rotuloDias = 'Vigência';
        let detDias = 'Sem datas de vigência';
        if (!eVazio(v.dias)) {
            valorDias = v.fase === 'fim' ? 'Terminado' : `${Math.round(a.dias)} ${v.dias === 1 ? 'dia' : 'dias'}`;
            rotuloDias = v.fase === 'antes' ? 'Até ao início' : 'Até ao fim';
            detDias = `${data(c.inicio)} → ${data(c.fim)} · ${numero(c.termo || 12)} meses`;
        }
        const lista = [
            {
                id: 'valor',
                icone: 'utility:moneybag',
                rotulo: 'Valor anual do Cardex',
                valor: euroCurto(a.valor),
                det: `${numero(c.artigos || this.linhas.length)} artigos · PVP ${euroCurto(c.valorPvp)}`,
                mini: fams.map((f) => ({ id: f.nome, classe: 'mini-barra', estilo: `height:${Math.max(10, (f.total / maxFam) * 100)}%` }))
            },
            {
                id: 'margem',
                icone: 'utility:trending',
                rotulo: 'Margem bruta',
                valor: pct(a.margem),
                det: `Markup ${pct(c.markup)} · ${euroCurto(c.margemValor)} por ano`,
                tom: c.linhasVermelho > 0 ? 'alerta' : '',
                pilha: s.map((x) => ({ id: x.id, classe: `pilha__seg pilha__seg--${x.id.toLowerCase()}`, estilo: `width:${(x.n / total) * 100}%` }))
            },
            {
                id: 'poupanca',
                icone: 'utility:currency',
                rotulo: 'Poupança do cliente',
                valor: euroCurto(a.poupanca),
                det: `${pct(c.descontoMedio)} abaixo do PVP em média`,
                barra: true,
                barraEstilo: `width:${Math.min(100, ((c.descontoMedio || 0) / 15) * 100)}%`,
                barraClasse: 'rch-barra-prog__valor'
            },
            {
                id: 'vigencia',
                icone: 'utility:event',
                rotulo: rotuloDias,
                valor: valorDias,
                det: detDias,
                tom: v.fase === 'vigente' && v.dias <= 60 ? 'perigo' : '',
                barra: true,
                barraEstilo: `width:${v.decorrido}%`,
                barraClasse: v.fase === 'vigente' && v.dias <= 60 ? 'rch-barra-prog__valor rch-barra-prog__valor--perigo' : 'rch-barra-prog__valor'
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
                expandido: ativo ? 'true' : 'false',
                estilo: `animation-delay:${i * 60}ms`,
                mais: ativo ? 'Fechar detalhe' : 'Ver detalhe',
                iconeMais: ativo ? 'utility:chevronup' : 'utility:chevrondown'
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

    // ---------- agregados ----------
    get familias() {
        const mapa = new Map();
        this.linhas.forEach((l) => {
            const nome = l.familia || 'Outros';
            const f = mapa.get(nome) || { nome, total: 0, custo: 0, n: 0, poupanca: 0 };
            f.total += l.total || 0;
            f.custo += (l.custo || 0) * (l.quantidade || 0);
            f.poupanca += Math.max(0, ((l.pvp || 0) - (l.preco || 0)) * (l.quantidade || 0));
            f.n += 1;
            mapa.set(nome, f);
        });
        return [...mapa.values()].sort((a, b) => b.total - a.total);
    }

    get semaforos() {
        return SEMAFOROS.map((s) => {
            const ls = this.linhas.filter((l) => l.semaforo === s.id);
            return { ...s, n: ls.length, total: ls.reduce((t, l) => t + (l.total || 0), 0) };
        });
    }

    poupancaLinha(l) {
        return Math.max(0, ((l.pvp || 0) - (l.preco || 0)) * (l.quantidade || 0));
    }

    // ---------- painel de detalhe ----------
    get detalhe() {
        if (!this.kpiAtivo || !this.dados) {
            return null;
        }
        const id = this.kpiAtivo;
        const c = this.c;
        const subs = {
            valor: `${numero(this.linhas.length)} artigos do Anexo I com os preços líquidos aprovados na proposta ${c.propostaNumero || ''}`.trim(),
            margem: 'Margem com o custo de hoje e o volume anual previsto, artigo a artigo',
            poupanca: 'O que o cliente poupa face ao PVP e o rappel por volume',
            vigencia: `Datas do contrato e prazos das cláusulas · ${c.conta || ''}`
        };
        return {
            id,
            titulo: PAINEIS[id],
            sub: subs[id],
            valor: id === 'valor',
            margem: id === 'margem',
            poupanca: id === 'poupanca',
            vigencia: id === 'vigencia'
        };
    }

    get statsValor() {
        const c = this.c;
        return [
            { id: 'v', rotulo: 'Valor anual', valor: euro(c.valorAnual), det: 'Preços líquidos × volume' },
            { id: 'p', rotulo: 'Valor a PVP', valor: euro(c.valorPvp), det: 'Mesmo volume ao preço de loja' },
            { id: 'a', rotulo: 'Artigos', valor: numero(this.linhas.length), det: `${numero(this.familias.length)} famílias` },
            { id: 'm', rotulo: 'Valor médio por artigo', valor: euro((c.valorAnual || 0) / (this.linhas.length || 1)), det: 'Por ano' }
        ].map((s) => ({ ...s, classe: 'rch-stat' }));
    }

    get barrasFamilia() {
        const fams = this.familias;
        const max = Math.max(1, ...fams.map((f) => f.total));
        const total = fams.reduce((t, f) => t + f.total, 0) || 1;
        return fams.map((f) => {
            const margem = f.total ? ((f.total - f.custo) / f.total) * 100 : 0;
            const ativa = this.filtroFamilia === f.nome;
            return {
                ...f,
                classe: ativa ? 'barra-h rch-linha-int barra-h--ativa' : 'barra-h rch-linha-int',
                estilo: `width:${(f.total / max) * 100}%`,
                totalTxt: euroCurto(f.total),
                quota: pct((f.total / total) * 100, 0),
                meta: `${numero(f.n)} ${f.n === 1 ? 'artigo' : 'artigos'} · margem ${pct(margem)}`,
                dica: `${f.nome}: ${euro(f.total)} por ano, ${numero(f.n)} artigos, margem ${pct(margem)}. Clique para filtrar as linhas.`
            };
        });
    }

    get maioresArtigos() {
        const ls = [...this.linhas].sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 6);
        return ls.map((l) => ({
            id: l.id,
            produtoId: l.produtoId,
            artigo: l.artigo,
            imagem: l.imagem,
            meta: `${numero(l.quantidade)} × ${euro(l.preco)}`,
            valor: euroCurto(l.total)
        }));
    }

    get statsMargem() {
        const c = this.c;
        return [
            { id: 'mv', rotulo: 'Margem bruta', valor: euro(c.margemValor), det: `${pct(c.margem)} sobre a venda`, classe: 'rch-stat rch-stat--pos' },
            { id: 'mk', rotulo: 'Markup', valor: pct(c.markup), det: 'Sobre o custo', classe: 'rch-stat' },
            { id: 'cu', rotulo: 'Custo total', valor: euro(c.custo), det: 'Custo de hoje × volume', classe: 'rch-stat' },
            {
                id: 'lv',
                rotulo: 'Abaixo do mínimo',
                valor: `${numero(c.linhasVermelho || 0)} artigos`,
                det: 'Aprovados pela Comercial',
                classe: c.linhasVermelho > 0 ? 'rch-stat rch-stat--alerta' : 'rch-stat'
            }
        ];
    }

    get barrasSemaforo() {
        const total = this.linhas.length || 1;
        return this.semaforos.map((s) => {
            const ativa = this.filtroSemaforo === s.id;
            return {
                ...s,
                classe: ativa ? 'barra-h rch-linha-int barra-h--ativa' : 'barra-h rch-linha-int',
                ponto: `rch-ponto rch-ponto--${s.id.toLowerCase()}`,
                barraClasse: `barra-h__valor barra-h__valor--${s.id.toLowerCase()}`,
                estilo: `width:${(s.n / total) * 100}%`,
                meta: `${numero(s.n)} artigos · ${euroCurto(s.total)}`,
                dica: `${s.texto}: ${numero(s.n)} artigos. Clique para ver só estas linhas.`
            };
        });
    }

    get aprovacao() {
        const c = this.c;
        return {
            por: c.aprovadoPor || 'Dentro da política de margens',
            quando: c.dataAprovacao ? dataHora(c.dataAprovacao) : '',
            justificacao: c.justificacao,
            concorrente: c.concorrente
        };
    }

    get statsPoupanca() {
        const c = this.c;
        const rappelValor = ((c.valorAnual || 0) * (c.rappel || 0)) / 100;
        return [
            { id: 'pa', rotulo: 'Poupança anual', valor: euro(c.poupanca), det: 'Face ao PVP', classe: 'rch-stat rch-stat--pos' },
            { id: 'dm', rotulo: 'Desconto médio', valor: pct(c.descontoMedio), det: `${numero(c.linhasDesconto || 0)} artigos com desconto forte`, classe: 'rch-stat' },
            { id: 'rp', rotulo: 'Rappel', valor: pct(c.rappel), det: `A partir de ${euroCurto(c.volumeRappel)} por ano`, classe: 'rch-stat' },
            { id: 'rv', rotulo: 'Rappel ao ritmo atual', valor: euro(rappelValor), det: 'Se atingir o volume', classe: 'rch-stat' }
        ];
    }

    get maioresPoupancas() {
        const ls = this.linhas
            .map((l) => ({ l, p: this.poupancaLinha(l) }))
            .filter((x) => x.p > 0)
            .sort((a, b) => b.p - a.p)
            .slice(0, 6);
        const max = Math.max(1, ...ls.map((x) => x.p));
        return ls.map(({ l, p }) => ({
            id: l.id,
            produtoId: l.produtoId,
            artigo: l.artigo,
            meta: `${euro(l.pvp)} → ${euro(l.preco)} · −${pct(l.desconto)}`,
            valor: euroCurto(p),
            estilo: `width:${(p / max) * 100}%`
        }));
    }

    get rappel() {
        const c = this.c;
        if (!c.volumeRappel) {
            return null;
        }
        const quota = Math.min(100, ((c.valorAnual || 0) / c.volumeRappel) * 100);
        const falta = Math.max(0, c.volumeRappel - (c.valorAnual || 0));
        return {
            estilo: `width:${quota}%`,
            quota: pct(quota, 0),
            texto:
                falta > 0
                    ? `O volume previsto (${euroCurto(c.valorAnual)}) fica a ${euroCurto(falta)} do escalão de ${euroCurto(c.volumeRappel)}.`
                    : `O volume previsto já ultrapassa o escalão de ${euroCurto(c.volumeRappel)}.`
        };
    }

    get statsVigencia() {
        const c = this.c;
        const v = this.vig;
        return [
            { id: 'in', rotulo: 'Início', valor: data(c.inicio), det: relativo(diasAte(c.inicio)), classe: 'rch-stat' },
            { id: 'fi', rotulo: 'Fim', valor: data(c.fim), det: relativo(diasAte(c.fim)), classe: 'rch-stat' },
            { id: 'te', rotulo: 'Termo', valor: `${numero(c.termo || 12)} meses`, det: 'Renovação por novo Cardex', classe: 'rch-stat' },
            { id: 'de', rotulo: 'Decorrido', valor: pct(v.decorrido, 0), det: v.fase === 'antes' ? 'Ainda não começou' : 'Da vigência', classe: 'rch-stat' }
        ];
    }

    get marcos() {
        const c = this.c;
        const lista = [
            { id: 'criado', quando: c.criadoEm, titulo: 'Contrato criado', meta: `A partir da proposta ${c.propostaNumero || ''}`.trim() },
            { id: 'aprovado', quando: c.dataAprovacao, titulo: 'Condições aprovadas', meta: c.aprovadoPor ? `Por ${c.aprovadoPor}` : 'Comercial' },
            { id: 'enviado', quando: c.envioAssinatura, titulo: 'Enviado para assinatura', meta: 'Envelope DocuSign' },
            { id: 'assinado', quando: c.dataAssinatura, titulo: 'Assinado pelas duas partes', meta: [c.clienteAssinou, c.recheioAssinou].filter(Boolean).join(' e ') },
            { id: 'inicio', quando: c.inicio, titulo: 'Início da vigência', meta: 'Os preços do Cardex passam a valer nas lojas' },
            {
                id: 'revisao',
                quando: c.inicio ? somarDias(c.inicio, 182) : null,
                titulo: 'Revisão de preços possível',
                meta: `Até ${pct(c.tetoRevisao, 0)}, com ${numero(c.preAvisoRevisao || 30)} dias de pré-aviso`
            },
            {
                id: 'preaviso',
                quando: c.fim ? somarDias(c.fim, -(c.preAvisoRenovacao || 60)) : null,
                titulo: 'Pré-aviso de renovação',
                meta: `${numero(c.preAvisoRenovacao || 60)} dias antes do fim: preparar o Cardex seguinte`
            },
            { id: 'fim', quando: c.fim, titulo: 'Fim da vigência', meta: `Termo de ${numero(c.termo || 12)} meses` }
        ];
        return lista
            .filter((m) => m.quando)
            .map((m) => {
                const d = paraData(m.quando);
                const n = Math.round((new Date(d.getTime()).setHours(12, 0, 0, 0) - hoje().getTime()) / DIA);
                let classe = 'rch-data';
                if (n === 0) {
                    classe += ' rch-data--hoje';
                }
                return {
                    ...m,
                    dia: d.getDate(),
                    mes: dataCurta(d).split(' ')[1],
                    ano: d.getFullYear(),
                    relativo: relativo(n),
                    passado: n < 0,
                    classeData: classe,
                    classe: n < 0 ? 'marco marco--passado' : 'marco'
                };
            })
            .sort((a, b) => paraData(a.quando) - paraData(b.quando));
    }

    filtrarFamilia(event) {
        const nome = event.currentTarget.dataset.familia;
        this.filtroFamilia = this.filtroFamilia === nome ? null : nome;
        this.verTodas = false;
        this.irPara('linhas');
    }

    filtrarSemaforoDetalhe(event) {
        const id = event.currentTarget.dataset.semaforo;
        this.filtroSemaforo = this.filtroSemaforo === id ? 'todas' : id;
        this.verTodas = false;
        this.irPara('linhas');
    }

    teclaLinhaInt(event) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.currentTarget.click();
        }
    }

    // ---------- assinatura e SAP ----------
    get passosAssinatura() {
        const atual = ASSINATURA.indexOf(this.c.estadoAssinatura);
        return ASSINATURA.map((e, i) => {
            let estado = 'futuro';
            if (i < atual || (i === atual && i === ASSINATURA.length - 1)) {
                estado = 'feito';
            } else if (i === atual) {
                estado = 'atual';
            }
            return { id: e, rotulo: e, classe: `etapa etapa--${estado}`, feito: estado === 'feito' };
        });
    }

    get recusado() {
        return this.c.estadoAssinatura === 'Recusado';
    }

    get signatarios() {
        const c = this.c;
        const estado = c.estadoAssinatura;
        let cliente = 'Ainda não enviado';
        let recheio = 'Ainda não enviado';
        let tomCliente = 'cinza';
        let tomRecheio = 'cinza';
        if (estado === 'Enviado') {
            cliente = 'Email DocuSign enviado';
            recheio = 'Assina depois do cliente';
            tomCliente = 'amarelo';
        } else if (estado === 'Aberto pelo cliente') {
            cliente = 'Abriu o envelope';
            recheio = 'Assina depois do cliente';
            tomCliente = 'amarelo';
        } else if (estado === 'Assinado') {
            cliente = `Assinou a ${data(c.clienteAssinouEm || c.dataAssinatura)}`;
            recheio = `Assinou a ${data(c.recheioAssinouEm || c.dataAssinatura)}`;
            tomCliente = 'verde';
            tomRecheio = 'verde';
        } else if (estado === 'Recusado') {
            cliente = 'Recusou o envelope';
            tomCliente = 'vermelho';
        }
        return [
            {
                id: 'cliente',
                papel: 'Cliente',
                nome: c.clienteAssinou || c.decisor || 'Decisor por indicar',
                registo: c.decisorId,
                cargo: [c.decisorCargo, c.decisorEmail].filter(Boolean).join(' · '),
                estado: cliente,
                classe: `rch-chip rch-chip--${tomCliente}`,
                iniciais: iniciais(c.clienteAssinou || c.decisor)
            },
            {
                id: 'recheio',
                papel: 'Recheio',
                nome: c.recheioAssinou || c.signatario || 'Signatário por indicar',
                registo: c.signatarioId,
                cargo: c.signatarioCargo || 'Recheio Cash & Carry, S.A.',
                estado: recheio,
                classe: `rch-chip rch-chip--${tomRecheio}`,
                iniciais: iniciais(c.recheioAssinou || c.signatario)
            }
        ];
    }

    get passosSap() {
        const c = this.c;
        const atual = c.estado === 'Activated' ? SAP.indexOf(c.estadoSap) : -1;
        return SAP.map((e, i) => {
            let estado = 'futuro';
            if (i < atual || (i === atual && i === SAP.length - 1)) {
                estado = 'feito';
            } else if (i === atual) {
                estado = 'atual';
            }
            return { id: e, rotulo: e, classe: `etapa etapa--${estado}`, feito: estado === 'feito' };
        });
    }

    get textoSap() {
        const c = this.c;
        if (c.estado !== 'Activated') {
            return 'As condições seguem para SAP/POS quando o Cardex fica ativo.';
        }
        const ref = c.referenciaSap ? ` · referência ${c.referenciaSap}` : '';
        return c.envioSap ? `Enviado a ${dataHora(c.envioSap)}${ref}` : `A preparar o envio${ref}`;
    }

    get envelope() {
        const c = this.c;
        if (!c.envelope) {
            return 'O envelope é criado ao enviar para assinatura.';
        }
        return `Envelope ${c.envelope.slice(0, 8)}… · enviado a ${dataHora(c.envioAssinatura)}`;
    }

    get porAssinar() {
        return Boolean(this.dados) && ANTES_DA_ASSINATURA.includes(this.c.estado);
    }

    get mostrarEnviar() {
        return this.porAssinar && Boolean(this.pdfCliente);
    }

    get semDocumentoParaEnviar() {
        return this.porAssinar && !this.pdfCliente && !this.documentoPendente;
    }

    get rotuloEnviar() {
        return this.aEnviar ? 'A enviar…' : 'Enviar para assinatura';
    }

    // ---------- documentos ----------
    get documentos() {
        if (!this.dados) {
            return [];
        }
        return this.dados.documentos.map((d) => ({
            ...d,
            icone: d.extensao === 'pdf' ? 'doctype:pdf' : 'doctype:word',
            meta: [d.extensao ? d.extensao.toUpperCase() : null, tamanho(d.tamanho), d.criado ? dataHora(d.criado) : null].filter(Boolean).join(' · '),
            chip: d.interno ? 'Uso interno' : 'Para o cliente',
            chipClasse: d.interno ? 'rch-chip rch-chip--amarelo' : 'rch-chip rch-chip--verde'
        }));
    }

    get temDocumentos() {
        return this.documentos.length > 0;
    }

    get mostrarGerar() {
        return !this.pdfCliente && !this.documentoPendente;
    }

    get mostrarInterna() {
        return Boolean(this.pdfCliente) && !this.revisaoInterna && !this.internaPendente;
    }

    get textoDocumentos() {
        if (this.documentoPendente) {
            return 'A gerar o Word e o PDF com o modelo Microsoft 365 da Recheio…';
        }
        if (this.internaPendente) {
            return 'A gerar a revisão interna com custos e margens…';
        }
        return this.dados && this.dados.documentoGerado ? `Versão CLM gerada a ${dataHora(this.dados.documentoGerado)}` : 'Ainda sem documento gerado.';
    }

    get modelo() {
        return this.c.modelo ? this.c.modelo.replace(/_/g, ' ') : 'Contrato Cardex Recheio';
    }

    abrirDocumento(event) {
        this.preVisualizar(event.currentTarget.dataset.id);
    }

    preVisualizar(id) {
        if (!id) {
            return;
        }
        this[NavigationMixin.Navigate]({
            type: 'standard__namedPage',
            attributes: { pageName: 'filePreview' },
            state: { selectedRecordId: id }
        });
    }

    gerar() {
        this.pedidoDocumento = Date.now();
        this.recomecarAcompanhamento();
        return gerarDocumento({ contratoId: this.recordId })
            .then(() => {
                this.toast('A gerar o documento', 'O Word e o PDF aparecem aqui dentro de segundos.', 'info');
                return this.atualizar(true);
            })
            .catch((e) => {
                this.pedidoDocumento = null;
                this.toast('Não foi possível gerar o documento', mensagemErro(e), 'error');
            });
    }

    gerarInterna() {
        this.pedidoInterna = Date.now();
        this.recomecarAcompanhamento();
        return gerarRevisaoInterna({ contratoId: this.recordId })
            .then(() => {
                this.toast('A gerar a revisão interna', 'Custos e margens por artigo, só para a equipa Recheio.', 'info');
                return this.atualizar(true);
            })
            .catch((e) => {
                this.pedidoInterna = null;
                this.toast('Não foi possível gerar a revisão interna', mensagemErro(e), 'error');
            });
    }

    enviar() {
        this.aEnviar = true;
        this.recomecarAcompanhamento();
        return enviarAssinatura({ contratoId: this.recordId })
            .then(() => {
                this.toast('Enviado para assinatura', `Envelope DocuSign para ${this.c.decisor || 'o cliente'}. O estado atualiza-se aqui.`);
                this.realcar('assinatura');
                return this.atualizar(true);
            })
            .catch((e) => {
                this.toast('Não foi possível enviar para assinatura', mensagemErro(e), 'error');
            })
            .finally(() => {
                this.aEnviar = false;
            });
    }

    // ---------- linhas do Cardex ----------
    get filtrosSemaforo() {
        const contas = { todas: this.linhas.length };
        this.semaforos.forEach((s) => {
            contas[s.id] = s.n;
        });
        return [{ id: 'todas', rotulo: 'Todas' }, ...SEMAFOROS].map((f) => ({
            ...f,
            conta: numero(contas[f.id]),
            classe: this.filtroSemaforo === f.id ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op',
            pressionado: this.filtroSemaforo === f.id ? 'true' : 'false'
        }));
    }

    filtrarSemaforo(event) {
        this.filtroSemaforo = event.currentTarget.dataset.id;
        this.verTodas = false;
    }

    get filtrosFamilia() {
        return this.familias.map((f) => ({
            id: f.nome,
            rotulo: f.nome,
            conta: numero(f.n),
            classe: this.filtroFamilia === f.nome ? 'chip-fam chip-fam--ativo' : 'chip-fam',
            pressionado: this.filtroFamilia === f.nome ? 'true' : 'false'
        }));
    }

    filtrarFamiliaChip(event) {
        const nome = event.currentTarget.dataset.familia;
        this.filtroFamilia = this.filtroFamilia === nome ? null : nome;
        this.verTodas = false;
    }

    procurar(event) {
        this.procura = event.target.value || '';
        this.verTodas = false;
    }

    limparFiltros() {
        this.filtroSemaforo = 'todas';
        this.filtroFamilia = null;
        this.procura = '';
    }

    get temFiltros() {
        return this.filtroSemaforo !== 'todas' || Boolean(this.filtroFamilia) || Boolean(this.procura);
    }

    get colunas() {
        return COLUNAS.map((col) => {
            const ativa = this.ordem === col.campo;
            let ordenacao = 'none';
            if (ativa) {
                ordenacao = this.ordemDesc ? 'descending' : 'ascending';
            }
            return {
                ...col,
                classe: col.num ? 'tab__th tab__th--num' : 'tab__th',
                botao: ativa ? 'tab__ordem tab__ordem--ativa' : 'tab__ordem',
                icone: ativa && !this.ordemDesc ? 'utility:arrowup' : 'utility:arrowdown',
                ordenacao,
                ativa
            };
        });
    }

    ordenar(event) {
        const campo = event.currentTarget.dataset.campo;
        if (this.ordem === campo) {
            this.ordemDesc = !this.ordemDesc;
        } else {
            this.ordem = campo;
            this.ordemDesc = !(campo === 'artigo' || campo === 'familia');
        }
    }

    get linhasFiltradas() {
        const termo = semAcentos(this.procura.trim());
        const campo = this.ordem;
        const sinal = this.ordemDesc ? -1 : 1;
        return this.linhas
            .filter((l) => this.filtroSemaforo === 'todas' || l.semaforo === this.filtroSemaforo)
            .filter((l) => !this.filtroFamilia || (l.familia || 'Outros') === this.filtroFamilia)
            .filter((l) => !termo || semAcentos(`${l.artigo} ${l.codigo} ${l.familia}`).includes(termo))
            .sort((a, b) => {
                const x = a[campo];
                const y = b[campo];
                if (typeof x === 'string' || typeof y === 'string') {
                    return sinal * String(x || '').localeCompare(String(y || ''), 'pt');
                }
                return sinal * ((x || 0) - (y || 0));
            });
    }

    get linhasVista() {
        const todas = this.linhasFiltradas;
        const visiveis = this.verTodas ? todas : todas.slice(0, LINHAS_VISIVEIS);
        return visiveis.map((l, i) => {
            const margem = l.preco ? ((l.preco - (l.custo || 0)) / l.preco) * 100 : 0;
            const tom = String(l.semaforo || '').toLowerCase();
            return {
                ...l,
                chave: l.id,
                iniciais: iniciais(l.artigo),
                semImagem: !l.imagem,
                meta: [l.codigo ? `SAP ${l.codigo}` : null, l.unidade].filter(Boolean).join(' · '),
                qtdTxt: numero(l.quantidade),
                pvpTxt: euro(l.pvp),
                precoTxt: euro(l.preco),
                descontoTxt: l.desconto ? `−${pct(l.desconto)}` : '—',
                totalTxt: euro(l.total),
                markupTxt: pct(l.markup),
                semaforoClasse: classeSemaforo(l.semaforo),
                semaforoTexto: l.semaforo || '—',
                barraClasse: `marg__valor marg__valor--${tom || 'cinza'}`,
                barraEstilo: `width:${Math.max(4, Math.min(100, ((l.markup || 0) / ESCALA_MARKUP) * 100))}%`,
                dica: `Custo ${euro(l.custo)} · margem ${pct(margem)} · markup ${pct(l.markup)} · poupança do cliente ${euro(this.poupancaLinha(l))}/ano`,
                classe: `tab__linha rch-linha-int${i < 12 ? ` entrada-${Math.min(i, 8)}` : ''}`
            };
        });
    }

    get semLinhas() {
        return this.linhasFiltradas.length === 0;
    }

    get resumoLinhas() {
        const ls = this.linhasFiltradas;
        const total = ls.reduce((t, l) => t + (l.total || 0), 0);
        const custo = ls.reduce((t, l) => t + (l.custo || 0) * (l.quantidade || 0), 0);
        const margem = total ? ((total - custo) / total) * 100 : 0;
        return {
            texto: `${numero(ls.length)} de ${numero(this.linhas.length)} artigos`,
            total: euro(total),
            margem: pct(margem)
        };
    }

    get temMais() {
        return this.linhasFiltradas.length > LINHAS_VISIVEIS;
    }

    get rotuloVerTodas() {
        return this.verTodas ? 'Mostrar menos' : `Ver as ${numero(this.linhasFiltradas.length)} linhas`;
    }

    alternarTodas() {
        this.verTodas = !this.verTodas;
    }

    abrirProduto(event) {
        this.navegar(event.currentTarget.dataset.produto);
    }

    teclaProduto(event) {
        if (event.key === 'Enter') {
            this.navegar(event.currentTarget.dataset.produto);
        }
    }

    // ---------- cláusulas ----------
    primeiraClausula() {
        const primeira = this.dados && this.dados.clausulas[0];
        return primeira ? { [primeira.id]: true } : {};
    }

    get filtrosCategoria() {
        const contas = new Map();
        this.clausulas.forEach((c) => contas.set(c.categoria, (contas.get(c.categoria) || 0) + 1));
        return [{ id: 'todas', rotulo: 'Todas', n: this.clausulas.length }, ...[...contas.entries()].map(([id, n]) => ({ id, rotulo: id, n }))].map((f) => {
            const ativo = (this.filtroCategoria || 'todas') === f.id;
            return { ...f, conta: numero(f.n), classe: ativo ? 'rch-seg__op rch-seg__op--ativo' : 'rch-seg__op', pressionado: ativo ? 'true' : 'false' };
        });
    }

    filtrarCategoria(event) {
        const id = event.currentTarget.dataset.id;
        this.filtroCategoria = id === 'todas' ? null : id;
    }

    procurarClausula(event) {
        this.procuraClausula = event.target.value || '';
    }

    get seccoes() {
        const termo = semAcentos(this.procuraClausula.trim());
        const grupos = [];
        const porCategoria = new Map();
        this.clausulas.forEach((c) => {
            if (this.filtroCategoria && c.categoria !== this.filtroCategoria) {
                return;
            }
            const textoPlano = semAcentos(`${c.titulo} ${String(c.texto || '').replace(/<[^>]+>/g, ' ')}`);
            if (termo && !textoPlano.includes(termo)) {
                return;
            }
            let g = porCategoria.get(c.categoria);
            if (!g) {
                g = { id: c.categoria || 'Outras', titulo: c.categoria || 'Outras', numero: String(c.numero || '').split('.')[0], clausulas: [] };
                porCategoria.set(c.categoria, g);
                grupos.push(g);
            }
            const aberta = Boolean(this.abertas[c.id]) || Boolean(termo);
            g.clausulas.push({
                ...c,
                aberta,
                expandido: aberta ? 'true' : 'false',
                classe: aberta ? 'cl cl--aberta' : 'cl',
                icone: aberta ? 'utility:chevrondown' : 'utility:chevronright',
                tipo: c.alternativa ? 'Alternativa' : 'Principal',
                tipoClasse: c.alternativa ? 'rch-chip rch-chip--amarelo' : 'rch-chip rch-chip--verde',
                versaoTxt: `v${numero(c.versao || 1)}`,
                dicaIdentificador: c.identificador ? `Biblioteca CLM: ${c.conjunto} · ${c.identificador}` : `Biblioteca CLM: ${c.conjunto || ''}`,
                tokensVista: (c.tokens || []).map((t) => ({
                    chave: `${c.id}-${t.nome}`,
                    rotulo: TOKENS[t.nome] || t.nome,
                    valor: t.valor || '—',
                    dica: `Token inteligente {{${t.nome}}}: valor tirado do contrato`
                }))
            });
        });
        return grupos.map((g) => ({ ...g, conta: `${numero(g.clausulas.length)} ${g.clausulas.length === 1 ? 'cláusula' : 'cláusulas'}` }));
    }

    get semClausulas() {
        return this.seccoes.length === 0;
    }

    get totalTokens() {
        return this.clausulas.reduce((t, c) => t + (c.tokens ? c.tokens.length : 0), 0);
    }

    get metaClausulas() {
        const conjuntos = new Set(this.clausulas.map((c) => c.conjunto));
        return `${numero(this.clausulas.length)} cláusulas ativas · ${numero(conjuntos.size)} conjuntos · ${numero(this.totalTokens)} tokens preenchidos`;
    }

    get todasAbertas() {
        return this.clausulas.length > 0 && this.clausulas.every((c) => this.abertas[c.id]);
    }

    get rotuloExpandir() {
        return this.todasAbertas ? 'Fechar todas' : 'Abrir todas';
    }

    alternarClausula(event) {
        const id = event.currentTarget.dataset.id;
        this.abertas = { ...this.abertas, [id]: !this.abertas[id] };
    }

    alternarTodasClausulas() {
        if (this.todasAbertas) {
            this.abertas = {};
            return;
        }
        const todas = {};
        this.clausulas.forEach((c) => {
            todas[c.id] = true;
        });
        this.abertas = todas;
    }

    // ---------- partes e condições ----------
    get fichaCliente() {
        const c = this.c;
        return [
            { id: 'conta', rotulo: 'Cliente', valor: c.conta, registo: c.contaId },
            { id: 'nif', rotulo: 'NIF', valor: c.nif },
            { id: 'cartao', rotulo: 'Cartão Recheio', valor: c.cartao },
            { id: 'insignia', rotulo: 'Insígnia', valor: c.insignia },
            { id: 'canal', rotulo: 'Canal', valor: c.canal },
            { id: 'loja', rotulo: 'Loja', valor: c.loja },
            { id: 'rest', rotulo: 'Estabelecimentos', valor: eVazio(c.restaurantes) ? null : numero(c.restaurantes) }
        ].filter((f) => f.valor);
    }

    get fichaOrigem() {
        const c = this.c;
        return [
            { id: 'prop', rotulo: 'Proposta', valor: [c.propostaNumero, c.versao ? `versão ${numero(c.versao)}` : null].filter(Boolean).join(' · ') || c.proposta, registo: c.propostaId },
            { id: 'opp', rotulo: 'Oportunidade', valor: c.oportunidade, registo: c.oportunidadeId },
            { id: 'com', rotulo: 'Comercial', valor: c.comercial },
            { id: 'apr', rotulo: 'Aprovação', valor: c.aprovadoPor ? `${c.aprovadoPor} · ${data(c.dataAprovacao)}` : 'Dentro da política de margens' },
            { id: 'conc', rotulo: 'Concorrente', valor: c.concorrente },
            { id: 'mod', rotulo: 'Modelo', valor: this.modelo }
        ].filter((f) => f.valor);
    }

    get fichaCondicoes() {
        const c = this.c;
        return [
            { id: 'pag', rotulo: 'Pagamento', valor: c.condicaoPagamento },
            { id: 'rev', rotulo: 'Revisão de preços', valor: eVazio(c.tetoRevisao) ? null : `Até ${pct(c.tetoRevisao, 0)} · pré-aviso ${dias(c.preAvisoRevisao || 30)}` },
            { id: 'ren', rotulo: 'Renovação', valor: eVazio(c.preAvisoRenovacao) ? null : `Pré-aviso de ${dias(c.preAvisoRenovacao)}` },
            { id: 'rap', rotulo: 'Rappel', valor: eVazio(c.rappel) ? null : `${pct(c.rappel)} a partir de ${euroCurto(c.volumeRappel)}` },
            { id: 'vig', rotulo: 'Vigência', valor: c.inicio ? `${data(c.inicio)} a ${data(c.fim)}` : null }
        ].filter((f) => f.valor);
    }

    // ---------- navegação ----------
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

    get classeAssinatura() {
        return this.pulsar === 'assinatura' ? 'rch-cartao assin rch-entrada atraso-1 rch-pulso' : 'rch-cartao assin rch-entrada atraso-1';
    }

    get classeDocumentos() {
        return this.pulsar === 'documentos' ? 'rch-cartao docs rch-entrada atraso-2 rch-pulso' : 'rch-cartao docs rch-entrada atraso-2';
    }

    get classeLinhas() {
        return this.pulsar === 'linhas' ? 'rch-cartao rch-entrada atraso-3 rch-pulso' : 'rch-cartao rch-entrada atraso-3';
    }

    realcar(ancora) {
        this.pulsar = null;
        this.depois(40, () => {
            this.pulsar = ancora;
            this.depois(2400, () => {
                this.pulsar = null;
            });
        });
    }

    irPara(ancora) {
        this.depois(20, () => {
            const el = this.template.querySelector(`[data-ancora="${ancora}"]`);
            if (el && el.scrollIntoView) {
                el.scrollIntoView({ behavior: reduzirMovimento() ? 'auto' : 'smooth', block: ancora === 'kpis' ? 'start' : 'center' });
            }
        });
        this.realcar(ancora);
    }
}
