/**
 * Detalhe simulado do Conta 360. Parte sempre dos números reais do Apex (meses, famílias,
 * crédito, última compra) e acrescenta o que a demo não tem no modelo de dados: repartição por
 * restaurante, ano anterior mês a mês, talões de compra, faturas em aberto e artigos de cada
 * família. É determinista: a mesma conta dá sempre o mesmo detalhe.
 */
import {
    gerador,
    entre,
    inteiro,
    arred,
    soma,
    repartir,
    desvios,
    paraData,
    somarDias,
    diasEntre,
    isoDia
} from 'c/recheioSimulacao';

export const GRUPO = 'grupo';
const SEMANAS_CALENDARIO = 8;
const DIAS_PAGAMENTO_PADRAO = 30;

const LIMIARES = {
    'Cash & Carry': { padrao: [14, 17], Bebidas: [6, 10], Garrafeira: [8, 12] },
    'Masterchef (entrega)': { padrao: [15, 19], Bebidas: [8, 12], Garrafeira: [10, 14] }
};

/** Limiares de markup por canal e família (Recheio_Limiar_Margem__c da demo). */
export function limiar(canal, familia) {
    const tabela = LIMIARES[canal] || LIMIARES['Cash & Carry'];
    const [vermelho, verde] = tabela[familia] || tabela.padrao;
    return { vermelho, verde };
}

export function semaforo(markup, lim) {
    if (markup === null || markup === undefined) {
        return 'cinza';
    }
    if (markup < lim.vermelho) {
        return 'vermelho';
    }
    return markup < lim.verde ? 'amarelo' : 'verde';
}

const CATALOGO = {
    Mercearia: [
        ['Azeite Fio Dourado 5 L', 21.5, '640512'],
        ['Arroz agulha Cigala 5 kg', 7.9],
        ["Maionese Hellmann's 5 L", 17.0, '101528'],
        ['Açúcar branco Amanhecer 1 kg', 0.8, '879894'],
        ['Leite condensado cozido Nestlé 397 g', 2.17, '542068']
    ],
    Peixaria: [
        ['Bacalhau postas Masterchef congelado 3 kg', 46.96, '874060'],
        ['Bacalhau graúdo crescido 1 kg', 11.9],
        ['Polvo do Algarve 2/3 kg', 14.5],
        ['Robalo de aquacultura 400/600 g', 8.4],
        ['Camarão 30/40 cozido 1 kg', 12.8]
    ],
    Congelados: [
        ['Batata pré-frita Masterchef 2,5 kg', 4.2],
        ['Pão de hambúrguer brioche com sésamo 80 g', 0.72, '990786'],
        ['Ervilhas Masterchef 2,5 kg', 4.9],
        ['Lulas limpas Masterchef 1 kg', 8.6],
        ['Gelado de baunilha 5 L', 15.4]
    ],
    'Laticínios e ovos': [
        ['Ovos classe L 15 dúzias', 34.6, '851557'],
        ['Natas Longa Vida 1 L', 3.9],
        ['Manteiga Mimosa 1 kg', 8.7],
        ['Queijo flamengo fatiado 1 kg', 7.6],
        ['Leite meio-gordo Mimosa 1 L', 0.92]
    ],
    'Frutas e legumes': [
        ['Batata branca 25 kg', 13.5],
        ['Cebola nacional 10 kg', 6.9],
        ['Tomate chucha 6 kg', 9.8],
        ['Limão 5 kg', 7.5],
        ['Alface frisada', 0.95]
    ],
    'Talho e charcutaria': [
        ['Lombo de porco 1 kg', 5.9],
        ['Bife do vazio de novilho 1 kg', 16.8],
        ['Frango inteiro 1,2 kg', 3.6],
        ['Presunto fatiado 500 g', 6.4],
        ['Chouriço de carne 1 kg', 7.2]
    ],
    Bebidas: [
        ['Café em grão Delta Expresso Bar 1 kg', 12.1, '104361'],
        ['Água Luso 1,5 L · pack 6', 2.4],
        ['Coca-Cola 33 cl · pack 24', 14.9],
        ['Cerveja Sagres 33 cl · pack 24', 15.6],
        ['Sumo Compal laranja 1 L', 1.6]
    ],
    Garrafeira: [
        ['Vinho tinto Esporão Reserva 75 cl', 14.9],
        ['Vinho verde Gazela 75 cl', 3.9],
        ['Vinho branco Planalto 75 cl', 4.6],
        ['Porto Sandeman Tawny 75 cl', 9.8],
        ['Espumante Murganheira 75 cl', 8.9]
    ],
    'Detergentes e higiene': [
        ['Detergente loiça manual Masterchef 5 L', 6.9],
        ['Desengordurante Masterchef 5 L', 9.4],
        ['Detergente máquina loiça Masterchef 10 L', 24.5],
        ['Lixívia Masterchef 5 L', 2.9],
        ['Gel de mãos Masterchef 5 L', 11.2]
    ],
    Descartáveis: [
        ['Guardanapos Masterchef 2 folhas 40×40 · 1200 un.', 13.9],
        ['Luvas de nitrilo M · caixa 100', 6.5],
        ['Película aderente 300 m', 8.2],
        ['Caixas take-away kraft 1000 ml · 50 un.', 9.6],
        ['Papel de alumínio 150 m', 11.4]
    ]
};

