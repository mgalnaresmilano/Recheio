import { createElement } from 'lwc';
import Componente from 'c/recheioContrato360';
import painel from '@salesforce/apex/RecheioContratoController.painel';
import gerarDocumento from '@salesforce/apex/RecheioContratoController.gerarDocumento';
import gerarRevisaoInterna from '@salesforce/apex/RecheioContratoController.gerarRevisaoInterna';
import enviarAssinatura from '@salesforce/apex/RecheioContratoController.enviarAssinatura';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import { navegacoes } from 'lightning/navigation';

// Dados reais da org: painel do contrato de teste ponta a ponta, já assinado e ativo.
const ATIVO = require('./data/contrato.json');

const TOAST = 'lightning__showtoast';
const PDF = '069g800000CNnXNAA1';

jest.mock(
    '@salesforce/apex/RecheioContratoController.painel',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);
jest.mock('@salesforce/apex/RecheioContratoController.gerarDocumento', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex/RecheioContratoController.gerarRevisaoInterna', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex/RecheioContratoController.enviarAssinatura', () => ({ default: jest.fn() }), { virtual: true });
jest.mock('@salesforce/apex', () => ({ refreshApex: jest.fn(() => Promise.resolve()) }), { virtual: true });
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

function copia(alteracoes = {}, documentos) {
    const d = JSON.parse(JSON.stringify(ATIVO));
    Object.assign(d.contrato, alteracoes);
    if (documentos) {
        d.documentos = documentos;
    }
    return d;
}

const RASCUNHO = {
    estado: 'Draft',
    estadoAssinatura: 'Por enviar',
    estadoSap: 'Pendente',
    envelope: null,
    envioAssinatura: null,
    dataAssinatura: null,
    clienteAssinou: null,
    recheioAssinou: null,
    ativadoEm: null,
    envioSap: null,
    referenciaSap: null
};

