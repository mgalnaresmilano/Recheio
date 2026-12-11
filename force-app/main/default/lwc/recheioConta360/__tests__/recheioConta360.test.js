import { createElement } from 'lwc';
import Componente from 'c/recheioConta360';
import obter from '@salesforce/apex/RecheioConta360Controller.obter';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import { navegacoes } from 'lightning/navigation';
import { encodeDefaultFieldValues } from 'lightning/pageReferenceUtils';

// Dados reais da org, gravados com scripts/dev/capturar_contextos.mjs.
const DADOS = require('./data/conta.json');
const ATUAL = require('./data/conta-atual.json');

jest.mock(
    '@salesforce/apex/RecheioConta360Controller.obter',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    'lightning/refresh',
    () => ({ RefreshEvent: class extends CustomEvent {}, registerRefreshHandler: jest.fn(() => 'refresco'), unregisterRefreshHandler: jest.fn() }),
    { virtual: true }
);
jest.mock('lightning/navigation', () => {
    const Navigate = Symbol('Navigate');
    const navegacoes = [];
    const NavigationMixin = (Base) =>
        class extends Base {
            [Navigate](pagina) {
                navegacoes.push(pagina);
            }
        };
    NavigationMixin.Navigate = Navigate;
    return { NavigationMixin, navegacoes };
});

function ultimaNavegacao() {
    return navegacoes[navegacoes.length - 1];
}