const PESOS_ARTIGOS = [0.22, 0.16, 0.12, 0.09, 0.07];
const POTENCIAL_AUSENTE = { 'Detergentes e higiene': 0.036, Descartáveis: 0.024 };
const DIAS_COMPRA = [2, 5];

function codigoSap(rnd) {
    return String(inteiro(rnd, 100000, 999999));
}

function nomeCurto(nome) {
    const partes = String(nome || '').split(' · ');
    return partes.length > 1 ? partes[partes.length - 1] : nome;
}

function artigosDe(familia, faturacao, markup, rnd) {
    const base = CATALOGO[familia] || [];
    const pesos = base.map((_, i) => PESOS_ARTIGOS[i] * entre(rnd, 0.85, 1.15));
    const dev = desvios(rnd, pesos, 2.2);
    const lista = base.map(([nome, preco, sap], i) => {
        const valor = arred(faturacao * pesos[i], 2);
        return {
            id: `${familia}-${i}`,
            nome,
            sap: sap || codigoSap(rnd),
            preco,
            valor,
            quantidade: Math.max(1, Math.round(valor / preco)),
            markup: markup !== null && markup !== undefined ? arred(markup + dev[i], 1) : null
        };
    });
    lista.sort((a, b) => b.valor - a.valor);
    const resto = arred(faturacao - soma(lista, (a) => a.valor), 2);
    return { lista, resto, outros: inteiro(rnd, 9, 31) };
}

/** Repartição por restaurante de um grupo económico (vazia se a conta não é um grupo). */
function unidades(ficha, rnd) {
    const nomes = ficha.restaurantes || [];
    if (!nomes.length) {
        return [];
    }
    const brutos = nomes.map(() => entre(rnd, 0.78, 1.3));
    const pesos = repartir(1, brutos, 4);
    const dVar = desvios(rnd, pesos, 5.5);
    const dMarkup = desvios(rnd, pesos, 1.3);
    const pesosObjetivo = repartir(1, pesos.map((p) => p * entre(rnd, 0.93, 1.07)), 4);
    return nomes.map((nome, i) => ({
        id: `u${i}`,
        nome,
        curto: nomeCurto(nome),
        peso: pesos[i],
        pesoObjetivo: pesosObjetivo[i],
        dVar: dVar[i],
        dMarkup: dMarkup[i]
    }));
}

function markupDe(faturacao, custo) {
    return custo > 0 ? arred((faturacao / custo - 1) * 100, 1) : null;
}

