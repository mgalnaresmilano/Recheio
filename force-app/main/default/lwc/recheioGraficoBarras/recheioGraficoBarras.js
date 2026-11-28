import { LightningElement, api } from 'lwc';
import { euroCurto, euro } from 'c/recheioFormato';

const LARGURA = 640;
const ALTURA = 200;
const MARGEM_TOPO = 18;
const MARGEM_BASE = 26;

/**
 * Gráfico de barras em SVG, sem bibliotecas: uma barra por ponto, rótulo por baixo e uma
 * linha de referência opcional (por exemplo a média ou o objetivo mensal).
 */
export default class RecheioGraficoBarras extends LightningElement {
    /** [{ rotulo, valor, destaque, detalhe }] */
    @api dados = [];
    @api titulo = 'Gráfico';
    /** { valor, rotulo } */
    @api referencia;

    get viewBox() {
        return `0 0 ${LARGURA} ${ALTURA}`;
    }

    get maximo() {
        const valores = (this.dados || []).map((d) => Number(d.valor) || 0);
        if (this.referencia && this.referencia.valor) {
            valores.push(Number(this.referencia.valor));
        }
        return Math.max(1, ...valores) * 1.08;
    }

    get barras() {
        const lista = this.dados || [];
        const n = Math.max(1, lista.length);
        const passo = LARGURA / n;
        const largura = Math.min(38, passo * 0.62);
        const util = ALTURA - MARGEM_TOPO - MARGEM_BASE;
        const max = this.maximo;
        return lista.map((d, i) => {
            const valor = Number(d.valor) || 0;
            const h = Math.max(2, (valor / max) * util);
            const x = i * passo + (passo - largura) / 2;
            const y = ALTURA - MARGEM_BASE - h;
            return {
                id: `b${i}`,
                x,
                y,
                largura,
                altura: h,
                classe: d.destaque ? 'barra barra--destaque' : 'barra',
                rotuloX: x + largura / 2,
                rotuloY: ALTURA - 8,
                valorY: y - 5,
                rotulo: d.rotulo,
                valorTexto: d.destaque ? euroCurto(valor) : '',
                dica: `${d.detalhe || d.rotulo}: ${euro(valor)}`
            };
        });
    }

    get temReferencia() {
        return this.referencia && this.referencia.valor;
    }

    get referenciaY() {
        const util = ALTURA - MARGEM_TOPO - MARGEM_BASE;
        return ALTURA - MARGEM_BASE - (Number(this.referencia.valor) / this.maximo) * util;
    }

    get referenciaTexto() {
        return `${this.referencia.rotulo || 'Referência'} ${euroCurto(this.referencia.valor)}`;
    }

    get larguraTotal() {
        return LARGURA;
    }
}
