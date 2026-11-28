import { createElement } from 'lwc';
import RecheioReiniciarDemo from 'c/recheioReiniciarDemo';
import obterEstado from '@salesforce/apex/RecheioReiniciarDemo.estado';
import executarReinicio from '@salesforce/apex/RecheioReiniciarDemo.reiniciar';

jest.mock('@salesforce/apex/RecheioReiniciarDemo.estado', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex/RecheioReiniciarDemo.reiniciar', () => ({ default: jest.fn() }), { virtual: true });

const verificacoes = (ok) =>
    ['renovacao', 'aprovacao', 'cardex', 'azeite', 'agente', 'agenda'].map((id) => ({
        id,
        rotulo: id,
        ok,
        detalhe: ok ? 'ok' : 'por repor'
    }));

const ESTADO_ENSAIO = { pronta: false, renovacaoId: '006000000000001AAA', verificacoes: verificacoes(false) };
const ESTADO_PRONTO = { pronta: true, renovacaoId: '006000000000001AAA', verificacoes: verificacoes(true) };

const esperar = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('c-recheio-reiniciar-demo', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        jest.clearAllMocks();
    });

    it('mostra o estado e reinicia depois de confirmar', async () => {
        obterEstado.mockResolvedValue(ESTADO_ENSAIO);
        executarReinicio.mockResolvedValue({ passos: ['2 propostas apagadas', 'Cardex reposto'], estado: ESTADO_PRONTO });
        const el = createElement('c-recheio-reiniciar-demo', { is: RecheioReiniciarDemo });
        document.body.appendChild(el);
        await esperar();

        const raiz = el.shadowRoot;
        expect(raiz.querySelectorAll('.verificacoes li')).toHaveLength(6);
        expect(raiz.querySelectorAll('.rch-ponto--vermelho')).toHaveLength(6);
        expect(raiz.querySelector('.rch-chip').textContent).toBe('Precisa de reinício');

        raiz.querySelector('button.reiniciar').click();
        await esperar();
        expect(executarReinicio).not.toHaveBeenCalled();
        raiz.querySelector('button.confirmar').click();
        await esperar();
        await esperar();

        expect(executarReinicio).toHaveBeenCalledTimes(1);
        expect(raiz.querySelectorAll('.passos li')).toHaveLength(2);
        expect(raiz.querySelector('.rch-chip').textContent).toBe('Pronta para apresentar');
        expect(raiz.querySelectorAll('.verificacoes .rch-ponto--verde')).toHaveLength(6);
    });

    it('mostra o erro quando faltam os dados da demo', async () => {
        obterEstado.mockRejectedValue({ body: { message: 'Não encontrei a conta Grupo Sabores do Tejo, Lda.' } });
        const el = createElement('c-recheio-reiniciar-demo', { is: RecheioReiniciarDemo });
        document.body.appendChild(el);
        await esperar();

        expect(el.shadowRoot.querySelector('.rch-estado--erro').textContent).toContain('Grupo Sabores do Tejo');
    });
});