function anteriorDe(meses, variacao, rnd) {
    const v = (variacao || 0) / 100;
    const pesos = meses.map(() => 1);
    const ruido = desvios(rnd, pesos, 0.07);
    return meses.map((m, i) => arred(((m.faturacao || 0) / (1 + v)) * (1 + ruido[i]), 2));
}

function markupAnteriorDe(meses, rnd) {
    return meses.map((m) => (m.markup !== null && m.markup !== undefined ? arred(m.markup + entre(rnd, -1.2, 0.6), 1) : null));
}

function familiasPorMes(meses, familias, rnd) {
    const total = soma(familias, (f) => f.faturacao) || 1;
    return meses.map((m) => {
        const pesos = familias.map((f) => (f.faturacao / total) * entre(rnd, 0.86, 1.14));
        const valores = repartir(m.faturacao || 0, pesos);
        return familias.map((f, j) => ({
            nome: f.nome,
            faturacao: valores[j],
            markup: f.markup !== null && f.markup !== undefined ? arred(f.markup + entre(rnd, -0.9, 0.9), 1) : null
        }));
    });
}

function familiasYoY(familias, variacao, rnd) {
    const total = soma(familias, (f) => f.faturacao);
    const anteriorTotal = total / (1 + (variacao || 0) / 100);
    const pesos = familias.map((f) => f.faturacao || 0);
    const dev = desvios(rnd, pesos, 0.1);
    const brutos = familias.map((f, i) => (f.faturacao || 0) / (1 + (variacao || 0) / 100 + dev[i]));
    const k = anteriorTotal / (soma(brutos) || 1);
    return familias.map((f, i) => {
        const anterior = brutos[i] * k;
        const delta = (f.faturacao || 0) - anterior;
        return { nome: f.nome, anterior, delta, deltaPct: anterior > 0 ? (delta / anterior) * 100 : null };
    });
}

/** Vista de uma unidade: o grupo (dados reais) ou um restaurante (repartição simulada). */
function vistaGrupo(dados, rnd) {
    const f = dados.ficha;
    return {
        id: GRUPO,
        fat12m: f.faturacao12m,
        objetivo: f.objetivo,
        cumprimento: f.cumprimento,
        variacao: f.variacao,
        markup: f.markup,
        meses: dados.meses,
        familias: dados.familias,
        anterior: anteriorDe(dados.meses, f.variacao, rnd),
        markupAnterior: markupAnteriorDe(dados.meses, rnd),
        mesesFamilias: familiasPorMes(dados.meses, dados.familias, rnd),
        yoy: familiasYoY(dados.familias, f.variacao, rnd)
    };
}

/** Reparte cada mês e cada família pelos restaurantes de uma só vez: a soma fecha no grupo. */
function partesPorUnidade(dados, us, rnd) {
    return {
        meses: dados.meses.map((m) => repartir(m.faturacao || 0, us.map((u) => u.peso * entre(rnd, 0.92, 1.08)))),
        familias: dados.familias.map((fam) => repartir(fam.faturacao || 0, us.map((u) => u.peso * entre(rnd, 0.85, 1.15))))
    };
}

