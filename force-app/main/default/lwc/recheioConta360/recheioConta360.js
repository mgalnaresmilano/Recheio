import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import obter from '@salesforce/apex/RecheioConta360Controller.obter';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import {
    euro, euroCurto, pct, pctSinal, numero, data, dataCurta, mesCurto, mesAno, hora, mensagemErro
} from 'c/recheioFormato';

const RAIO = 34;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO;

export default class RecheioConta360 extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    dados;
    erro;
    resultado;

    @wire(obter, { accountId: '$recordId' })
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

    get ficha() {
        return this.dados ? this.dados.ficha : {};
    }

    get subtitulo() {
        const f = this.ficha;
        return [f.segmento, f.canal, f.loja ? `Loja ${f.loja}` : null, f.cidade].filter(Boolean).join(' · ');
    }

    get eGrupo() {
        return this.ficha.restaurantes && this.ficha.restaurantes.length > 0;
    }

    get textoGrupo() {
        const n = this.ficha.restaurantes.length;
        return `Grupo com ${n} ${n === 1 ? 'restaurante' : 'restaurantes'}: ${this.ficha.restaurantes.join(', ')}`;
    }

    get temPai() {
        return !!this.ficha.grupoId;
    }

    get chips() {
        const f = this.ficha;
        const out = [];
        if (f.estado) {
            out.push({ id: 'estado', texto: f.estado });
        }
        if (f.abc) {
            out.push({ id: 'abc', texto: `Cliente ${f.abc}` });
        }
        if (f.cartao) {
            out.push({ id: 'cartao', texto: `Cartão ${f.cartao}` });
        }
        return out;
    }

    // ---------- KPIs ----------
    get kpis() {
        const f = this.ficha;
        const variacaoNeg = f.variacao != null && f.variacao < 0;
        const cumprimento = f.cumprimento;
        const dias = f.diasSemComprar;
        return [
            {
                id: 'fat',
                rotulo: 'Faturação 12 meses',
                valor: euroCurto(f.faturacao12m),
                det: f.variacao != null ? `${pctSinal(f.variacao)} vs ano anterior` : 'Sem histórico',
                detClasse: variacaoNeg ? 'rch-kpi__det rch-neg' : 'rch-kpi__det rch-pos',
                classe: variacaoNeg ? 'rch-kpi rch-kpi--alerta' : 'rch-kpi'
            },
            {
                id: 'obj',
                rotulo: 'Objetivo anual',
                valor: cumprimento != null ? pct(cumprimento, 0) : '—',
                det: f.objetivo ? `de ${euroCurto(f.objetivo)}` : 'Sem objetivo definido',
                detClasse: 'rch-kpi__det',
                classe: cumprimento != null && cumprimento < 85 ? 'rch-kpi rch-kpi--alerta' : 'rch-kpi',
                barra: cumprimento != null,
                barraEstilo: `width:${Math.min(100, cumprimento || 0)}%`,
                barraClasse: cumprimento != null && cumprimento < 85
                    ? 'rch-barra-prog__valor rch-barra-prog__valor--alerta' : 'rch-barra-prog__valor'
            },
            {
                id: 'mk',
                rotulo: 'Markup médio',
                valor: pct(f.markup),
                det: 'Sobre custo, últimos 12 meses',
                detClasse: 'rch-kpi__det',
                classe: 'rch-kpi'
            },
            {
                id: 'compra',
                rotulo: 'Última compra',
                valor: dias != null ? (dias === 0 ? 'Hoje' : `Há ${dias} ${dias === 1 ? 'dia' : 'dias'}`) : '—',
                det: f.ultimaCompra ? data(f.ultimaCompra) : 'Sem compras',
                detClasse: dias != null && dias > 21 ? 'rch-kpi__det rch-neg' : 'rch-kpi__det',
                classe: dias != null && dias > 21 ? 'rch-kpi rch-kpi--perigo' : 'rch-kpi'
            },
            {
                id: 'cred',
                rotulo: 'Crédito disponível',
                valor: f.limiteCredito != null ? euroCurto(f.creditoDisponivel) : '—',
                det: f.limiteCredito != null ? `Limite ${euroCurto(f.limiteCredito)} · ${f.condicaoPagamento || 'sem condição'}` : 'Pronto pagamento',
                detClasse: 'rch-kpi__det',
                classe: f.creditoPct != null && f.creditoPct > 85 ? 'rch-kpi rch-kpi--perigo' : 'rch-kpi',
                barra: f.creditoPct != null,
                barraEstilo: `width:${Math.min(100, f.creditoPct || 0)}%`,
                barraClasse: f.creditoPct != null && f.creditoPct > 85
                    ? 'rch-barra-prog__valor rch-barra-prog__valor--perigo' : 'rch-barra-prog__valor'
            }
        ];
    }

    // ---------- 12 meses ----------
    get temMeses() {
        return this.dados && this.dados.meses.length > 0;
    }

    get serieMeses() {
        const meses = this.dados.meses;
        return meses.map((m, i) => ({
            rotulo: mesCurto(m.mes),
            valor: m.faturacao,
            destaque: i === meses.length - 1,
            detalhe: `${mesAno(m.mes)} · markup ${pct(m.markup)}`
        }));
    }

    get mediaMensal() {
        const meses = this.dados.meses;
        const total = meses.reduce((s, m) => s + (m.faturacao || 0), 0);
        return { valor: meses.length ? total / meses.length : 0, rotulo: 'Média' };
    }

    get periodoMeses() {
        const meses = this.dados.meses;
        return `${mesAno(meses[0].mes)} – ${mesAno(meses[meses.length - 1].mes)}`;
    }

    // ---------- famílias ----------
    get familias() {
        return (this.dados ? this.dados.familias : []).map((f) => ({
            ...f,
            faturacaoTexto: euroCurto(f.faturacao),
            pesoTexto: pct(f.peso),
            markupTexto: pct(f.markup),
            barraEstilo: `width:${Math.max(2, f.peso || 0)}%`,
            markupClasse: f.markup != null && f.markup < 14 ? 'rch-num rch-neg' : 'rch-num'
        }));
    }

    get temAusentes() {
        return this.dados && this.dados.familiasAusentes.length > 0;
    }

    get ausentes() {
        return this.dados.familiasAusentes.map((nome) => ({ nome }));
    }

    // ---------- Cardex ----------
    get cardex() {
        return this.dados ? this.dados.cardex : null;
    }

    get cardexVista() {
        const c = this.cardex;
        const dias = c.diasParaFim;
        const total = c.diasTotais || 365;
        const restante = Math.max(0, Math.min(1, (dias || 0) / total));
        let tom = 'verde';
        if (dias != null && dias <= 30) {
            tom = 'vermelho';
        } else if (dias != null && dias <= 60) {
            tom = 'amarelo';
        }
        return {
            nome: c.nome,
            dias: dias != null ? Math.max(0, dias) : '—',
            rotuloDias: dias != null && dias < 0 ? 'Expirado' : dias === 1 ? 'dia' : 'dias',
            periodo: `${data(c.inicio)} – ${data(c.fim)}`,
            artigos: c.nArtigos != null ? `${numero(c.nArtigos)} artigos` : '',
            valor: c.valorAnual != null ? `${euroCurto(c.valorAnual)} / ano` : '',
            insignia: c.insignia,
            sap: c.estadoSap ? `SAP: ${c.estadoSap}${c.referenciaSap ? ` · ${c.referenciaSap}` : ''}` : '',
            sapClasse: c.estadoSap === 'Confirmado' ? 'rch-chip rch-chip--verde' : 'rch-chip rch-chip--amarelo',
            dash: `${CIRCUNFERENCIA.toFixed(1)}`,
            offset: `${(CIRCUNFERENCIA * (1 - restante)).toFixed(1)}`,
            anelClasse: `anel__valor anel__valor--${tom}`,
            alerta: dias != null && dias <= 30 && dias >= 0,
            temRenovacao: !!c.renovacaoId,
            renovacaoNome: c.renovacaoNome,
            renovacaoEtapa: c.renovacaoEtapa
        };
    }

    // ---------- ações, oportunidades, contactos ----------
    get acoes() {
        return (this.dados ? this.dados.acoes : []).map((a) => {
            const reuniao = a.tipo === 'Reunião';
            let quando = a.data ? dataCurta(a.data) : 'Sem data';
            if (reuniao && a.inicio) {
                quando = `${dataCurta(a.inicio)} · ${hora(a.inicio)}`;
            }
            return {
                ...a,
                icone: reuniao ? 'standard:event' : 'standard:task',
                quando,
                meta: [a.tipo, a.relacionado].filter(Boolean).join(' · '),
                quandoClasse: a.atrasada ? 'rch-chip rch-chip--vermelho' : 'rch-chip rch-chip--cinza',
                quandoTexto: a.atrasada ? `Atrasada · ${quando}` : quando
            };
        });
    }

    get temAcoes() {
        return this.acoes.length > 0;
    }

    get oportunidades() {
        return (this.dados ? this.dados.oportunidades : []).map((o) => ({
            ...o,
            meta: [o.etapa, o.fecho ? `fecho ${dataCurta(o.fecho)}` : null].filter(Boolean).join(' · '),
            valorTexto: euroCurto(o.valor),
            aprovacao: o.estadoAprovacao && o.estadoAprovacao !== 'Não requerida' ? o.estadoAprovacao : null
        }));
    }

    get temOportunidades() {
        return this.oportunidades.length > 0;
    }

    get contactos() {
        return (this.dados ? this.dados.contactos : []).map((c) => ({
            ...c,
            iniciais: (c.nome || '?').split(' ').map((p) => p[0]).slice(0, 2).join(''),
            meta: [c.cargo, c.telefone].filter(Boolean).join(' · ')
        }));
    }

    get temContactos() {
        return this.contactos.length > 0;
    }

    get euroFat() {
        return euro(this.ficha.faturacao12m);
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

    abrirCardex(event) {
        event.preventDefault();
        if (this.cardex) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: this.cardex.id, actionName: 'view' }
            });
        }
    }

    abrirRenovacao(event) {
        event.preventDefault();
        if (this.cardex && this.cardex.renovacaoId) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: this.cardex.renovacaoId, actionName: 'view' }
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
