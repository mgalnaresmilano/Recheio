import { LightningElement, api } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import listar from '@salesforce/apex/RecheioPoliticaController.listar';
import guardar from '@salesforce/apex/RecheioPoliticaController.guardar';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import { pct, dataCurta, mensagemErro } from 'c/recheioFormato';

const ESCALA_MIN = -10;
const ESCALA_MAX = 40;
const CANAIS = ['Cash & Carry', 'Masterchef (entrega)'];
const ESPERA_RECALCULO_MS = 4000;

function posicao(v) {
    const n = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, Number(v)));
    return ((n - ESCALA_MIN) / (ESCALA_MAX - ESCALA_MIN)) * 100;
}

function contar(markups, verde, vermelho) {
    const out = { verdes: 0, amarelas: 0, vermelhas: 0 };
    (markups || []).forEach((m) => {
        if (m < 0 || m < vermelho) {
            out.vermelhas++;
        } else if (m < verde) {
            out.amarelas++;
        } else {
            out.verdes++;
        }
    });
    return out;
}

export default class RecheioPoliticaMargem extends LightningElement {
    @api titulo = 'Política de margem';

    logoUrl = LOGO;
    limiares = [];
    edicoes = {};
    canal = CANAIS[0];
    carregando = true;
    gravando = false;
    erro;

    connectedCallback() {
        this.carregar();
    }

    async carregar() {
        this.carregando = true;
        try {
            this.limiares = await listar();
            this.erro = undefined;
        } catch (e) {
            this.erro = mensagemErro(e);
        } finally {
            this.carregando = false;
        }
    }

    get canais() {
        return CANAIS.map((c) => ({
            nome: c,
            classe: c === this.canal ? 'segmento segmento--ativo' : 'segmento'
        }));
    }

    escolherCanal(event) {
        this.canal = event.currentTarget.dataset.canal;
    }

    valor(l, campo) {
        const e = this.edicoes[l.id];
        return e && e[campo] !== undefined ? e[campo] : l[campo];
    }

    get linhas() {
        return this.limiares
            .filter((l) => l.canal === this.canal)
            .map((l) => {
                const verde = Number(this.valor(l, 'verde'));
                const vermelho = Number(this.valor(l, 'vermelho'));
                const desconto = this.valor(l, 'descontoMaximo');
                const ativo = this.valor(l, 'ativo');
                const alterado = !!this.edicoes[l.id];
                const antes = contar(l.markupsAbertos, Number(l.verde), Number(l.vermelho));
                const depois = contar(l.markupsAbertos, verde, vermelho);
                const mudou = alterado && (antes.verdes !== depois.verdes || antes.amarelas !== depois.amarelas
                    || antes.vermelhas !== depois.vermelhas);
                const pVerm = posicao(vermelho);
                const pVerde = posicao(verde);
                const invalido = vermelho > verde;
                return {
                    ...l,
                    nome: l.subfamilia ? l.subfamilia : l.familia,
                    eSub: !!l.subfamilia,
                    classeNome: l.subfamilia ? 'nome nome--sub' : 'nome',
                    classeLinha: `${alterado ? 'linha linha--alterada' : 'linha'}${invalido ? ' linha--invalida' : ''}`,
                    verde,
                    vermelho,
                    desconto,
                    ativo,
                    temLinhas: l.markupsAbertos && l.markupsAbertos.length > 0,
                    nLinhas: (l.markupsAbertos || []).length,
                    antes,
                    depois,
                    mudou,
                    invalido,
                    estiloVermelho: `width:${pVerm}%`,
                    estiloAmarelo: `left:${pVerm}%;width:${Math.max(0, pVerde - pVerm)}%`,
                    estiloVerde: `left:${pVerde}%;width:${100 - pVerde}%`,
                    marcas: (l.markupsAbertos || []).map((m, i) => {
                        let tom = 'verde';
                        if (m < vermelho || m < 0) {
                            tom = 'vermelho';
                        } else if (m < verde) {
                            tom = 'amarelo';
                        }
                        return { id: `${l.id}-${i}`, estilo: `left:${posicao(m)}%`, classe: `marca marca--${tom}`, dica: pct(m) };
                    }),
                    alteradoTexto: l.alteradoPor ? `${l.alteradoPor} · ${dataCurta(l.alteradoEm)}` : ''
                };
            });
    }

