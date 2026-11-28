import { createElement } from 'lwc';
import RecheioAgente from 'c/recheioAgente';
import obterContexto from '@salesforce/apex/RecheioAgenteController.contexto';
import executarAcao from '@salesforce/apex/RecheioAgenteController.executar';

// Contextos reais da org, gravados com scripts/dev/capturar_contextos.mjs.
const CONTEXTOS = {
    territorio: require('./data/territorio.json'),
    cliente: require('./data/cliente.json'),
    oportunidade: require('./data/oportunidade.json'),
    proposta: require('./data/proposta.json')
};

jest.mock('@salesforce/apex/RecheioAgenteController.contexto', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex/RecheioAgenteController.executar', () => ({ default: jest.fn() }), { virtual: true });
jest.mock(
    'lightning/refresh',
    () => ({
        RefreshEvent: class extends CustomEvent {
            constructor() {
                super('lightning__refreshevent', { bubbles: true, composed: true });
            }
        },
        registerRefreshHandler: jest.fn(),
        unregisterRefreshHandler: jest.fn()
    }),
    { virtual: true }
);
jest.mock('lightning/uiRecordApi', () => ({ notifyRecordUpdateAvailable: jest.fn(() => Promise.resolve()) }), { virtual: true });

function contexto(modo) {
    const c = JSON.parse(JSON.stringify(CONTEXTOS[modo]));
    if (modo === 'proposta') {
        // Rascunho por aprovar, para exercitar todos os guiões com ação.
        Object.assign(c.proposta, { aprovacao: null, editavel: true, estado: 'Draft' });
    }
    return c;
}

async function esvaziar() {
    for (let i = 0; i < 5; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

/** Avança o relógio da simulação até o agente acabar de escrever. */
async function avancarAteFim(el, limiteMs = 30000) {
    for (let t = 0; t < limiteMs; t += 100) {
        jest.advanceTimersByTime(100);
        // eslint-disable-next-line no-await-in-loop
        await esvaziar();
        if (!el.shadowRoot.querySelector('.chat__estado--ocupado')) {
            return;
        }
    }
    const passos = [...el.shadowRoot.querySelectorAll('[class*="paso"]')].map((p) => p.className).join(',');
    throw new Error(`O agente não terminou o turno: ${passos} …${el.shadowRoot.textContent.replace(/\s+/g, ' ').slice(-200)}`);
}

async function montar(modo) {
    obterContexto.mockResolvedValue(contexto(modo));
    const el = createElement('c-recheio-agente', { is: RecheioAgente });
    el.modo = modo;
    el.recordId = modo === 'territorio' ? undefined : '001000000000001AAA';
    el.nomeComercial = 'Rui';
    document.body.appendChild(el);
    await esvaziar();
    return el;
}

const textoDe = (el) => el.shadowRoot.textContent.replace(/\s+/g, ' ');

describe('c-recheio-agente', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        executarAcao.mockResolvedValue({ ok: true, mensagem: 'Feito', registoId: '0Q0000000000001AAA', registoTipo: 'Quote', registoNome: 'PRO-2026-0151 · v1', detalhes: ['44 linhas'] });
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    it.each(['territorio', 'cliente', 'oportunidade', 'proposta'])('mostra cabeçalho, faixa e sugestões no modo %s', async (modo) => {
        const el = await montar(modo);
        const texto = textoDe(el);
        expect(texto).toContain('Agente d');
        expect(el.shadowRoot.querySelectorAll('.faixa__item').length).toBe(3);
        expect(el.shadowRoot.querySelectorAll('[data-id]').length).toBeGreaterThanOrEqual(3);
    });

    it.each(['territorio', 'cliente', 'oportunidade', 'proposta'])('responde a todas as sugestões do modo %s e confirma as ações', async (modo) => {
        const el = await montar(modo);
        const ids = [...el.shadowRoot.querySelectorAll('button.sugerencia')].map((b) => b.dataset.id);
        expect(ids.length).toBeGreaterThanOrEqual(3);
        const ultimaMensagem = () => {
            const ms = el.shadowRoot.querySelectorAll('.mensaje--agente');
            return ms[ms.length - 1];
        };
        let acoes = 0;
        for (const id of ids) {
            el.shadowRoot.querySelector(`button.sugerencia[data-id="${id}"]`).click();
            // eslint-disable-next-line no-await-in-loop
            await avancarAteFim(el);
            const resposta = ultimaMensagem();
            expect(resposta.textContent.replace(/\s+/g, ' ').length).toBeGreaterThan(40);
            expect(resposta.classList.contains('mensaje--erro')).toBe(false);
            const alvo = resposta.querySelector('lightning-button.opcion__boton, lightning-button.confirmar__si');
            if (alvo) {
                alvo.click();
                // eslint-disable-next-line no-await-in-loop
                await avancarAteFim(el);
                acoes += 1;
                expect(executarAcao).toHaveBeenCalledTimes(acoes);
                expect(ultimaMensagem().classList.contains('mensaje--erro')).toBe(false);
            }
        }
        expect(acoes).toBeGreaterThan(0);
    });
});
