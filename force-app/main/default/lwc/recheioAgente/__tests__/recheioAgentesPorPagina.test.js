import { createElement } from 'lwc';
import RecheioAgenteTerritorio from 'c/recheioAgenteTerritorio';
import RecheioAgenteCliente from 'c/recheioAgenteCliente';
import RecheioAgenteOportunidade from 'c/recheioAgenteOportunidade';
import RecheioAgenteProposta from 'c/recheioAgenteProposta';
import obterContexto from '@salesforce/apex/RecheioAgenteController.contexto';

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

async function esvaziar() {
    for (let i = 0; i < 5; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

const RECORD_ID = '001000000000001AAA';

describe('agentes por página', () => {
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

    it.each([
        ['c-recheio-agente-territorio', RecheioAgenteTerritorio, 'territorio', 'Agente do território', null],
        ['c-recheio-agente-cliente', RecheioAgenteCliente, 'cliente', 'Agente do cliente', RECORD_ID],
        ['c-recheio-agente-oportunidade', RecheioAgenteOportunidade, 'oportunidade', 'Agente da oportunidade', RECORD_ID],
        ['c-recheio-agente-proposta', RecheioAgenteProposta, 'proposta', 'Agente da proposta', RECORD_ID]
    ])('%s abre sempre o agente no modo %s', async (tag, Componente, modo, titulo, recordId) => {
        obterContexto.mockResolvedValue(JSON.parse(JSON.stringify(CONTEXTOS[modo])));
        const el = createElement(tag, { is: Componente });
        if (recordId) {
            el.recordId = recordId;
        } else {
            el.nomeComercial = 'Rui';
        }
        document.body.appendChild(el);
        await esvaziar();

        const agente = el.shadowRoot.querySelector('c-recheio-agente');
        expect(agente.modo).toBe(modo);
        expect(agente.disposicao).toBe('lateral');
        expect(obterContexto).toHaveBeenCalledWith({ modo, recordId });
        expect(agente.shadowRoot.textContent).toContain(titulo);
    });
});
