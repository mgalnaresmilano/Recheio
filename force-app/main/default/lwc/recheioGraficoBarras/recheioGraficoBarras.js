import { LightningElement, api } from 'lwc';
import { euroCurto, euro, pct } from 'c/recheioFormato';

const PASSOS = [1, 2, 2.5, 5, 10];
const ALTURA_DICA = 104;

function escala(maximo) {
    if (!(maximo > 0)) {
        return { topo: 1, passo: 1 };
    }
    const alvo = maximo * 1.08;
    const bruto = alvo / 4;
    const mag = 10 ** Math.floor(Math.log10(bruto));
    const passo = PASSOS.map((p) => p * mag).find((p) => p >= bruto) || 10 * mag;
    return { topo: Math.ceil(alvo / passo) * passo, passo };
}

/**
 * Gráfico de barras interativo, sem bibliotecas: dica ao passar o rato, seleção por clique ou
 * teclado, série de comparação opcional e linhas de referência (média, objetivo, limiares).
 */
export default class RecheioGraficoBarras extends LightningElement {
    /** [{ rotulo, valor, comparacao, destaque, detalhe, linhas: [{ id, rotulo, valor }] }] */
    @api dados = [];
    @api titulo = 'Gráfico';
    /** { valor, rotulo } */
    @api referencia;
    /** [{ valor, rotulo, tom: 'laranja' | 'vermelho' | 'verde' }] */
    @api referencias;
    /** 'euro' ou 'pct' */
    @api formato = 'euro';
    @api altura = 200;
    @api legendaAtual;
    @api legendaComparacao;
    /** Mudar a chave volta a animar as barras (por exemplo ao trocar de métrica). */
    @api chave = 'base';
    /** Índice da barra selecionada: o pai controla-o a partir do evento selecionar. */
    @api selecionado;
    @api selecionavel = false;

    hover = null;

    get lista() {
        return Array.isArray(this.dados) ? this.dados : [];
    }

    fmt(v) {
        return this.formato === 'pct' ? pct(v) : euroCurto(v);
    }

    fmtEixo(v) {
        return this.formato === 'pct' ? pct(v, 0) : euroCurto(v);
    }

    fmtLongo(v) {
        return this.formato === 'pct' ? pct(v) : euro(v);
    }

    get alturaPx() {
        return Number(this.altura) || 200;
    }

    get estiloArea() {
        return `height:${this.alturaPx}px`;
    }

    get temComparacao() {
        return this.lista.some((d) => d.comparacao !== null && d.comparacao !== undefined);
    }

    get temLegenda() {
        return !!this.legendaAtual;
    }

    get refs() {
        const out = [];
        if (this.referencia && this.referencia.valor) {
            out.push({ tom: 'laranja', ...this.referencia });
        }
        (Array.isArray(this.referencias) ? this.referencias : []).forEach((r) => {
            if (r && r.valor !== null && r.valor !== undefined) {
                out.push(r);
            }
        });
        return out;
    }

    get escala() {
        const valores = [];
        this.lista.forEach((d) => {
            valores.push(Number(d.valor) || 0);
            if (d.comparacao !== null && d.comparacao !== undefined) {
                valores.push(Number(d.comparacao) || 0);
            }
        });
        this.refs.forEach((r) => valores.push(Number(r.valor) || 0));
        return escala(Math.max(0, ...valores));
    }

    get grelha() {
        const { topo, passo } = this.escala;
        const out = [];
        for (let i = 0; i * passo <= topo + 1e-9; i++) {
            const v = i * passo;
            out.push({ id: `g${i}`, estilo: `bottom:${(v / topo) * 100}%`, texto: this.fmtEixo(v) });
        }
        return out;
    }

    get linhasRef() {
        const { topo } = this.escala;
        return this.refs.map((r, i) => ({
            id: `r${i}`,
            classe: `ref ref--${r.tom || 'laranja'}`,
            estilo: `bottom:${Math.min(100, (Number(r.valor) / topo) * 100)}%`,
            texto: `${r.rotulo || 'Referência'} ${this.fmt(r.valor)}`
        }));
    }

    get indiceSelecionado() {
        const s = this.selecionado;
        return s === null || s === undefined || s === '' ? -1 : Number(s);
    }

