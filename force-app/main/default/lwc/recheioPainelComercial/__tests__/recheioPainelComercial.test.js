import { createElement } from 'lwc';
import Componente from 'c/recheioPainelComercial';
import registos from '@salesforce/apex/RecheioPainelController.registos';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';

// Dados reais da org, gravados com scripts/dev/capturar_contextos.mjs.
const DADOS = require('./data/registos.json');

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
});
