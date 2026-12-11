import { createElement } from 'lwc';
import Componente from 'c/recheioCriarContrato';
import estadoProposta from '@salesforce/apex/RecheioContratoController.estadoProposta';
import criarContrato from '@salesforce/apex/RecheioContratoController.criarContrato';
import { navegacoes } from 'lightning/navigation';

const TOAST = 'lightning__showtoast';

jest.mock('@salesforce/apex/RecheioContratoController.estadoProposta', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex/RecheioContratoController.criarContrato', () => ({ default: jest.fn() }), { virtual: true });
jest.mock(
    'lightning/actions',
    () => ({ CloseActionScreenEvent: class extends CustomEvent { constructor() { super('close'); } } }),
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

const QUOTE = '0Q0g8000002lBy9CAE';
const APROVADA = {
    podeCriar: true,
    proposta: 'Cardex 2027 · Tasca do Chiado',
    versao: 2,
    conta: 'Tasca do Chiado',
    total: 181064.46,
    margem: 20.8,
    markup: 26.2,
    artigos: 44,
    inicio: '2027-01-01',
    fim: '2027-12-31',
    aprovacao: 'Aprovada pela Comercial',
    decisor: 'Joana Teixeira',
    clausulas: 12
};

async function esvaziar() {
    for (let i = 0; i < 5; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

async function montar(estado) {
    estadoProposta.mockResolvedValue(estado);
    const el = createElement('c-recheio-criar-contrato', { is: Componente });
    el.recordId = QUOTE;
    document.body.appendChild(el);
    await esvaziar();
    return el;
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const texto = (el) => el.shadowRoot.textContent.replace(/\s+/g, ' ');

describe('c-recheio-criar-contrato', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        navegacoes.length = 0;
        jest.clearAllMocks();
    });

    it('mostra o resumo da proposta aprovada e o que fica criado', async () => {
        const el = await montar(APROVADA);
        expect(estadoProposta).toHaveBeenCalledWith({ quoteId: QUOTE });
        const t = texto(el);
        expect(t).toContain('Cardex 2027 · Tasca do Chiado');
        expect(t).toContain('Aprovada pela Comercial');
        expect(t).toContain('181 064,46');
        expect(t).toContain('20,8 % · 26,2 %');
        expect(t).toContain('01/01/2027 a 31/12/2027');
        expect(t).toContain('12 ativas');
        expect(t).toContain('Contrato Cardex no CLM');
        expect($(el, '.cc__criar').disabled).toBe(false);
        expect(t).not.toMatch(/simula/i);
    });

    it('cria o contrato, fecha a ação e abre o contrato', async () => {
        criarContrato.mockResolvedValue({ id: '800g800002j95bpAAA', nome: 'Cardex 2027 · Tasca do Chiado', numero: '00000190' });
        const el = await montar(APROVADA);
        const fechos = jest.fn();
        const toasts = jest.fn();
        el.addEventListener('close', fechos);
        el.addEventListener(TOAST, toasts);

        $(el, '.cc__criar').click();
        await esvaziar();

        expect(criarContrato).toHaveBeenCalledWith({ quoteId: QUOTE });
        expect(toasts.mock.calls[0][0].detail.title).toBe('Contrato criado');
        expect(fechos).toHaveBeenCalled();
        expect(navegacoes[navegacoes.length - 1]).toEqual({
            type: 'standard__recordPage',
            attributes: { recordId: '800g800002j95bpAAA', actionName: 'view' }
        });
    });

    it('explica o bloqueio e não deixa criar', async () => {
        const el = await montar({ ...APROVADA, podeCriar: false, aprovacao: 'Requer aprovação', motivo: 'A proposta ainda não foi aprovada pela Comercial.' });
        expect(texto(el)).toContain('A proposta ainda não foi aprovada pela Comercial.');
        expect($(el, '.cc__criar').disabled).toBe(true);
        expect($(el, '.cc__passos')).toBeNull();
    });

    it('com contrato já criado oferece abri-lo', async () => {
        const el = await montar({
            ...APROVADA,
            podeCriar: false,
            motivo: 'Esta proposta já tem contrato.',
            contratoId: '800g800002j95bpAAA',
            contratoNome: 'Cardex 2027 · Tasca do Chiado',
            contratoNumero: '00000190'
        });
        expect(texto(el)).toContain('n.º 00000190');
        $(el, '.cc__aviso--ok button').click();
        await esvaziar();
        expect(navegacoes[navegacoes.length - 1].attributes.recordId).toBe('800g800002j95bpAAA');
    });

    it('mostra o erro do servidor ao criar e volta a ler a proposta', async () => {
        criarContrato.mockRejectedValue({ body: { message: 'Faltam datas de vigência.' } });
        const el = await montar(APROVADA);
        const toasts = jest.fn();
        el.addEventListener(TOAST, toasts);
        $(el, '.cc__criar').click();
        await esvaziar();
        expect(toasts.mock.calls[0][0].detail.message).toBe('Faltam datas de vigência.');
        expect(estadoProposta).toHaveBeenCalledTimes(2);
        expect(navegacoes).toHaveLength(0);
    });
});
