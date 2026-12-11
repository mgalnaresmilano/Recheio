import { createElement } from 'lwc';
import Componente from 'c/recheioOportunidadeInsight';
import obter from '@salesforce/apex/RecheioOportunidadeController.obter';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import { navegacoes } from 'lightning/navigation';
import { encodeDefaultFieldValues } from 'lightning/pageReferenceUtils';

// Dados reais da org, gravados com scripts/dev/capturar_contextos.mjs.
const DADOS = require('./data/oportunidade.json');
const ATUAL = require('./data/oportunidade-atual.json');

const LEITE = '01tg80000092zQhAAI';
const OVOS = '01tg80000092zR1AAI';

jest.mock(
    '@salesforce/apex/RecheioOportunidadeController.obter',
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

async function assentar() {
    await esvaziar();
    jest.advanceTimersByTime(3000);
    await esvaziar();
}

async function montar(dados = ATUAL) {
    const el = createElement('c-recheio-oportunidade-insight', { is: Componente });
    el.recordId = dados.oportunidade.id;
    document.body.appendChild(el);
    obter.emit(dados);
    await assentar();
    return el;
}

function texto(raiz) {
    return raiz.textContent.replace(/\s+/g, ' ');
}

async function clicar(no) {
    no.click();
    await assentar();
}

const $ = (el, sel) => el.shadowRoot.querySelector(sel);
const $$ = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)];
const pontuacao = (el) => $(el, '.anel-s__num').textContent.trim();
const linhasVisiveis = (el) => $$(el, '.lr').map((li) => li.dataset.linha);