async function esvaziar() {
    for (let i = 0; i < 5; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

async function montar(dados = ATUAL) {
    const el = createElement('c-recheio-conta360', { is: Componente });
    el.recordId = dados.ficha.id;
    document.body.appendChild(el);
    obter.emit(dados);
    await esvaziar();
    jest.advanceTimersByTime(3000);
    await esvaziar();
    return el;
}

function texto(raiz) {
    return raiz.textContent.replace(/\s+/g, ' ');
}

async function clicar(no) {
    no.click();
    await esvaziar();
}

describe('c-recheio-conta360', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    it('mostra os dados reais e regista-se no refresco da página', async () => {
        const el = await montar(DADOS);
        expect(texto(el.shadowRoot).length).toBeGreaterThan(200);
        expect(registerRefreshHandler).toHaveBeenCalledTimes(1);
        document.body.removeChild(el);
        expect(unregisterRefreshHandler).toHaveBeenCalledWith('refresco');
    });

    it('abre o detalhe de cada KPI e fecha-o ao clicar outra vez', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        const esperado = {
            fat: 'O que explica a variação',
            obj: 'Previsão de fecho',
            mk: 'Famílias abaixo do objetivo',
            compra: 'Calendário de compras',
            cred: 'Faturas em aberto'
        };
        for (const [id, frase] of Object.entries(esperado)) {
            // eslint-disable-next-line no-await-in-loop
            await clicar(raiz.querySelector(`.kpi[data-id="${id}"]`));
            const painel = raiz.querySelector('.rch-det');
            expect(painel).not.toBeNull();
            expect(texto(painel)).toContain(frase);
            expect(raiz.querySelector(`.kpi[data-id="${id}"]`).getAttribute('aria-expanded')).toBe('true');
        }
        await clicar(raiz.querySelector('.kpi[data-id="cred"]'));
        expect(raiz.querySelector('.rch-det')).toBeNull();
    });

    it('seleciona um talão no calendário de compras', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        await clicar(raiz.querySelector('.kpi[data-id="compra"]'));
        const linhas = raiz.querySelectorAll('.talao-l');
        expect(linhas.length).toBeGreaterThan(1);
        const segundo = linhas[1];
        await clicar(segundo);
        expect(raiz.querySelector('.talao-l--sel').dataset.id).toBe(segundo.dataset.id);
        expect(raiz.querySelector('.talao__num').textContent).toMatch(/^FT 2026\//);
    });

    it('filtra por restaurante e volta ao grupo', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        const valorGrupo = raiz.querySelector('.kpi[data-id="fat"] .rch-kpi__valor').textContent;
        await clicar(raiz.querySelector('.rch-seg__op[data-id="u0"]'));
        jest.advanceTimersByTime(3000);
        await esvaziar();
        expect(texto(raiz.querySelector('.faixa'))).toContain('A ver Sabores do Tejo · Belém');
        expect(raiz.querySelector('.kpi[data-id="fat"] .rch-kpi__valor').textContent).not.toBe(valorGrupo);
        await clicar(raiz.querySelector(`.rch-seg__op[data-id="grupo"]`));
        jest.advanceTimersByTime(3000);
        await esvaziar();
        expect(raiz.querySelector('.kpi[data-id="fat"] .rch-kpi__valor').textContent).toBe(valorGrupo);
    });

    it('mostra o detalhe do mês escolhido no gráfico e filtra as famílias', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        const grafico = raiz.querySelector('c-recheio-grafico-barras');
        grafico.dispatchEvent(new CustomEvent('selecionar', { detail: { indice: 11 } }));
        await esvaziar();
        const det = raiz.querySelector('.mes-det');
        expect(det).not.toBeNull();
        expect(det.querySelectorAll('.segmento').length).toBe(ATUAL.familias.length);
        expect(texto(raiz)).toContain('mês selecionado no gráfico');
        await clicar(det.querySelector('.rch-botao-mini'));
        expect(raiz.querySelector('.mes-det')).toBeNull();
    });

    it('muda a métrica do gráfico', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        await clicar(raiz.querySelector('.rch-seg__op[data-id="markup"]'));
        expect(raiz.querySelector('.cab-grafico .rch-cartao__titulo').textContent).toBe('Markup mensal');
        expect(raiz.querySelector('c-recheio-grafico-barras').formato).toBe('pct');
        await clicar(raiz.querySelector('.rch-interruptor'));
        expect(raiz.querySelector('c-recheio-grafico-barras').dados[0].comparacao).not.toBeNull();
    });

    it('ordena e expande as famílias', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        const nomes = () => [...raiz.querySelectorAll('.fam__texto')].map((n) => n.textContent);
        await clicar(raiz.querySelector('.fams__col[data-campo="nome"]'));
        const ordenados = [...nomes()].sort((a, b) => a.localeCompare(b, 'pt'));
        expect(nomes()).toEqual(ordenados);
        await clicar(raiz.querySelector('.fam[data-nome="Peixaria"]'));
        const det = raiz.querySelector('.fam-det');
        expect(det).not.toBeNull();
        expect(det.querySelectorAll('.artigo-l').length).toBeGreaterThan(2);
        expect(raiz.querySelector('.fam[data-nome="Peixaria"]').getAttribute('aria-expanded')).toBe('true');
    });

    it('abre a oportunidade de venda cruzada e cria uma tarefa real', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        await clicar(raiz.querySelector('.ausente'));
        const det = raiz.querySelector('.ausente-det');
        expect(det).not.toBeNull();
        await clicar(det.querySelector('.rch-botao-mini--forte'));
        const nav = ultimaNavegacao();
        expect(nav.type).toBe('standard__objectPage');
        expect(nav.attributes).toEqual({ objectApiName: 'Task', actionName: 'new' });
        expect(encodeDefaultFieldValues).toHaveBeenLastCalledWith({
            WhatId: ATUAL.ficha.id,
            Subject: `Apresentar ${ATUAL.familiasAusentes[0]} Masterchef`
        });
    });

    it('abre os registos relacionados', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        await clicar(raiz.querySelector('.op'));
        expect(ultimaNavegacao().attributes.recordId).toBe(ATUAL.oportunidades[0].id);
        await clicar(raiz.querySelector('.acao'));
        expect(ultimaNavegacao().attributes.recordId).toBe(ATUAL.acoes[0].id);
        await clicar(raiz.querySelector('.renovacao'));
        expect(ultimaNavegacao().attributes.recordId).toBe(ATUAL.cardex.renovacaoId);
    });

    it('expande um contacto com ligações de chamada e email', async () => {
        const el = await montar();
        const raiz = el.shadowRoot;
        await clicar(raiz.querySelector('.contacto__linha'));
        const det = raiz.querySelector('.contacto__det');
        expect(det).not.toBeNull();
        const ligacoes = [...det.querySelectorAll('a')].map((a) => a.getAttribute('href'));
        expect(ligacoes).toContain('tel:213470200');
        expect(ligacoes).toContain(`mailto:${ATUAL.contactos[0].email}`);
    });
});