async function esvaziar() {
    for (let i = 0; i < 6; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

async function assentar(ms = 3000) {
    await esvaziar();
    jest.advanceTimersByTime(ms);
    await esvaziar();
}

async function montar(dados = ATIVO) {
    const el = createElement('c-recheio-contrato360', { is: Componente });
    el.recordId = dados.contrato.id;
    document.body.appendChild(el);
    painel.emit(dados);
    await assentar();
    return el;
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const $$ = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)];
const texto = (no) => no.textContent.replace(/\s+/g, ' ');
const linhas = (el) => $$(el, '.tab__linha').map((l) => l.dataset.linha);
const ultimaNavegacao = () => navegacoes[navegacoes.length - 1];

async function clicar(no) {
    no.click();
    await assentar();
}

describe('c-recheio-contrato360', () => {
    const consoleErro = console.error;

    beforeAll(() => {
        // O cssom do jsdom não conhece @container; o browser e o compilador LWC sim.
        jest.spyOn(console, 'error').mockImplementation((erro, ...resto) => {
            if (!String(erro && erro.message ? erro.message : erro).includes('Could not parse CSS stylesheet')) {
                consoleErro(erro, ...resto);
            }
        });
    });

    afterAll(() => {
        console.error.mockRestore();
    });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-12-10T15:00:00'));
    });

    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
        navegacoes.length = 0;
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    it('mostra o contrato real com os KPIs e regista-se no refresco da página', async () => {
        const el = await montar();
        const t = texto(el.shadowRoot);
        expect(t).toContain('Contrato 360');
        expect(t).toContain('Contrato n.º 00000190');
        expect($$(el, '.rch-barra__fim .rch-chip').map((x) => texto(x).trim())).toEqual(['DocuSign · Assinado', 'SAP/POS · Confirmado', 'Começa em 22 dias']);
        const kpis = $$(el, '.kpi').map((k) => texto(k));
        expect(kpis[0]).toContain('181 mil €');
        expect(kpis[1]).toContain('20,8 %');
        expect(kpis[1]).toContain('Markup 26,2 %');
        expect(kpis[2]).toContain('8816 €');
        expect(kpis[3]).toContain('22 dias');
        expect(t).not.toMatch(/simula/i);
        expect(registerRefreshHandler).toHaveBeenCalledTimes(1);
        document.body.removeChild(el);
        expect(unregisterRefreshHandler).toHaveBeenCalledWith('refresco');
    });

    it('deixa o ciclo de vida ao path da página e não volta a enviar um contrato ativo', async () => {
        const el = await montar();
        expect(texto(el.shadowRoot)).not.toContain('Ciclo de vida');
        expect($(el, '.assin__acoes')).toBeNull();
        await clicar($(el, `.doc[data-id="${PDF}"]`));
        expect(ultimaNavegacao()).toEqual({ type: 'standard__namedPage', attributes: { pageName: 'filePreview' }, state: { selectedRecordId: PDF } });
    });

    it('abre cada KPI com o seu detalhe e fecha com Esc', async () => {
        const el = await montar();
        const esperado = {
            valor: ['Valor por família', 'Mercearia', 'Arroz basmati Atlantic 5 kg'],
            margem: ['Semáforo de margem dos artigos', 'Abaixo do mínimo, aprovado', 'Aprovação das condições'],
            poupanca: ['Onde o cliente mais poupa', 'Rappel por volume'],
            vigencia: ['Marcos do contrato', 'Pré-aviso de renovação', 'Fim da vigência']
        };
        for (const [id, frases] of Object.entries(esperado)) {
            // eslint-disable-next-line no-await-in-loop
            await clicar($(el, `.kpi[data-id="${id}"]`));
            const det = $(el, '.rch-det');
            frases.forEach((f) => expect(texto(det)).toContain(f));
        }
        $(el, '.rch-det').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await assentar();
        expect($(el, '.rch-det')).toBeNull();
    });

    it('filtra as linhas pela família a partir do detalhe do valor', async () => {
        const el = await montar();
        await clicar($(el, '.kpi[data-id="valor"]'));
        await clicar($(el, '.barra-h[data-familia="Peixaria"]'));
        expect(linhas(el)).toHaveLength(2);
        expect($(el, '.chip-fam--ativo').dataset.familia).toBe('Peixaria');
        await clicar($(el, '.limpar'));
        expect(linhas(el)).toHaveLength(10);
    });

    it('ordena, filtra pelo semáforo, procura e mostra todas as linhas com foto', async () => {
        const el = await montar();
        expect(linhas(el)).toHaveLength(10);
        expect(texto($(el, '.tab__linha'))).toContain('Arroz basmati Atlantic 5 kg');
        expect($(el, '.foto__img').getAttribute('src')).toMatch(/^\/resource\/Recheio_img_/);

        await clicar($(el, '.rch-seg__op[data-id="Vermelho"]'));
        expect(linhas(el)).toHaveLength(8);
        await clicar($(el, '.rch-seg__op[data-id="todas"]'));

        const procura = $(el, '.linhas__ferr .procura__campo');
        procura.value = 'limao';
        procura.dispatchEvent(new CustomEvent('input'));
        await assentar();
        expect(linhas(el)).toHaveLength(1);
        expect(texto($(el, '.tab__linha'))).toContain('Limão');
        procura.value = '';
        procura.dispatchEvent(new CustomEvent('input'));
        await assentar();

        await clicar($(el, '.tab__ordem[data-campo="artigo"]'));
        const primeiro = texto($(el, '.tab__titulo'));
        await clicar($(el, '.tab__ordem[data-campo="artigo"]'));
        expect(texto($(el, '.tab__titulo'))).not.toBe(primeiro);

        await clicar($(el, '.linhas__mais button'));
        expect(linhas(el)).toHaveLength(44);

        await clicar($(el, '.tab__linha'));
        expect(ultimaNavegacao().type).toBe('standard__recordPage');
    });

    it('mostra as cláusulas da biblioteca CLM com os valores do contrato', async () => {
        const el = await montar();
        expect(texto(el.shadowRoot)).toContain('12 cláusulas ativas');
        expect($$(el, '.cl')).toHaveLength(12);
        expect($$(el, 'lightning-formatted-rich-text')).toHaveLength(1);
        expect($$(el, '.cl__seccao').map((s) => texto(s))).toEqual(
            expect.arrayContaining([expect.stringContaining('Cardex e preços'), expect.stringContaining('Vigência e jurídico')])
        );
        expect(texto($(el, '.tokens'))).toContain('509876543');

        await clicar($(el, '.cl__ferr .rch-botao-mini'));
        expect($$(el, 'lightning-formatted-rich-text')).toHaveLength(12);

        await clicar($(el, '.cl__seg .rch-seg__op[data-id="Pagamento e rappel"]'));
        expect($$(el, '.cl')).toHaveLength(3);

        const procura = $(el, '.cl__ferr .procura__campo');
        procura.value = 'foro';
        procura.dispatchEvent(new CustomEvent('input'));
        await assentar();
        expect($$(el, '.cl')).toHaveLength(0);
        await clicar($(el, '.cl__seg .rch-seg__op[data-id="todas"]'));
        expect($$(el, '.cl')).toHaveLength(1);
        expect(texto($(el, '.cl'))).toContain('Lei aplicável e foro');
    });

    it('abre os documentos e distingue o do cliente da revisão interna', async () => {
        const el = await montar();
        const docs = $$(el, '.doc');
        expect(docs).toHaveLength(4);
        expect(texto(docs[0])).toContain('Para o cliente');
        expect(texto(docs[2])).toContain('Uso interno');
        await clicar(docs[1]);
        expect(ultimaNavegacao().state.selectedRecordId).toBe('069g800000CNnVlAAL');
    });

    it('num rascunho sem documento gera o documento e acompanha até aparecer', async () => {
        gerarDocumento.mockResolvedValue();
        const el = await montar(copia({ ...RASCUNHO, criadoEm: '2026-12-09T10:00:00.000Z' }, []));
        const botaoGerar = $$(el, '.docs__acoes button').find((b) => b.textContent.includes('Gerar documento'));
        expect(botaoGerar).toBeDefined();
        expect(texto($(el, '.assin__acoes'))).toContain('Gere primeiro o documento do contrato');
        expect($(el, '.assin__enviar')).toBeNull();

        const toasts = jest.fn();
        el.addEventListener(TOAST, toasts);
        await clicar(botaoGerar);
        expect(gerarDocumento).toHaveBeenCalledWith({ contratoId: ATIVO.contrato.id });
        expect($(el, '.docs__a-gerar')).not.toBeNull();
        expect($(el, '.assin__acoes')).toBeNull();
        expect($(el, '.ao-vivo')).not.toBeNull();

        refreshApex.mockClear();
        await assentar(8000);
        expect(refreshApex).toHaveBeenCalled();

        painel.emit(copia({ ...RASCUNHO, criadoEm: '2026-12-09T10:00:00.000Z' }));
        await assentar();
        expect(toasts.mock.calls.map((c) => c[0].detail.title)).toContain('Documento do contrato pronto');
        expect(texto($(el, '.assin__enviar'))).toContain('Enviar para assinatura');
    });

    it('envia para assinatura e avisa quando o cliente assina', async () => {
        enviarAssinatura.mockResolvedValue();
        const el = await montar(copia(RASCUNHO));
        const toasts = jest.fn();
        el.addEventListener(TOAST, toasts);
        await clicar($(el, '.assin__enviar'));
        expect(enviarAssinatura).toHaveBeenCalledWith({ contratoId: ATIVO.contrato.id });

        painel.emit(copia({ ...RASCUNHO, estado: 'Awaiting Signature', estadoAssinatura: 'Aberto pelo cliente', envelope: 'D059F9A7-BA59' }));
        await assentar();
        expect($(el, '.assin__enviar')).toBeNull();
        expect(texto($(el, '.assin .rch-cartao__meta'))).toContain('Aberto pelo cliente');
        expect($(el, '.etapa--atual').textContent).toContain('Aberto pelo cliente');
        expect(texto($(el, '.signatarios'))).toContain('Abriu o envelope');

        painel.emit(ATIVO);
        await assentar();
        expect(toasts.mock.calls.map((c) => c[0].detail.title)).toEqual(
            expect.arrayContaining(['Enviado para assinatura', 'O cliente abriu o envelope', 'Contrato assinado pelas duas partes'])
        );
        expect(texto($(el, '.signatarios'))).toContain('Assinou a');
    });

    it('mostra o erro do servidor ao enviar para assinatura', async () => {
        enviarAssinatura.mockRejectedValue({ body: { message: 'Indique o decisor do cliente que assina o contrato.' } });
        const el = await montar(copia(RASCUNHO));
        const toasts = jest.fn();
        el.addEventListener(TOAST, toasts);
        await clicar($(el, '.assin__enviar'));
        expect(toasts.mock.calls[0][0].detail).toEqual(expect.objectContaining({ variant: 'error', message: 'Indique o decisor do cliente que assina o contrato.' }));
    });

    it('gera a revisão interna quando ainda não existe', async () => {
        gerarRevisaoInterna.mockResolvedValue();
        const el = await montar(copia({}, ATIVO.documentos.filter((d) => !d.interno)));
        const botao = $$(el, '.docs__acoes button').find((b) => b.textContent.includes('Revisão interna'));
        await clicar(botao);
        expect(gerarRevisaoInterna).toHaveBeenCalledWith({ contratoId: ATIVO.contrato.id });
    });

    it('mostra o erro do painel', async () => {
        const el = createElement('c-recheio-contrato360', { is: Componente });
        el.recordId = ATIVO.contrato.id;
        document.body.appendChild(el);
        painel.error({ message: 'Sem acesso ao contrato.' });
        await assentar();
        expect($(el, '.rch-estado--erro')).not.toBeNull();
    });
});
