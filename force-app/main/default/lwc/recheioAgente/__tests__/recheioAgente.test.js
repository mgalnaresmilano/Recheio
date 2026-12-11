import { createElement } from 'lwc';
import RecheioAgente from 'c/recheioAgente';
import { MODOS, interpretar } from 'c/recheioAgenteMotor';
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

async function montar(modo, disposicao) {
    obterContexto.mockResolvedValue(contexto(modo));
    const el = createElement('c-recheio-agente', { is: RecheioAgente });
    el.modo = modo;
    el.recordId = modo === 'territorio' ? undefined : '001000000000001AAA';
    el.nomeComercial = 'Rui';
    if (disposicao) {
        el.disposicao = disposicao;
    }
    document.body.appendChild(el);
    await esvaziar();
    return el;
}

/** Agente da proposta com um contexto à medida (aprovada, com contrato…). */
function montarCom(ctx) {
    obterContexto.mockResolvedValue(ctx);
    const el = createElement('c-recheio-agente', { is: RecheioAgente });
    el.modo = 'proposta';
    el.recordId = '0Q0000000000001AAA';
    document.body.appendChild(el);
    return el;
}

/** Espera que o agente da proposta acabe a resposta com que arranca sozinho. */
async function esperarArranque(el) {
    for (let t = 0; t < 30000 && !el.shadowRoot.querySelector('button.seguinte'); t += 100) {
        jest.advanceTimersByTime(100);
        // eslint-disable-next-line no-await-in-loop
        await esvaziar();
    }
    await avancarAteFim(el);
}

const textoDe = (el) => el.shadowRoot.textContent.replace(/\s+/g, ' ');
const ultimaMensagem = (el) => {
    const ms = el.shadowRoot.querySelectorAll('.mensaje--agente');
    return ms[ms.length - 1];
};
const seguintes = (el) => [...ultimaMensagem(el).querySelectorAll('button.seguinte')].map((b) => b.dataset.id);
const recomendado = (el) => ultimaMensagem(el).querySelector('button.seguinte--recomendado').dataset.id;

