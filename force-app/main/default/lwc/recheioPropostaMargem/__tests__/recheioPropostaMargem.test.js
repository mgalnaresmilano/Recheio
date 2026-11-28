import { createElement } from 'lwc';
import Componente from 'c/recheioPropostaMargem';
import obter from '@salesforce/apex/RecheioPropostaController.obter';
import comparar from '@salesforce/apex/RecheioPropostaController.comparar';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';

// Dados reais da org, gravados com scripts/dev/capturar_contextos.mjs.
const DADOS = require('./data/proposta.json');

jest.mock(
    '@salesforce/apex/RecheioPropostaController.obter',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/RecheioPropostaController.comparar',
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

describe('c-recheio-proposta-margem', () => {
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
        const el = createElement('c-recheio-proposta-margem', { is: Componente });
        el.recordId = '0Q0g8000002d4KLCAY';
        document.body.appendChild(el);
        obter.emit(DADOS);
        await esvaziar();
        jest.advanceTimersByTime(3000);
        await esvaziar();
        expect(el.shadowRoot.textContent.replace(/\s+/g, ' ').length).toBeGreaterThan(200);
        expect(registerRefreshHandler).toHaveBeenCalledTimes(1);
        document.body.removeChild(el);
        expect(unregisterRefreshHandler).toHaveBeenCalledWith('refresco');
    });
});
