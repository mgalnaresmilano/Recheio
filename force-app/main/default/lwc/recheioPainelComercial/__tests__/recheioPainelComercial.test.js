import { createElement } from 'lwc';
import Componente from 'c/recheioPainelComercial';
import registos from '@salesforce/apex/RecheioPainelController.registos';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import obterContexto from '@salesforce/apex/RecheioAgenteController.contexto';

// Dados reais da org, gravados com scripts/dev/capturar_contextos.mjs.
const DADOS = require('./data/registos.json');
const CONTEXTO_TERRITORIO = require('../../recheioAgente/__tests__/data/territorio.json');

jest.mock('@salesforce/apex/RecheioAgenteController.contexto', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex/RecheioAgenteController.executar', () => ({ default: jest.fn() }), { virtual: true });

jest.mock(
    '@salesforce/apex/RecheioPainelController.registos',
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

async function esvaziar() {
    for (let i = 0; i < 5; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

describe('c-recheio-painel-comercial', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        obterContexto.mockResolvedValue(CONTEXTO_TERRITORIO);
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    it('mostra os dados reais e regista-se no refresco da página', async () => {
        const el = createElement('c-recheio-painel-comercial', { is: Componente });
        document.body.appendChild(el);
        registos.emit(DADOS);
        await esvaziar();
        jest.advanceTimersByTime(3000);
        await esvaziar();
        expect(el.shadowRoot.textContent.replace(/\s+/g, ' ').length).toBeGreaterThan(200);
        expect(registerRefreshHandler).toHaveBeenCalledTimes(1);
        document.body.removeChild(el);
        expect(unregisterRefreshHandler).toHaveBeenCalledWith('refresco');
    });

    it('traz o agente do território como ficha no cabeçalho do dia', async () => {
        const el = createElement('c-recheio-painel-comercial', { is: Componente });
        el.nomeComercial = 'Rui';
        document.body.appendChild(el);
        registos.emit(DADOS);
        await esvaziar();
        const agente = el.shadowRoot.querySelector('.hero .hero-agente c-recheio-agente');
        expect(agente).not.toBeNull();
        expect(agente.disposicao).toBe('ficha');
        expect(agente.modo).toBe('territorio');
        expect(agente.nomeComercial).toBe('Rui');
        const texto = agente.shadowRoot.textContent.replace(/\s+/g, ' ');
        expect(texto).toContain('Agente do território');
        expect(texto).toContain('Carteira de Rui');
        expect(agente.shadowRoot.querySelectorAll('.faixa__item').length).toBe(3);
    });
});
