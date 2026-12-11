import { createElement } from 'lwc';
import Componente from 'c/recheioCaminhoVenda';
import { getRecord, updateRecord } from 'lightning/uiRecordApi';
import obter from '@salesforce/apex/RecheioOportunidadeController.obter';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';

// Insight real da renovação do Grupo Sabores do Tejo (v1 e v2 da proposta).
const INSIGHT = require('../../recheioOportunidadeInsight/__tests__/data/oportunidade.json');
const ID = '006g800000C2siKAAR';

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
    () => ({
        RefreshEvent: class extends CustomEvent {
            constructor() {
                super('lightning__refreshevent', { bubbles: true, composed: true });
            }
        },
        registerRefreshHandler: jest.fn(() => 'refresco'),
        unregisterRefreshHandler: jest.fn()
    }),
    { virtual: true }
);

function registo(campos) {
    const fields = {};
    Object.entries({ IsClosed: false, IsWon: false, ...campos }).forEach(([k, v]) => {
        fields[k] = { value: v, displayValue: null };
    });
    fields.Account = { value: { fields: { Name: { value: 'Grupo Sabores do Tejo, Lda.' } } } };
    return { apiName: 'Opportunity', id: ID, fields };
}

const IDENTIFICACAO = {
    StageName: 'Identificação',
    Recheio_Tipo__c: 'Renovação de Cardex',
    Recheio_Origem__c: 'Alerta de renovação',
    Recheio_Canal__c: 'Cash & Carry',
    Recheio_Cardex_Anterior__c: '800g800002fzVMPAA2',
    CloseDate: '2026-12-31'
};

async function esvaziar() {
    for (let i = 0; i < 5; i++) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve();
    }
}

function montar() {
    const el = createElement('c-recheio-caminho-venda', { is: Componente });
    el.recordId = ID;
    document.body.appendChild(el);
    return el;
}

function texto(el) {
    return el.shadowRoot.textContent.replace(/\s+/g, ' ');
}

function botao(el, rotulo) {
    return [...el.shadowRoot.querySelectorAll('button')].find((b) => b.textContent.includes(rotulo));
}

async function clicar(el, rotulo) {
    botao(el, rotulo).click();
    await esvaziar();
}