describe('c-recheio-oportunidade-insight', () => {
    let escrever;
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
        escrever = jest.fn(() => Promise.resolve());
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: escrever }, configurable: true });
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

    it('abre o detalhe de cada KPI com os seus dados e fecha-o com Esc', async () => {
        const el = await montar();
        const esperado = {
            valor: ['Valor anual previsto', 'Valor ponderado por etapa'],
            margem: ['Margem em risco', 'Leite condensado cozido Nestlé 397 g'],
            linhas: ['Artigos do Cardex em risco', 'Mercearia'],
            prazo: ['Prazo da renovação', 'Aprovar a proposta até']
        };
        for (const [id, frases] of Object.entries(esperado)) {
            // eslint-disable-next-line no-await-in-loop
            await clicar($(el, `.kpi[data-id="${id}"]`));
            expect($(el, `.kpi[data-id="${id}"]`).getAttribute('aria-expanded')).toBe('true');
            const det = texto($(el, '.rch-det'));
            frases.forEach((f) => expect(det).toContain(f));
        }

        await clicar($(el, '.kpi[data-id="valor"]'));
        expect($(el, 'c-recheio-grafico-barras').dados).toHaveLength(12);
        expect($$(el, '.prob')).toHaveLength(6);
        expect($(el, '.prob--atual').textContent).toContain('Identificação');

        await clicar($(el, '.kpi[data-id="margem"]'));
        expect($$(el, '.rank')).toHaveLength(8);

        await clicar($(el, '.kpi[data-id="linhas"]'));
        expect($$(el, '.fam-r')).toHaveLength(5);
        expect($$(el, '.pilha-g__seg').map((s) => s.textContent.trim())).toEqual(['8', '2', '31']);

        $(el, '.rch-det').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await assentar();
        expect($(el, '.rch-det')).toBeNull();
    });

    it('o chip do fecho abre o prazo e os marcos navegam para o registo', async () => {
        const el = await montar();
        const chip = $$(el, '.rch-chip-int').find((c) => c.textContent.includes('Fecho em 22 dias'));
        await clicar(chip);
        expect($(el, '.rch-det__titulo').textContent).toBe('Prazo da renovação');
        expect($$(el, '.marco').length).toBeGreaterThanOrEqual(5);

        const passo = $$(el, '.marco-l').find((m) => m.textContent.includes('Responder à Marta'));
        await clicar(passo);
        expect(ultimaNavegacao().attributes.recordId).toBe('00Tg8000008Ny26EAC');

        const fim = $$(el, '.marco-l').find((m) => m.textContent.includes('Fim do Cardex 2026'));
        await clicar(fim);
        expect(ultimaNavegacao().attributes.recordId).toBe('800g800002fzVMPAA2');
    });

    it('os cenários de preço recalculam a saúde e a simulação pode ser reposta', async () => {
        const el = await montar();
        expect(pontuacao(el)).toBe('49');
        expect($(el, '.faixa-sim')).toBeNull();

        await clicar($(el, '.kpi[data-id="margem"]'));
        await clicar($(el, '.cenario[data-id="minimo"]'));
        expect(pontuacao(el)).toBe('65');
        expect(texto($(el, '[data-ancora="saude"] .rch-cartao__cab'))).toContain('Atenção');
        expect($(el, '.cenario[data-id="minimo"]').getAttribute('aria-pressed')).toBe('true');
        expect($(el, '.fator--simulado')).not.toBeNull();

        await clicar($(el, '.cenario[data-id="objetivo"]'));
        expect(pontuacao(el)).toBe('75');
        expect(texto($(el, '.faixa-sim'))).toContain('10 preços simulados');
        expect(texto($(el, '.saude__sim'))).toContain('49 → 75');

        const chipSim = $(el, '.chip-sim');
        expect(chipSim).not.toBeNull();
        await clicar(chipSim);
        expect(pontuacao(el)).toBe('49');
        expect($(el, '.faixa-sim')).toBeNull();
        expect($(el, '.chip-sim')).toBeNull();
    });

    it('escolher o preço de uma linha muda o semáforo, o impacto e a saúde', async () => {
        const el = await montar();
        const linha = () => $(el, `.lr[data-linha="${LEITE}"]`);
        expect(linha().querySelector('.lr__markup .rch-chip').className).toContain('rch-chip--vermelho');

        await clicar(linha().querySelector('.rch-seg__op[data-opcao="objetivo"]'));
        expect(linha().className).toContain('lr--simulada');
        expect(linha().querySelector('.lr__markup .rch-chip').className).toContain('rch-chip--verde');
        expect(linha().querySelector('.lr__impacto').textContent).toBe('Recuperado');
        expect(linha().querySelector('.lr__proposto').textContent).toContain('2,99');
        expect(pontuacao(el)).toBe('52');

        await clicar(linha().querySelector('.rch-seg__op[data-opcao="cardex"]'));
        expect(pontuacao(el)).toBe('49');

        await clicar($(el, '.ver-todas'));
        expect($(el, `.lr[data-linha="${OVOS}"] .rch-seg__op[data-opcao="minimo"]`).disabled).toBe(true);
    });

    it('filtra por semáforo e família, ordena e mostra todas as linhas', async () => {
        const el = await montar();
        expect(linhasVisiveis(el)).toHaveLength(6);
        await clicar($(el, '.ver-todas'));
        expect(linhasVisiveis(el)).toHaveLength(10);

        const tom = (id) => $$(el, '.ferramentas .rch-seg__op').find((b) => b.dataset.id === id);
        await clicar(tom('amarelo'));
        expect(linhasVisiveis(el)).toHaveLength(2);
        await clicar(tom('todas'));

        const familia = $$(el, '.ferramentas .rch-seg__op').find((b) => b.dataset.id === 'Mercearia');
        await clicar(familia);
        expect(linhasVisiveis(el)).toHaveLength(6);
        expect(familia.getAttribute('aria-pressed')).toBe('true');
        await clicar($$(el, '.ferramentas .rch-seg__op').find((b) => b.dataset.id === ''));

        await clicar($(el, '.col[data-campo="artigo"]'));
        expect($(el, '.lr .lr__titulo').textContent).toBe('Açúcar branco Amanhecer 1 kg');
        await clicar($(el, '.col[data-campo="artigo"]'));
        expect($(el, '.lr .lr__titulo').textContent).toBe('Pimentão doce fumado Carmencita 470 g');
        expect($(el, '.col--ativa').dataset.campo).toBe('artigo');
    });

    it('expande uma linha com opções, histórico de custo e ações reais', async () => {
        const el = await montar();
        await clicar($(el, `.lr[data-linha="${LEITE}"] .lr__artigo`));
        const linha = $(el, `.lr[data-linha="${LEITE}"]`);
        expect(linha.querySelector('.lr__artigo').getAttribute('aria-expanded')).toBe('true');
        expect(linha.querySelectorAll('.opcao-p')).toHaveLength(3);
        expect(linha.querySelectorAll('.custo-c')).toHaveLength(6);
        expect(texto(linha.querySelector('.factos'))).toContain('Volume anual');
        expect(texto(linha.querySelector('.factos'))).toContain('PVP na loja');

        await clicar(linha.querySelector('.opcao-p[data-opcao="minimo"]'));
        expect(pontuacao(el)).not.toBe('49');

        const botoes = [...linha.querySelectorAll('.lr-det__acoes .rch-botao-mini')];
        await clicar(botoes[0]);
        expect(ultimaNavegacao().attributes.recordId).toBe(LEITE);
        await clicar(botoes[1]);
        expect(escrever).toHaveBeenCalledWith('542068');
    });

    it('os fatores da saúde explicam o impacto e as ações funcionam', async () => {
        const el = await montar();
        const fator = (id) => $(el, `.fator__linha[data-id="${id}"]`);

        fator('Margem').dispatchEvent(new CustomEvent('mouseenter'));
        await assentar();
        expect(pontuacao(el)).toBe('−26');
        expect($(el, '.anel-s__seg--ativo')).not.toBeNull();
        fator('Margem').dispatchEvent(new CustomEvent('mouseleave'));
        await assentar();
        expect(pontuacao(el)).toBe('49');

        await clicar(fator('Margem'));
        expect(fator('Margem').getAttribute('aria-expanded')).toBe('true');
        expect(texto($(el, '.fator__det'))).toContain('preço objetivo: +26 pts');
        await clicar($(el, '.fator__det [data-acao="sim-objetivo"]'));
        expect(pontuacao(el)).toBe('75');

        await clicar(fator('Próximo passo'));
        await clicar($(el, '.fator__det [data-acao="nova-tarefa"]'));
        expect(ultimaNavegacao()).toMatchObject({ type: 'standard__objectPage', attributes: { objectApiName: 'Task', actionName: 'new' } });
        expect(encodeDefaultFieldValues).toHaveBeenLastCalledWith({ WhatId: ATUAL.oportunidade.id });

        await clicar(fator('Proposta'));
        await clicar($(el, '.fator__det [data-acao="agente"]'));
        expect(escrever.mock.calls[0][0]).toContain('Cria a proposta de renovação do Cardex 2026');
        expect(escrever.mock.calls[0][0]).toContain('Leite condensado cozido Nestlé 397 g a 2,99');
    });

    it('cria tarefas e reuniões a partir dos próximos passos e da simulação', async () => {
        const el = await montar();
        const botoes = $$(el, '.passos__cab .rch-botao-mini');
        await clicar(botoes[1]);
        expect(ultimaNavegacao().attributes.objectApiName).toBe('Event');

        await clicar($$(el, '.passos .acao')[0]);
        expect(ultimaNavegacao().attributes.recordId).toBe('00Tg8000008Ny26EAC');

        await clicar($$(el, '.ferramentas__sim .rch-botao-mini')[0]);
        await clicar($(el, '.faixa-sim .rch-botao-mini--forte'));
        expect(ultimaNavegacao().attributes.objectApiName).toBe('Task');
        const campos = encodeDefaultFieldValues.mock.calls[encodeDefaultFieldValues.mock.calls.length - 1][0];
        expect(campos.Subject).toBe('Rever os preços da renovação com a simulação');
        expect(campos.Description).toContain('(mínimo)');
    });

    it('sem proposta mostra os três passos; com versões mostra as diferenças', async () => {
        const vazio = await montar();
        expect($$(vazio, '.passo-p')).toHaveLength(3);
        await clicar($(vazio, '.passo-p [data-acao="tarefa"]'));
        expect(encodeDefaultFieldValues).toHaveBeenLastCalledWith({ WhatId: ATUAL.oportunidade.id, Subject: 'Enviar a proposta para aprovação até 24 dez' });
        document.body.removeChild(vazio);

        const el = await montar(DADOS);
        const versoes = $$(el, '.versao');
        expect(versoes).toHaveLength(2);
        expect(versoes[1].className).toContain('versao--atual');
        const deltas = texto(versoes[1].querySelector('.versao__deltas'));
        expect(deltas).toContain('no total');
        expect(deltas).toContain('de markup');
        expect(versoes[1].querySelector('.delta--neg')).not.toBeNull();
        await clicar(versoes[1]);
        expect(ultimaNavegacao().attributes.recordId).toBe('0Q0g8000002d4KLCAY');
    });
});