function vistaUnidade(dados, u, j, partes, rnd) {
    const f = dados.ficha;
    const meses = dados.meses.map((m, i) => {
        const fat = partes.meses[i][j];
        const mk = m.markup !== null && m.markup !== undefined ? m.markup + u.dMarkup : null;
        const custo = mk !== null ? fat / (1 + mk / 100) : 0;
        return { mes: m.mes, faturacao: fat, custo: arred(custo, 2), markup: mk !== null ? arred(mk, 1) : null };
    });
    const fat12m = arred(soma(meses, (m) => m.faturacao), 2);
    const familiasBrutas = dados.familias.map((fam, i) => {
        const fat = partes.familias[i][j];
        const mk = fam.markup !== null && fam.markup !== undefined ? arred(fam.markup + u.dMarkup + entre(rnd, -0.6, 0.6), 1) : null;
        return { nome: fam.nome, faturacao: fat, markup: mk };
    });
    const totalFam = soma(familiasBrutas, (x) => x.faturacao) || 1;
    const familias = familiasBrutas
        .map((x) => ({ ...x, peso: arred((x.faturacao / totalFam) * 100, 1) }))
        .sort((a, b) => b.faturacao - a.faturacao);
    const objetivo = f.objetivo ? arred(f.objetivo * u.pesoObjetivo, 0) : null;
    const variacao = f.variacao !== null && f.variacao !== undefined ? arred(f.variacao + u.dVar, 1) : null;
    const custo = soma(meses, (m) => m.custo);
    return {
        id: u.id,
        fat12m,
        objetivo,
        cumprimento: objetivo ? arred((fat12m / objetivo) * 100, 1) : null,
        variacao,
        markup: markupDe(fat12m, custo),
        meses,
        familias,
        anterior: anteriorDe(meses, variacao, rnd),
        markupAnterior: markupAnteriorDe(meses, rnd),
        mesesFamilias: familiasPorMes(meses, familias, rnd),
        yoy: familiasYoY(familias, variacao, rnd)
    };
}

/** Talões das últimas semanas: às terças e sextas (o dia de compras do cliente) e a última compra real. */
function taloes(dados, hoje, us, rnd) {
    const f = dados.ficha;
    const ultima = f.ultimaCompra ? paraData(f.ultimaCompra) : null;
    if (!ultima) {
        return [];
    }
    const inicio = somarDias(hoje, -SEMANAS_CALENDARIO * 7 - 6);
    const mediaMensal = dados.meses.length ? soma(dados.meses, (m) => m.faturacao) / dados.meses.length : 0;
    const porMes = {};
    dados.meses.forEach((m) => {
        porMes[isoDia(m.mes).slice(0, 7)] = m.faturacao;
    });
    const dias = [];
    for (let d = paraData(inicio); d <= ultima; d = somarDias(d, 1)) {
        const real = isoDia(d) === isoDia(ultima);
        if (real || DIAS_COMPRA.includes(d.getDay()) || (d.getDay() === 6 && rnd() < 0.2)) {
            dias.push(paraData(d));
        }
    }
    const credito = f.limiteCredito !== null && f.limiteCredito !== undefined;
    const principal = us.length ? us.reduce((a, b) => (b.peso > a.peso ? b : a)) : null;
    let numero = inteiro(rnd, 31000, 48000);
    return dias.map((d, i) => {
        const chaveMes = isoDia(d).slice(0, 7);
        const mensal = porMes[chaveMes] || mediaMensal;
        const valor = arred((mensal / 9.2) * entre(rnd, 0.72, 1.32), 2);
        let unidade = null;
        if (us.length) {
            if (i === dias.length - 1) {
                unidade = principal;
            } else {
                let r = rnd();
                unidade = us.find((u) => {
                    r -= u.peso;
                    return r <= 0;
                }) || us[us.length - 1];
            }
        }
        numero += inteiro(rnd, 180, 640);
        const h = inteiro(rnd, 7, 11);
        const min = inteiro(rnd, 0, 11) * 5;
        return {
            id: `t${i}`,
            data: d,
            iso: isoDia(d),
            hora: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
            valor,
            artigos: Math.max(6, Math.round(valor / entre(rnd, 31, 46))),
            unidadeId: unidade ? unidade.id : null,
            unidade: unidade ? unidade.curto : null,
            pagamento: credito && rnd() < 0.86 ? `Crédito ${f.condicaoPagamento || '30 dias'}` : 'Cartão Recheio',
            numero: `FT ${d.getFullYear()}/${f.loja ? f.loja.slice(0, 3).toUpperCase() : 'RCH'}-${numero}`
        };
    });
}

