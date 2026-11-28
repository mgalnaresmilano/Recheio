import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import obter from '@salesforce/apex/RecheioOportunidadeController.obter';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import { euro, euroCurto, pct, data, dataCurta, numero, classeSemaforo, mensagemErro } from 'c/recheioFormato';

const RAIO = 34;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO;
const LINHAS_VISIVEIS = 6;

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

export default class RecheioOportunidadeInsight extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    dados;
    erro;
    resultado;
    verTodas = false;

    @wire(obter, { opportunityId: '$recordId' })
    carregar(res) {
        this.resultado = res;
        if (res.data) {
            this.dados = res.data;
            this.erro = undefined;
        } else if (res.error) {
            this.erro = mensagemErro(res.error);
            this.dados = undefined;
        }
    }

    get carregando() {
        return !this.dados && !this.erro;
    }

    get op() {
        return this.dados ? this.dados.oportunidade : {};
    }

    get subtitulo() {
        const o = this.op;
        return [o.conta, o.tipo, o.canal].filter(Boolean).join(' · ');
    }

    get chips() {
        const o = this.op;
        const out = [];
        if (o.etapa) {
            out.push({ id: 'etapa', texto: o.etapa });
        }
        if (o.valor != null) {
            out.push({ id: 'valor', texto: euroCurto(o.valor) });
        }
        if (o.diasParaFecho != null) {
            out.push({ id: 'fecho', texto: o.diasParaFecho >= 0 ? `Fecho em ${o.diasParaFecho} dias` : 'Fecho ultrapassado' });
        }
        return out;
    }

    // ---------- saúde ----------
    get saude() {
        const s = this.dados.saude;
        const p = Math.max(0, Math.min(100, s.pontuacao));
        return {
            ...s,
            dash: CIRCUNFERENCIA.toFixed(1),
            offset: (CIRCUNFERENCIA * (1 - p / 100)).toFixed(1),
            anelClasse: `anel__valor anel__valor--${s.tom}`,
            estadoClasse: classeSemaforo({ verde: 'Verde', amarelo: 'Amarelo', vermelho: 'Vermelho' }[s.tom]),
            fatores: s.fatores.map((f, i) => ({
                ...f,
                id: `f${i}`,
                impactoTexto: f.impacto === 0 ? 'OK' : `${f.impacto}`,
                classe: `rch-ponto rch-ponto--${f.tom}`,
                impactoClasse: f.impacto === 0 ? 'impacto impacto--ok' : 'impacto'
            }))
        };
    }

    // ---------- Cardex anterior ----------
    get temCardex() {
        return !!this.op.cardexAnteriorId;
    }

    get cardexTexto() {
        const d = this.op.cardexDiasParaFim;
        if (d == null) {
            return '';
        }
        return d < 0 ? `Terminou a ${data(this.op.cardexFim)}` : `Termina a ${data(this.op.cardexFim)} · faltam ${d} dias`;
    }

    get cardexClasse() {
        const d = this.op.cardexDiasParaFim;
        return d != null && d <= 30 ? 'rch-chip rch-chip--vermelho' : 'rch-chip rch-chip--verde';
    }

    get vigencia() {
        const o = this.op;
        return o.vigenciaInicio ? `${data(o.vigenciaInicio)} – ${data(o.vigenciaFim)}` : 'Por definir';
    }

    // ---------- linhas em risco ----------
    get temRisco() {
        return this.dados && this.dados.linhasRisco.length > 0;
    }

    get resumoRisco() {
        const d = this.dados;
        return `${d.linhasVermelho} em vermelho e ${d.linhasAmarelo} em amarelo, de ${d.totalArtigosCardex} artigos do Cardex`;
    }

    get linhasRisco() {
        const todas = this.dados.linhasRisco.map((l) => ({
            ...l,
            precoCardexTexto: euro(l.precoCardex),
            custoTexto: euro(l.custoAtual),
            markupTexto: pct(l.markup),
            markupClasse: classeSemaforo(l.semaforo),
            minimoTexto: euro(l.precoMinimo),
            objetivoTexto: euro(l.precoObjetivo),
            limiarTexto: `vermelho < ${pct(l.limiarVermelho, 0)} · objetivo ${pct(l.limiarVerde, 0)}`
        }));
        return this.verTodas ? todas : todas.slice(0, LINHAS_VISIVEIS);
    }

    get temMaisLinhas() {
        return this.dados.linhasRisco.length > LINHAS_VISIVEIS;
    }

    get textoVerTodas() {
        return this.verTodas ? 'Ver menos' : `Ver as ${this.dados.linhasRisco.length} linhas`;
    }

    alternarLinhas() {
        this.verTodas = !this.verTodas;
    }

    get semCardexMensagem() {
        return this.temCardex
            ? 'Todos os preços do Cardex anterior cumprem a política com o custo atual.'
            : 'Esta oportunidade não renova um Cardex: não há preços anteriores a rever.';
    }

    // ---------- versões ----------
    get temVersoes() {
        return this.dados && this.dados.versoes.length > 0;
    }

    get versoes() {
        const lista = this.dados.versoes;
        return lista.map((v, i) => {
            const aprov = APROVACAO[v.aprovacao] || (v.requerAprovacao
                ? { texto: 'Requer aprovação', classe: 'rch-chip rch-chip--amarelo' }
                : { texto: 'Dentro da política', classe: 'rch-chip rch-chip--verde' });
            return {
                ...v,
                rotulo: `v${v.numero != null ? numero(v.numero) : i + 1}`,
                estadoTexto: ESTADOS_QUOTE[v.estado] || v.estado,
                aprovTexto: aprov.texto,
                aprovClasse: aprov.classe,
                totalTexto: euroCurto(v.total),
                markupTexto: pct(v.markup),
                vermelhoTexto: `${numero(v.linhasVermelho || 0)} em vermelho`,
                descontoTexto: `${numero(v.linhasDesconto || 0)} com desconto acima`,
                criadaTexto: dataCurta(v.criada),
                classe: i === lista.length - 1 ? 'versao versao--atual' : 'versao',
                atual: i === lista.length - 1
            };
        });
    }

    // ---------- próximos passos ----------
    get passos() {
        return (this.dados ? this.dados.proximosPassos : []).map((p) => ({
            ...p,
            icone: p.tipo === 'Reunião' ? 'standard:event' : 'standard:task',
            quando: p.data ? dataCurta(p.data) : 'Sem data',
            quandoClasse: p.atrasada ? 'rch-chip rch-chip--vermelho' : 'rch-chip rch-chip--cinza'
        }));
    }

    get temPassos() {
        return this.passos.length > 0;
    }

    // ---------- navegação ----------
    abrir(event) {
        event.preventDefault();
        const id = event.currentTarget.dataset.id;
        if (id) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: id, actionName: 'view' }
            });
        }
    }

    // O agente lateral dispara um RefreshEvent depois de cada ação.
    connectedCallback() {
        this._refresco = registerRefreshHandler(this, () => this.atualizar().then(() => true));
    }

    disconnectedCallback() {
        unregisterRefreshHandler(this._refresco);
    }

    atualizar() {
        return refreshApex(this.resultado);
    }
}