    get barras() {
        const { topo } = this.escala;
        const sel = this.indiceSelecionado;
        const comp = this.temComparacao;
        return this.lista.map((d, i) => {
            const valor = Number(d.valor) || 0;
            const h = Math.max(1.2, (valor / topo) * 100);
            const temC = d.comparacao !== null && d.comparacao !== undefined;
            const hc = temC ? Math.max(1.2, (Number(d.comparacao) / topo) * 100) : 0;
            const ativo = sel === i;
            let classe = 'coluna';
            if (this.selecionavel) {
                classe += ' coluna--selecionavel';
            }
            if (d.destaque) {
                classe += ' coluna--destaque';
            }
            if (ativo) {
                classe += ' coluna--ativa';
            } else if (sel >= 0) {
                classe += ' coluna--apagada';
            }
            if (this.hover === i) {
                classe += ' coluna--hover';
            }
            const atraso = `animation-delay:${i * 40}ms`;
            return {
                id: `${this.chave}-${i}`,
                indice: i,
                classe,
                classeRotulo: ativo || this.hover === i ? 'eixo__rotulo eixo__rotulo--ativo' : 'eixo__rotulo',
                estiloBarra: `height:${h}%;${atraso}`,
                estiloComp: `height:${hc}%;${atraso}`,
                estiloValor: `bottom:calc(${Math.max(h, hc)}% + 4px)`,
                temComp: comp && temC,
                valorTexto: this.fmt(valor),
                rotulo: d.rotulo,
                aria: `${d.detalhe || d.rotulo}: ${this.fmtLongo(valor)}`,
                pressionado: ativo ? 'true' : 'false'
            };
        });
    }

    get dica() {
        const i = this.hover;
        const d = i === null ? null : this.lista[i];
        if (!d) {
            return null;
        }
        const n = this.lista.length;
        const { topo } = this.escala;
        const valor = Number(d.valor) || 0;
        const topoBarra = (Math.max(valor, Number(d.comparacao) || 0) / topo) * this.alturaPx;
        const top = Math.max(0, Math.min(this.alturaPx - ALTURA_DICA, this.alturaPx - topoBarra - 12));
        const metade = i < n / 2;
        const horizontal = metade
            ? `left:calc(${((i + 1) / n) * 100}% + 4px)`
            : `left:calc(${(i / n) * 100}% - 4px);transform:translateX(-100%)`;
        let linhas = Array.isArray(d.linhas) && d.linhas.length ? d.linhas : null;
        if (!linhas) {
            linhas = [{ id: 'v', rotulo: this.legendaAtual || 'Valor', valor: this.fmtLongo(valor) }];
            if (d.comparacao !== null && d.comparacao !== undefined) {
                linhas.push({ id: 'c', rotulo: this.legendaComparacao || 'Comparação', valor: this.fmtLongo(d.comparacao) });
            }
        }
        const ativo = this.indiceSelecionado === i;
        let pe = '';
        if (this.selecionavel) {
            pe = ativo ? 'Clique para limpar a seleção' : 'Clique para ver o detalhe';
        }
        return {
            estilo: `${horizontal};top:${top}px`,
            titulo: d.detalhe || d.rotulo,
            linhas,
            pe
        };
    }

    entrar(event) {
        this.hover = Number(event.currentTarget.dataset.indice);
    }

    sair() {
        this.hover = null;
    }

    clicar(event) {
        if (!this.selecionavel) {
            return;
        }
        const i = Number(event.currentTarget.dataset.indice);
        const indice = this.indiceSelecionado === i ? null : i;
        this.dispatchEvent(new CustomEvent('selecionar', { detail: { indice } }));
    }

    teclar(event) {
        const i = Number(event.currentTarget.dataset.indice);
        const n = this.lista.length;
        let alvo = null;
        if (event.key === 'ArrowRight') {
            alvo = Math.min(n - 1, i + 1);
        } else if (event.key === 'ArrowLeft') {
            alvo = Math.max(0, i - 1);
        } else if (event.key === 'Home') {
            alvo = 0;
        } else if (event.key === 'End') {
            alvo = n - 1;
        } else if (event.key === 'Escape' && this.indiceSelecionado >= 0) {
            event.stopPropagation();
            this.dispatchEvent(new CustomEvent('selecionar', { detail: { indice: null } }));
            return;
        }
        if (alvo !== null) {
            event.preventDefault();
            const botao = this.template.querySelector(`button[data-indice="${alvo}"]`);
            if (botao) {
                botao.focus();
            }
        }
    }
}