function faturasEmAberto(dados, lista, hoje) {
    const f = dados.ficha;
    if (!f.creditoUtilizado || !lista.length) {
        return [];
    }
    const prazo = parseInt(f.condicaoPagamento, 10) || DIAS_PAGAMENTO_PADRAO;
    const abertas = lista.filter((t) => t.pagamento.startsWith('Crédito') && diasEntre(t.data, hoje) <= prazo);
    if (!abertas.length) {
        return [];
    }
    const valores = repartir(f.creditoUtilizado, abertas.map((t) => t.valor));
    return abertas
        .map((t, i) => {
            const vencimento = somarDias(t.data, prazo);
            return { id: `f${t.id}`, numero: t.numero, emissao: t.data, vencimento, dias: diasEntre(hoje, vencimento), valor: valores[i] };
        })
        .sort((a, b) => a.vencimento - b.vencimento);
}

function historicoCredito(dados, rnd) {
    const f = dados.ficha;
    if (f.creditoPct === null || f.creditoPct === undefined || !dados.meses.length) {
        return [];
    }
    const ultimos = dados.meses.slice(-6);
    let v = f.creditoPct;
    const out = [];
    for (let i = ultimos.length - 1; i >= 0; i--) {
        out.unshift({ mes: ultimos[i].mes, pct: arred(Math.max(22, Math.min(96, v)), 0) });
        v += entre(rnd, -11, 9);
    }
    return out;
}

function ausentes(dados, rnd) {
    const f = dados.ficha;
    const out = {};
    (dados.familiasAusentes || []).forEach((nome) => {
        const potencial = arred((f.faturacao12m || 0) * (POTENCIAL_AUSENTE[nome] || 0.03) * entre(rnd, 0.9, 1.1), 0);
        out[nome] = {
            potencial,
            artigos: (CATALOGO[nome] || []).slice(0, 3).map(([n, preco], i) => ({ id: `${nome}-s${i}`, nome: n, preco }))
        };
    });
    return out;
}

/** Monta toda a simulação a partir da resposta do Apex. */
export function simular(dados) {
    const f = dados.ficha || {};
    const rnd = gerador(`${f.id || 'conta'}-360`);
    const hoje = f.ultimaCompra && f.diasSemComprar !== null && f.diasSemComprar !== undefined
        ? somarDias(f.ultimaCompra, f.diasSemComprar)
        : paraData(new Date());
    const us = unidades(f, rnd);
    const vistas = { [GRUPO]: vistaGrupo(dados, rnd) };
    const partes = partesPorUnidade(dados, us, rnd);
    us.forEach((u, j) => {
        vistas[u.id] = vistaUnidade(dados, u, j, partes, rnd);
    });
    const lista = taloes(dados, hoje, us, rnd);
    us.forEach((u) => {
        const deles = lista.filter((t) => t.unidadeId === u.id);
        const ultimo = deles.length ? deles[deles.length - 1].data : null;
        vistas[u.id].ultimaCompra = ultimo;
        vistas[u.id].diasSemComprar = ultimo ? diasEntre(ultimo, hoje) : null;
    });
    vistas[GRUPO].ultimaCompra = f.ultimaCompra ? paraData(f.ultimaCompra) : null;
    vistas[GRUPO].diasSemComprar = f.diasSemComprar;

    const artigos = {};
    Object.keys(vistas).forEach((id) => {
        artigos[id] = {};
        vistas[id].familias.forEach((fam) => {
            artigos[id][fam.nome] = artigosDe(fam.nome, fam.faturacao || 0, fam.markup, gerador(`${f.id}-${id}-${fam.nome}`));
        });
    });

    return {
        hoje,
        unidades: us,
        vistas,
        artigos,
        taloes: lista,
        faturas: faturasEmAberto(dados, lista, hoje),
        historicoCredito: historicoCredito(dados, rnd),
        prazoMedioPagamento: f.condicaoPagamento ? Math.max(5, (parseInt(f.condicaoPagamento, 10) || 30) - inteiro(rnd, 1, 5)) : null,
        ausentes: ausentes(dados, rnd)
    };
}