describe('c-recheio-caminho-venda', () => {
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

    it('mostra o trilho com a etapa atual, os campos explicados e a guia', async () => {
        const el = montar();
        getRecord.emit(registo(IDENTIFICACAO));
        obter.emit(INSIGHT);
        await esvaziar();

        const etapas = el.shadowRoot.querySelectorAll('.etapa');
        expect(etapas).toHaveLength(7);
        expect(el.shadowRoot.querySelector('.etapa--atual').textContent).toContain('Identificação');
        expect(el.shadowRoot.querySelector('.etapa--atual button').getAttribute('aria-current')).toBe('step');

        const campos = [...el.shadowRoot.querySelectorAll('lightning-input-field')].map((f) => f.fieldName);
        expect(campos).toEqual([
            'Recheio_Tipo__c',
            'Recheio_Origem__c',
            'Recheio_Cardex_Anterior__c',
            'Recheio_Decisor__c',
            'Recheio_Canal__c',
            'Recheio_Loja__c'
        ]);
        expect(el.shadowRoot.querySelectorAll('.campo__ajuda')).toHaveLength(6);
        expect(el.shadowRoot.querySelectorAll('.campo--preenchido')).toHaveLength(4);

        const t = texto(el);
        expect(t).toContain('Etapa 1 de 7 · Identificação');
        expect(t).toContain('Guia para o sucesso');
        expect(t).toContain('«Prepara a renovação»');
        expect(t).toContain('Margem em risco');
        expect(registerRefreshHandler).toHaveBeenCalledTimes(1);

        document.body.removeChild(el);
        expect(unregisterRefreshHandler).toHaveBeenCalledWith('refresco');
    });

    it('avisa dos campos em falta e só avança quando o comercial confirma', async () => {
        const el = montar();
        const refrescos = jest.fn();
        el.addEventListener('lightning__refreshevent', refrescos);
        getRecord.emit(registo(IDENTIFICACAO));
        await esvaziar();

        await clicar(el, 'Avançar para Preparação da proposta');
        expect(updateRecord).not.toHaveBeenCalled();
        expect(el.shadowRoot.querySelector('.aviso').textContent).toContain('Decisor do cliente');
        expect(el.shadowRoot.querySelector('.campo--falta lightning-input-field').fieldName).toBe('Recheio_Decisor__c');

        await clicar(el, 'Avançar mesmo assim');
        expect(updateRecord).toHaveBeenCalledWith({ fields: { Id: ID, StageName: 'Preparação da proposta' } });
        expect(refrescos).toHaveBeenCalledTimes(1);
    });

    it('guarda os campos alterados antes de mudar de etapa', async () => {
        const el = montar();
        getRecord.emit(registo({ ...IDENTIFICACAO, Recheio_Decisor__c: '003g800000AbCdEAAA' }));
        await esvaziar();

        const loja = [...el.shadowRoot.querySelectorAll('lightning-input-field')].find((f) => f.fieldName === 'Recheio_Loja__c');
        loja.dispatchEvent(new CustomEvent('change', { detail: { value: 'Alfragide' } }));
        await esvaziar();

        await clicar(el, 'Avançar para Preparação da proposta');
        expect(updateRecord).not.toHaveBeenCalled();
        el.shadowRoot.querySelector('lightning-record-edit-form').dispatchEvent(new CustomEvent('success'));
        await esvaziar();
        expect(updateRecord).toHaveBeenCalledWith({ fields: { Id: ID, StageName: 'Preparação da proposta' } });
    });

    it('mostra os indicadores de margem da última versão da proposta', async () => {
        const el = montar();
        getRecord.emit(registo({ ...IDENTIFICACAO, StageName: 'Validação de margem' }));
        obter.emit(INSIGHT);
        await esvaziar();

        const indicadores = [...el.shadowRoot.querySelectorAll('.indicador')].map((i) => i.textContent.replace(/\s+/g, ' '));
        expect(indicadores).toHaveLength(4);
        expect(indicadores[0]).toContain('Markup da proposta');
        expect(indicadores[0]).toContain('26,6 %');
        expect(indicadores[1]).toContain('Linhas em vermelho');
        expect(el.shadowRoot.querySelector('lightning-input-field').fieldName).toBe('Recheio_Justificacao_Margem__c');
    });

    it('no fecho exige o motivo antes de fechar como perdida', async () => {
        const el = montar();
        getRecord.emit(registo({ ...IDENTIFICACAO, StageName: 'Em negociação' }));
        obter.emit(INSIGHT);
        await esvaziar();

        await clicar(el, 'Ir para o fecho');
        expect(texto(el)).toContain('Fecho da oportunidade');
        expect(texto(el)).toContain('Accepted');

        await clicar(el, 'Fechar como perdida');
        expect(updateRecord).not.toHaveBeenCalled();
        expect(el.shadowRoot.querySelector('.aviso--erro')).not.toBeNull();

        const motivo = [...el.shadowRoot.querySelectorAll('lightning-input-field')].find(
            (f) => f.fieldName === 'Recheio_Motivo_Perda__c'
        );
        motivo.dispatchEvent(new CustomEvent('change', { detail: { value: 'Preço' } }));
        await esvaziar();
        await clicar(el, 'Fechar como perdida');
        el.shadowRoot.querySelector('lightning-record-edit-form').dispatchEvent(new CustomEvent('success'));
        await esvaziar();
        expect(updateRecord).toHaveBeenCalledWith({ fields: { Id: ID, StageName: 'Perdida' } });
    });

    it('celebra quando a oportunidade passa a adjudicada', async () => {
        const el = montar();
        getRecord.emit(registo({ ...IDENTIFICACAO, StageName: 'Em negociação' }));
        obter.emit(INSIGHT);
        await esvaziar();
        expect(el.shadowRoot.querySelector('.confete')).toBeNull();

        getRecord.emit(registo({ ...IDENTIFICACAO, StageName: 'Adjudicada', IsClosed: true, IsWon: true }));
        await esvaziar();
        expect(el.shadowRoot.querySelectorAll('.confete').length).toBeGreaterThan(0);
        expect(texto(el)).toContain('Cardex ganho');
        expect(el.shadowRoot.querySelector('.etapa--ganha').textContent).toContain('Adjudicada');

        jest.advanceTimersByTime(3500);
        await esvaziar();
        expect(el.shadowRoot.querySelector('.confete')).toBeNull();
    });

    it('avisa quando a oportunidade não segue o processo Recheio', async () => {
        const el = montar();
        getRecord.emit(registo({ StageName: 'Qualification' }));
        await esvaziar();
        expect(texto(el)).toContain('não segue o processo comercial Recheio');
    });
});
