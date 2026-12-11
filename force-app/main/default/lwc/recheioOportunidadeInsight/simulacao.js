/**
 * Regras e simulação da Oportunidade 360. As regras (semáforo, pontos da saúde) replicam
 * RecheioOportunidadeController para que o simulador de preços recalcule como o Apex.
 * O detalhe que o Apex não devolve (distribuição mensal, evolução do custo) é determinista.
 */
import { gerador, entre, arred, repartir, desvios, paraData, somarDias } from 'c/recheioSimulacao';

/** Probabilidades das etapas no StandardValueSet OpportunityStage da demo. */
export const ETAPAS = [
    { nome: 'Identificação', curto: 'Identificação', prob: 10 },
    { nome: 'Preparação da proposta', curto: 'Preparação', prob: 25 },
    { nome: 'Validação de margem', curto: 'Validação', prob: 40 },
    { nome: 'Em aprovação', curto: 'Aprovação', prob: 50 },
    { nome: 'Proposta enviada', curto: 'Enviada', prob: 65 },
    { nome: 'Em negociação', curto: 'Negociação', prob: 80 }
];
const FECHADAS = { Adjudicada: 100, 'Closed Won': 100, Perdida: 0, 'Closed Lost': 0 };

/** Dias úteis que a aprovação comercial costuma levar na demo. */
export const DIAS_APROVACAO = 5;

export const OPCOES = ['cardex', 'minimo', 'objetivo'];

const SAZONALIDADE = [0.071, 0.069, 0.079, 0.082, 0.087, 0.091, 0.099, 0.104, 0.086, 0.081, 0.074, 0.077];

const MOTIVOS = {
    Mercearia: 'nova tabela do fornecedor desde outubro',
    Peixaria: 'preço de origem do bacalhau em alta',
    Congelados: 'custo de energia e transporte em frio',
    Bebidas: 'café verde em máximos nos mercados',
    'Laticínios e ovos': 'custo das rações e procura sazonal'
};

export function probabilidade(etapa) {
    if (FECHADAS[etapa] !== undefined) {
        return FECHADAS[etapa];
    }
    const e = ETAPAS.find((x) => x.nome === etapa);
    return e ? e.prob : 10;
}

export function markupDe(preco, custo) {
    return custo ? ((preco - custo) / custo) * 100 : 0;
}

/** Mesmo corte do Apex: abaixo do vermelho é vermelho; abaixo do verde, amarelo. */
export function semaforoDe(markup, vermelho, verde) {
    if (markup < vermelho) {
        return 'vermelho';
    }
    return markup < verde ? 'amarelo' : 'verde';
}

export function precoDe(linha, opcao) {
    if (opcao === 'minimo') {
        return linha.precoMinimo;
    }
    if (opcao === 'objetivo') {
        return linha.precoObjetivo;
    }
    return linha.precoCardex;
}

/** Pontos do fator Margem: 3 por artigo em vermelho (máx. 25) e 1 por amarelo (máx. 10). */
export function impactoMargem(vermelho, amarelo) {
    return -Math.min(25, vermelho * 3) - Math.min(10, amarelo);
}

export function tomFator(impacto) {
    if (impacto <= -10) {
        return 'vermelho';
    }
    return impacto < 0 ? 'amarelo' : 'verde';
}

export function estadoSaude(pontuacao) {
    if (pontuacao >= 75) {
        return { estado: 'Saudável', tom: 'verde' };
    }
    if (pontuacao >= 50) {
        return { estado: 'Atenção', tom: 'amarelo' };
    }
    return { estado: 'Em risco', tom: 'vermelho' };
}

/** Linha de risco com o preço escolhido no simulador. */
export function simularLinha(l, opcao = 'cardex') {
    const preco = precoDe(l, opcao);
    const cardex = opcao === 'cardex';
    const markup = cardex ? l.markup : markupDe(preco, l.custoAtual);
    const tom = cardex ? String(l.semaforo || '').toLowerCase() : semaforoDe(markup, l.limiarVermelho, l.limiarVerde);
    const qtd = l.quantidade || 0;
    return {
        opcao,
        preco,
        markup,
        tom,
        impacto: cardex ? l.impactoAnual || 0 : Math.max(0, (l.precoMinimo - preco) * qtd),
        ganho: (preco - l.precoCardex) * qtd,
        margem: (preco - l.custoAtual) * qtd
    };
}

function historicoCusto(l, hoje, semente) {
    const rnd = gerador(semente);
    const negociado = l.precoCardex / (1 + (l.limiarVerde + entre(rnd, 2, 4)) / 100);
    const base = Math.min(l.custoAtual * 0.97, negociado);
    const curva = entre(rnd, 0.8, 1.7);
    const n = 6;
    const pontos = [];
    for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const ruido = i === 0 || i === n - 1 ? 0 : entre(rnd, -0.025, 0.025);
        const v = base + (l.custoAtual - base) * t ** curva;
        const mes = new Date(hoje.getFullYear(), hoje.getMonth() - (n - 1 - i), 1, 12);
        pontos.push({ mes, valor: arred(i === n - 1 ? l.custoAtual : v * (1 + ruido), 3) });
    }
    return {
        pontos,
        subida: ((l.custoAtual - pontos[0].valor) / pontos[0].valor) * 100,
        motivo: MOTIVOS[l.familia] || 'atualização de custo do fornecedor'
    };
}

export function simular(dados) {
    const o = dados.oportunidade;
    const rnd = gerador(o.id);
    const hoje = o.fecho && o.diasParaFecho !== null && o.diasParaFecho !== undefined
        ? somarDias(o.fecho, -o.diasParaFecho)
        : paraData(new Date());
    const ano = o.vigenciaInicio ? paraData(o.vigenciaInicio).getFullYear() : hoje.getFullYear() + 1;
    const valor = o.valor || 0;
    const crescimento = entre(rnd, 0.025, 0.05);
    const pesosPrev = desvios(rnd, SAZONALIDADE, 0.05).map((d, i) => SAZONALIDADE[i] * (1 + d));
    const pesosAnt = desvios(rnd, SAZONALIDADE, 0.07).map((d, i) => SAZONALIDADE[i] * (1 + d));
    const previsto = repartir(valor, pesosPrev);
    const anterior = repartir(valor / (1 + crescimento), pesosAnt);
    const meses = previsto.map((v, i) => ({
        mes: new Date(ano, i, 1, 12),
        previsto: v,
        anterior: anterior[i]
    }));
    const custos = {};
    dados.linhasRisco.forEach((l) => {
        custos[l.produtoId] = historicoCusto(l, hoje, `${o.id}-${l.produtoId}`);
    });
    const fim = o.cardexFim ? paraData(o.cardexFim) : null;
    return {
        hoje,
        ano,
        meses,
        anteriorTotal: valor / (1 + crescimento),
        custos,
        cardexInicio: fim ? somarDias(fim, -364) : null
    };
}