    get escala() {
        const out = [];
        for (let v = ESCALA_MIN; v <= ESCALA_MAX; v += 10) {
            out.push({ id: `e${v}`, texto: `${v} %`, estilo: `left:${posicao(v)}%` });
        }
        return out;
    }

    alterar(event) {
        const id = event.target.dataset.id;
        const campo = event.target.dataset.campo;
        const valor = campo === 'ativo' ? event.target.checked : (event.target.value === '' ? null : Number(event.target.value));
        const original = this.limiares.find((l) => l.id === id);
        const atual = { ...(this.edicoes[id] || {}), [campo]: valor };
        const igual = ['verde', 'vermelho', 'descontoMaximo', 'ativo']
            .every((c) => atual[c] === undefined || atual[c] === original[c]);
        const edicoes = { ...this.edicoes };
        if (igual) {
            delete edicoes[id];
        } else {
            edicoes[id] = atual;
        }
        this.edicoes = edicoes;
    }

    get nAlteracoes() {
        return Object.keys(this.edicoes).length;
    }

    get temAlteracoes() {
        return this.nAlteracoes > 0;
    }

    get semAlteracoes() {
        return !this.temAlteracoes || this.gravando || this.temInvalidos;
    }

    get temInvalidos() {
        return this.linhasTodas().some((l) => l.invalido);
    }

    linhasTodas() {
        return this.limiares
            .filter((l) => this.edicoes[l.id])
            .map((l) => ({ invalido: Number(this.valor(l, 'vermelho')) > Number(this.valor(l, 'verde')) }));
    }

    get resumoAlteracoes() {
        let mudam = 0;
        this.limiares.filter((l) => this.edicoes[l.id]).forEach((l) => {
            const verde = Number(this.valor(l, 'verde'));
            const vermelho = Number(this.valor(l, 'vermelho'));
            (l.markupsAbertos || []).forEach((m) => {
                const cor = (v, r) => (m < 0 || m < r ? 2 : m < v ? 1 : 0);
                if (cor(Number(l.verde), Number(l.vermelho)) !== cor(verde, vermelho)) {
                    mudam++;
                }
            });
        });
        const n = this.nAlteracoes;
        const base = `${n} ${n === 1 ? 'limiar alterado' : 'limiares alterados'}`;
        if (this.temInvalidos) {
            return `${base} · o limiar vermelho não pode ficar acima do objetivo`;
        }
        return mudam > 0 ? `${base} · ${mudam} ${mudam === 1 ? 'linha aberta muda' : 'linhas abertas mudam'} de cor` : base;
    }

    descartar() {
        this.edicoes = {};
    }

    async gravar() {
        const alteracoes = this.limiares
            .filter((l) => this.edicoes[l.id])
            .map((l) => ({
                id: l.id,
                verde: Number(this.valor(l, 'verde')),
                vermelho: Number(this.valor(l, 'vermelho')),
                descontoMaximo: this.valor(l, 'descontoMaximo'),
                ativo: this.valor(l, 'ativo')
            }));
        this.gravando = true;
        try {
            const n = await guardar({ alteracoes });
            this.dispatchEvent(new ShowToastEvent({
                title: 'Política de margem gravada',
                message: `${n} ${n === 1 ? 'limiar atualizado' : 'limiares atualizados'}. As propostas abertas estão a ser recalculadas.`,
                variant: 'success'
            }));
            this.edicoes = {};
            // o recálculo das linhas corre num job assíncrono
            // eslint-disable-next-line @lwc/lwc/no-async-operation
            setTimeout(() => this.carregar(), ESPERA_RECALCULO_MS);
            await this.carregar();
        } catch (e) {
            this.dispatchEvent(new ShowToastEvent({ title: 'Não foi possível gravar', message: mensagemErro(e), variant: 'error' }));
        } finally {
            this.gravando = false;
        }
    }

    get textoGravar() {
        return this.gravando ? 'A gravar…' : 'Gravar e recalcular propostas';
    }
}