/** O contexto depois de uma ação que levou a margem ao objetivo. */
function propostaNoObjetivo() {
    const c = contexto('proposta');
    Object.assign(c.proposta, { margem: 22.1, equivalentes: [] });
    return c;
}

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

    it.each(['territorio', 'cliente', 'oportunidade'])('mostra cabeçalho, faixa e sugestões no modo %s', async (modo) => {
        const el = await montar(modo);
        const texto = textoDe(el);
        expect(texto).toContain('Agente d');
        expect(texto).not.toContain('Simulação');
        expect(el.shadowRoot.querySelectorAll('.faixa__item').length).toBe(3);
        expect(el.shadowRoot.querySelectorAll('[data-id]').length).toBeGreaterThanOrEqual(3);
    });

    it.each(['territorio', 'cliente', 'oportunidade'])('responde a todas as sugestões do modo %s e confirma as ações', async (modo) => {
        const el = await montar(modo);
        const ids = [...el.shadowRoot.querySelectorAll('button.sugerencia')].map((b) => b.dataset.id);
        expect(ids.length).toBeGreaterThanOrEqual(3);
        let acoes = 0;
        for (const id of ids) {
            el.shadowRoot.querySelector(`button.sugerencia[data-id="${id}"]`).click();
            // eslint-disable-next-line no-await-in-loop
            await avancarAteFim(el);
            const resposta = ultimaMensagem(el);
            expect(resposta.textContent.replace(/\s+/g, ' ').length).toBeGreaterThan(40);
            expect(resposta.classList.contains('mensaje--erro')).toBe(false);
            const alvo = resposta.querySelector('lightning-button.opcion__boton, lightning-button.confirmar__si');
            if (alvo) {
                alvo.click();
                // eslint-disable-next-line no-await-in-loop
                await avancarAteFim(el);
                acoes += 1;
                expect(executarAcao).toHaveBeenCalledTimes(acoes);
                expect(ultimaMensagem(el).classList.contains('mensaje--erro')).toBe(false);
            }
        }
        expect(acoes).toBeGreaterThan(0);
    });

    it('na proposta arranca sozinho com a margem e mostra os passos logo por baixo', async () => {
        const el = await montar('proposta');
        await esperarArranque(el);
        const texto = textoDe(el);
        expect(el.shadowRoot.querySelectorAll('.faixa__item').length).toBe(3);
        expect(el.shadowRoot.querySelector('.faixa__item').textContent).toContain('20,8 %');
        expect(el.shadowRoot.querySelectorAll('.mensaje--usuario').length).toBe(0);
        expect(el.shadowRoot.querySelectorAll('button.sugerencia:not(.seguinte)').length).toBe(0);
        expect(texto).toContain('A margem está em 20,8 %');
        expect(texto).toContain('abaixo do objetivo de 22 %');
        expect(seguintes(el)).toEqual(['equivalentes', 'limiar', 'reforcos']);
        expect(recomendado(el)).toBe('equivalentes');
        expect(ultimaMensagem(el).querySelector('.seguinte__detalhe').textContent).toBe('1 artigo · margem → 21,8 %');
    });

    it('guia a proposta passo a passo até à margem objetivo e depois propõe o envio para aprovação', async () => {
        const el = await montar('proposta');
        await esperarArranque(el);

        ultimaMensagem(el).querySelector('button.seguinte[data-id="equivalentes"]').click();
        await avancarAteFim(el);
        expect(ultimaMensagem(el).textContent).toContain('Leite condensado Masterchef');
        expect(ultimaMensagem(el).textContent).toContain('20,8 % para 21,8 %');
        expect(ultimaMensagem(el).querySelector('.seguintes')).toBeNull();

        const depois = propostaNoObjetivo();
        executarAcao.mockResolvedValueOnce({
            ok: true,
            mensagem: '1 artigo trocado',
            registoId: el.recordId,
            registoTipo: 'Quote',
            detalhes: [],
            contexto: depois
        });
        obterContexto.mockResolvedValue(depois);
        ultimaMensagem(el).querySelector('lightning-button.confirmar__si').click();
        await avancarAteFim(el);
        expect(executarAcao).toHaveBeenCalledWith(expect.objectContaining({ acao: 'trocarEquivalentes' }));
        expect(ultimaMensagem(el).textContent).toContain('A margem sobe de 20,8 % para 22,1 %');
        expect(ultimaMensagem(el).querySelector('lightning-button.ligacao')).toBeNull();
        expect(seguintes(el)[0]).toBe('submeter');
        expect(recomendado(el)).toBe('submeter');

        ultimaMensagem(el).querySelector('button.seguinte[data-id="submeter"]').click();
        await avancarAteFim(el);
        expect(ultimaMensagem(el).textContent).toContain('A margem está no objetivo.');
        ultimaMensagem(el).querySelector('lightning-button.confirmar__si').click();
        await avancarAteFim(el);
        expect(executarAcao).toHaveBeenLastCalledWith(expect.objectContaining({ acao: 'submeter' }));
    });

    it('propõe várias opções de artigos que sobem a margem e junta a escolhida', async () => {
        const el = await montar('proposta');
        await esperarArranque(el);
        ultimaMensagem(el).querySelector('button.seguinte[data-id="reforcos"]').click();
        await avancarAteFim(el);
        const opcoes = ultimaMensagem(el).querySelectorAll('.opcion');
        expect(opcoes.length).toBe(3);
        for (const o of opcoes) {
            expect(o.querySelector('.opcion__ganho').textContent).toMatch(/^\+[\d\s]+\s€ de margem\/ano$/);
            expect(o.querySelectorAll('.opcion__linha').length).toBeGreaterThan(0);
        }
        expect(ultimaMensagem(el).textContent).not.toContain('Detergente');

        opcoes[0].querySelector('lightning-button.opcion__boton').click();
        await avancarAteFim(el);
        const [chamada] = executarAcao.mock.calls[0];
        expect(chamada.acao).toBe('adicionarArtigos');
        expect(JSON.parse(chamada.parametros).artigos.length).toBeGreaterThan(0);
    });

    it('na proposta entende cada sugestão escrita à mão', async () => {
        const el = await montar('proposta');
        await esperarArranque(el);
        for (const s of MODOS.proposta.sugestoes) {
            expect(interpretar(s.texto, 'proposta').tipo).toBe(s.id);
            const entrada = el.shadowRoot.querySelector('.chat__entrada');
            entrada.value = s.texto;
            entrada.dispatchEvent(new CustomEvent('input'));
            // eslint-disable-next-line no-await-in-loop
            await esvaziar();
            el.shadowRoot.querySelector('.chat__enviar').click();
            // eslint-disable-next-line no-await-in-loop
            await avancarAteFim(el);
            const resposta = ultimaMensagem(el);
            expect(resposta.textContent.replace(/\s+/g, ' ').length).toBeGreaterThan(40);
            expect(resposta.classList.contains('mensaje--erro')).toBe(false);
        }
    });

    it('com a v2 aprovada recomenda o contrato e cria-o a partir da proposta', async () => {
        const aprovada = contexto('proposta');
        Object.assign(aprovada.proposta, {
            nome: 'PRO-2026-0151 · Renovação Cardex 2027 · v2', versao: 2, versoes: 2,
            aprovacao: 'Approved', editavel: false, estado: 'Draft', clausulas: 12
        });
        const depois = JSON.parse(JSON.stringify(aprovada));
        Object.assign(depois.proposta, { contratoId: '800000000000001AAA', contratoNumero: '00000123', contratoNome: 'Cardex 2027 · Grupo Sabores do Tejo' });
        obterContexto.mockResolvedValue(aprovada);
        const el = montarCom(aprovada);
        await esperarArranque(el);
        expect(textoDe(el)).toContain('A Comercial já aprovou esta versão. Já podes criar o contrato Cardex');
        expect(seguintes(el)).toEqual(['contrato']);
        expect(recomendado(el)).toBe('contrato');

        ultimaMensagem(el).querySelector('button.seguinte[data-id="contrato"]').click();
        await avancarAteFim(el);
        const proposta = ultimaMensagem(el).textContent.replace(/\s+/g, ' ');
        expect(proposta).toContain('está aprovada pela Comercial');
        expect(proposta).toContain('os 44 artigos aos preços da proposta');
        expect(proposta).toContain('as 12 cláusulas comerciais da biblioteca CLM');
        expect(proposta).toContain('Crio o contrato?');
        const confirmar = ultimaMensagem(el).querySelector('lightning-button.confirmar__si');
        expect(confirmar.label).toBe('Sim, cria o contrato');

        executarAcao.mockResolvedValueOnce({
            ok: true,
            mensagem: 'Criei o Cardex 2027 · Grupo Sabores do Tejo, contrato n.º 00000123',
            registoId: '800000000000001AAA',
            registoTipo: 'Contract',
            registoNome: 'Cardex 2027 · Grupo Sabores do Tejo',
            detalhes: ['44 artigos com os preços líquidos da proposta · 181 064,46 € por ano'],
            contexto: depois
        });
        obterContexto.mockResolvedValue(depois);
        confirmar.click();
        await avancarAteFim(el);
        expect(executarAcao).toHaveBeenLastCalledWith(expect.objectContaining({ acao: 'criarContrato', modo: 'proposta' }));
        const fim = ultimaMensagem(el);
        expect(fim.textContent).toContain('Criei o Cardex 2027 · Grupo Sabores do Tejo, contrato n.º 00000123.');
        expect(fim.textContent).toContain('DocuSign');
        expect(fim.querySelector('lightning-button.ligacao').label).toBe('Abrir o contrato');
        const faixa = [...el.shadowRoot.querySelectorAll('.faixa__item')].map((i) => i.textContent);
        expect(faixa.length).toBe(4);
        expect(faixa[3]).toContain('00000123');
        expect(fim.querySelector('button.seguinte[data-id="versao"]')).toBeNull();
        expect(executarAcao).toHaveBeenCalledTimes(1);
    });

    it('na v1 aprovada com pedido do cliente propõe só o contrato', async () => {
        const v1 = contexto('proposta');
        Object.assign(v1.proposta, { aprovacao: 'Approved', editavel: false, clausulas: 12 });
        expect(v1.proposta.pedido.linhas.length).toBeGreaterThan(0);
        const el = montarCom(v1);
        await esperarArranque(el);
        expect(seguintes(el)).toEqual(['contrato']);
        expect(textoDe(el)).not.toContain('Responde ao pedido');
        expect(interpretar('Responde ao pedido do cliente', 'proposta').tipo).toBe('ajuda');
    });

    it('explica porque ainda não cria o contrato numa proposta por aprovar', async () => {
        const el = await montar('proposta');
        await esperarArranque(el);
        expect(seguintes(el)).not.toContain('contrato');
        const entrada = el.shadowRoot.querySelector('.chat__entrada');
        entrada.value = 'Cria o contrato';
        entrada.dispatchEvent(new CustomEvent('input'));
        await esvaziar();
        el.shadowRoot.querySelector('.chat__enviar').click();
        await avancarAteFim(el);
        const texto = ultimaMensagem(el).textContent.replace(/\s+/g, ' ');
        expect(texto).toContain('Ainda não posso criar o contrato: a proposta precisa da aprovação da Comercial antes do contrato.');
        expect(texto).toContain('Envia para aprovação');
        expect(ultimaMensagem(el).querySelector('lightning-button.confirmar__si')).toBeNull();
        expect(executarAcao).not.toHaveBeenCalled();
    });

    it('com o contrato já criado leva-te a ele em vez de criar outro', async () => {
        const criado = contexto('proposta');
        Object.assign(criado.proposta, {
            aprovacao: 'Approved', editavel: false, versao: 2, versoes: 2,
            contratoId: '800000000000001AAA', contratoNumero: '00000123', bloqueioContrato: 'A proposta já tem o contrato 00000123.'
        });
        const el = montarCom(criado);
        await esperarArranque(el);
        expect(textoDe(el)).toContain('O contrato 00000123 já foi criado a partir dela.');
        expect(ultimaMensagem(el).querySelector('lightning-button.ligacao').label).toBe('Abrir o contrato');
        expect(ultimaMensagem(el).querySelector('.seguintes')).toBeNull();
        expect(interpretar('Envia o contrato para assinatura', 'proposta').tipo).toBe('contrato');
    });

    it('na ficha do painel não repete a saudação nem mostra o aviso de simulação', async () => {
        const el = await montar('territorio', 'ficha');
        const texto = textoDe(el);
        expect(el.shadowRoot.querySelector('.agente--ficha')).not.toBeNull();
        expect(texto).toContain('Sou o agente do teu território');
        expect(texto).not.toMatch(/Bom dia|Boa tarde|Boa noite/);
        expect(texto).not.toContain('Simulação');
        expect(el.shadowRoot.querySelectorAll('button.sugerencia').length).toBe(4);
    });

    it('pensa por fases e explica cada passo com os dados da carteira', async () => {
        const el = await montar('territorio', 'ficha');
        el.shadowRoot.querySelector('button.sugerencia[data-id="visitas"]').click();
        await esvaziar();
        const avancar = async (ms) => {
            for (let t = 0; t < ms; t += 100) {
                jest.advanceTimersByTime(100);
                // eslint-disable-next-line no-await-in-loop
                await esvaziar();
            }
        };
        const pensamentos = () => [...el.shadowRoot.querySelectorAll('.pensamento')].map((p) => p.textContent.trim());

        await avancar(300);
        expect(textoDe(el)).toContain('A pensar');
        expect(pensamentos()).toEqual(['A ler os dados atuais no Salesforce']);

        await avancar(3000);
        expect(pensamentos()).toEqual([
            'A ler os dados atuais no Salesforce',
            'Pedido: os clientes que precisam de visita esta semana, por ordem de prioridade.',
            'Critério: risco de perda (compras em queda ou paradas), Cardex a vencer sem proposta e visitas já marcadas.',
            'Plano: 5 passos em Accounts & Opportunities, Contract e Activities.'
        ]);
        expect(el.shadowRoot.querySelector('.pasos')).toBeNull();

        await avancar(600);
        expect(textoDe(el)).toContain('A analisar os dados · passo 1 de 5');
        expect(el.shadowRoot.querySelector('.paso__detalhe').textContent).toBe('18 clientes · 2,4 M€ faturados nos últimos 12 meses');

        // Ao fim do tempo que o agente demorava antes (2,6 s a pensar + 3,6 s de passos), ainda trabalha.
        await avancar(6200 - 3900);
        expect(el.shadowRoot.querySelector('.chat__estado--ocupado')).not.toBeNull();
        const detalhes = [...el.shadowRoot.querySelectorAll('.paso__detalhe')].map((d) => d.textContent);
        expect(detalhes).toContain('5 clientes em risco · maior queda: Churrasqueira Brasa Viva (−46,0 %, sem compras há 41 dias)');
        expect(detalhes).toContain('6 Cardex terminam nos próximos 60 dias · 2 sem proposta');

        await avancarAteFim(el);
        expect(el.shadowRoot.querySelector('.pensamento')).toBeNull();
        expect(textoDe(el)).toContain('5 passos · Ver passos');
    });
});
