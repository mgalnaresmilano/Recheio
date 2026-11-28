/**
 * Motor dos agentes simulados da Recheio: interpreta o pedido, monta a resposta (passos com a
 * fonte de dados, texto, blocos e ação a confirmar) a partir do contexto real lido pelo
 * RecheioAgenteController, e redige o resultado das ações.
 */
import { euro, euroInteiro, euroCurto, pct, pctSinal, numero, data, dataCurta, hora } from 'c/recheioFormato';

export const FONTES = {
    crm: { rotulo: 'Accounts & Opportunities', icone: 'utility:groups' },
    atividades: { rotulo: 'Activities', icone: 'utility:event' },
    catalogo: { rotulo: 'Product Catalog', icone: 'utility:products' },
    precos: { rotulo: 'Price Book', icone: 'utility:currency' },
    custos: { rotulo: 'Cost Book', icone: 'utility:moneybag' },
    contrato: { rotulo: 'Contract', icone: 'utility:contract' },
    limiares: { rotulo: 'Decision Table', icone: 'utility:rules' },
    aprovacao: { rotulo: 'Approval', icone: 'utility:approval' },
    email: { rotulo: 'Email', icone: 'utility:email' },
    transacao: { rotulo: 'Place Sales Transaction', icone: 'utility:record_create' }
};

export const MODOS = {
    territorio: {
        titulo: 'Agente do território',
        boasVindas:
            'Sou o agente do teu território. Cruzo a carteira, os Cardex, os custos de hoje e a agenda para te dizer onde estar esta semana e onde se está a perder margem.',
        marcador: 'Pergunta-me pela carteira ou pede-me uma ação…',
        sugestoes: [
            { id: 'visitas', texto: 'Que clientes devo visitar esta semana?', icone: 'utility:checkin' },
            { id: 'cardex', texto: 'Que Cardex expiram nos próximos 60 dias?', icone: 'utility:date_time' },
            { id: 'fugas', texto: 'Onde estou a perder margem?', icone: 'utility:trending' },
            { id: 'dia', texto: 'Resume-me o dia', icone: 'utility:summary' }
        ]
    },
    cliente: {
        titulo: 'Agente do cliente',
        boasVindas:
            'Sou o agente do cliente. Resumo o grupo, o Cardex vigente com o custo de hoje e o que lhe podes vender a mais.',
        marcador: 'Pergunta-me por este cliente…',
        sugestoes: [
            { id: 'resumo', texto: 'Resume-me este cliente', icone: 'utility:summary' },
            { id: 'cardex', texto: 'Como está o Cardex vigente?', icone: 'utility:contract' },
            { id: 'venda', texto: 'O que lhe posso vender a mais?', icone: 'utility:cart' }
        ]
    },
    oportunidade: {
        titulo: 'Agente da oportunidade',
        boasVindas:
            'Sou o agente da oportunidade. Preparo a renovação a partir do Cardex com o custo de hoje e crio a proposta por ti.',
        marcador: 'Pede-me para preparar a renovação ou criar a proposta…',
        sugestoes: [
            { id: 'preparar', texto: 'Prepara a renovação', icone: 'utility:summary' },
            { id: 'criar', texto: 'Cria a proposta', icone: 'utility:new' },
            { id: 'pedido', texto: 'O que pediu o cliente?', icone: 'utility:email' }
        ]
    },
    proposta: {
        titulo: 'Agente da proposta',
        boasVindas:
            'Sou o agente da proposta. Vigio o markup linha a linha contra os limiares da Comercial e faço as alterações na proposta por ti.',
        marcador: 'Pergunta-me pela margem ou pede-me uma alteração…',
        sugestoes: [
            { id: 'margem', texto: 'Como vai a margem?', icone: 'utility:chart' },
            { id: 'substituir', texto: 'Substitui os descontinuados', icone: 'utility:sync' },
            { id: 'detergentes', texto: 'Adiciona os detergentes Masterchef', icone: 'utility:add' },
            { id: 'limiar', texto: 'Que linhas estão abaixo do limiar?', icone: 'utility:warning' },
            { id: 'versao', texto: 'Responde ao pedido do cliente', icone: 'utility:copy' },
            { id: 'submeter', texto: 'Resumo para a Comercial', icone: 'utility:approval' }
        ]
    }
};

const REGRAS = {
    territorio: [
        ['cardex', /cardex|expir|venc|renova/],
        ['fugas', /margem|perd|fuga/],
        ['visitas', /visit|semana|priorid/],
        ['dia', /\bdia\b|hoje|agenda|resum/]
    ],
    cliente: [
        ['venda', /vend|cruzad|\bmais\b|detergent|suger/],
        ['cardex', /cardex|contrato|vigente|preco/],
        ['resumo', /resum|cliente|grupo|quem/]
    ],
    oportunidade: [
        ['pedido', /pediu|pedido|email|marta|cliente quer/],
        ['criar', /cria|gera|proposta|cotac/],
        ['preparar', /prepar|renova|analis|resum|cardex/]
    ],
    proposta: [
        ['submeter', /comercial|aprova|submet|envia/],
        ['versao', /contraproposta|versao|\bv2\b|pedido|marta|respond|makro/],
        ['substituir', /descontinu|substitu/],
        ['detergentes', /detergent|masterchef|higiene|adiciona|junta|acrescenta/],
        ['limiar', /limiar|abaixo|vermelh|linhas|corrig|ajust/],
        ['margem', /margem|markup|como vai|resum/]
    ]
};

const AFIRMA = /^(sim|s|ok|okay|claro|avanca|confirmo|vamos|forca)\b/;
const SIM = /^(pode|podes|faz|faz isso|aplica|cria|agenda|submete)\b/;
const NAO = /^(nao|n|cancela|deixa|agora nao|espera)\b/;

// --- Utilitários --------------------------------------------------------------------------

function normalizar(texto) {
    return String(texto || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
}

function passo(id, titulo, fonte, duracao = 700, esperaApex = false) {
    return { id, titulo, fonte, duracao, esperaApex };
}

function r2(v) {
    return Math.round(Number(v) * 100) / 100;
}

/** «A, B e C» */
export function enumerar(itens) {
    const xs = (itens || []).filter(Boolean);
    if (xs.length <= 1) {
        return xs.join('');
    }
    return `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;
}

/** «A nem B», «A, B nem C»: para frases na negativa. */
function enumerarNem(itens) {
    const xs = (itens || []).filter(Boolean);
    if (xs.length <= 1) {
        return xs.join('');
    }
    return `${xs.slice(0, -1).join(', ')} nem ${xs[xs.length - 1]}`;
}

/** Primeira letra em minúscula, sem tocar em nomes próprios como Cardex. */
function inicialMinuscula(texto) {
    const t = String(texto || '');
    return /^(Cardex|Recheio|Masterchef|Makro)\b/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
}

function primeiroNome(nome) {
    return nome ? String(nome).split(' ')[0] : '';
}

const LIGACOES = /^(em|de|do|da|dos|das|com|para|e)$/i;

function curto(artigo) {
    if (!artigo) {
        return '';
    }
    const palavras = String(artigo).split(' ');
    // «Café em grão», não «Café em».
    const n = palavras.length > 2 && LIGACOES.test(palavras[1]) ? 3 : 2;
    return palavras.slice(0, Math.min(n, palavras.length)).join(' ');
}

function plural(n, um, varios) {
    return `${numero(n)} ${n === 1 ? um : varios}`;
}

function tomSemaforo(semaforo) {
    return { Verde: 'verde', Amarelo: 'amarelo', Vermelho: 'vermelho' }[semaforo] || 'cinza';
}

function celula(texto, tom, num = false) {
    return { texto: texto === undefined || texto === null ? '—' : String(texto), tom, num };
}

function tabela(colunas, linhas) {
    return { tipo: 'tabela', colunas, linhas };
}

function lista(itens) {
    return { tipo: 'lista', itens };
}

function kpis(itens) {
    return { tipo: 'kpis', itens };
}

function eHoje(valor, hoje) {
    if (!valor) {
        return false;
    }
    const d = new Date(valor);
    const h = hoje ? new Date(`${hoje}T12:00:00`) : new Date();
    return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

function resposta(titulo, pasos, texto, extra = {}) {
    return { titulo, pasos, texto, blocos: [], opcoes: [], ligacoes: [], ...extra };
}

// --- Interpretação ------------------------------------------------------------------------

export function interpretar(texto, modo) {
    const t = normalizar(texto);
    const sugestao = (MODOS[modo] ? MODOS[modo].sugestoes : []).find((s) => normalizar(s.texto) === t);
    if (sugestao) {
        return { tipo: sugestao.id };
    }
    const palavras = t.split(' ').length;
    if (AFIRMA.test(t) && palavras <= 4) {
        return { tipo: 'sim' };
    }
    if (NAO.test(t)) {
        return { tipo: 'nao' };
    }
    const regra = (REGRAS[modo] || []).find(([, re]) => re.test(t));
    // «Cria» ou «faz isso» confirmam; «Cria a proposta» é um pedido novo.
    if (SIM.test(t) && palavras <= 4 && (!regra || palavras === 1)) {
        return { tipo: 'sim' };
    }
    return { tipo: regra ? regra[0] : 'ajuda' };
}

export function sugestaoParaIntencao(modo, id) {
    return (MODOS[modo].sugestoes.find((s) => s.id === id) || {}).texto;
}

// --- Faixa de indicadores no topo ----------------------------------------------------------

export function faixa(ctx, modo) {
    if (!ctx) {
        return [];
    }
    if (modo === 'territorio' && ctx.territorio) {
        const t = ctx.territorio;
        return [
            { id: 'cx', rotulo: 'Cardex a expirar', valor: numero(t.cardex.length), tom: t.cardex.length ? 'amarelo' : 'verde' },
            { id: 'vs', rotulo: 'Visitas prioritárias', valor: numero(t.visitas.length) },
            { id: 'mg', rotulo: 'Margem em risco', valor: `${euroCurto(t.margemEmRisco)}/ano`, tom: t.margemEmRisco > 0 ? 'vermelho' : 'verde' }
        ];
    }
    if (modo === 'cliente' && ctx.cliente) {
        const c = ctx.cliente;
        const f = c.conta.ficha;
        return [
            { id: 'ft', rotulo: 'Faturação 12M', valor: euroCurto(f.faturacao12m) },
            { id: 'mk', rotulo: 'Markup', valor: pct(f.markup) },
            { id: 'vr', rotulo: 'Cardex em vermelho', valor: numero(c.linhasVermelho), tom: c.linhasVermelho ? 'vermelho' : 'verde' }
        ];
    }
    if (modo === 'oportunidade' && ctx.renovacao) {
        const r = ctx.renovacao;
        return [
            { id: 'vl', rotulo: 'Cardex', valor: `${euroCurto(r.valorCardex)}/ano` },
            { id: 'vr', rotulo: 'Em vermelho', valor: numero(r.insight.linhasVermelho), tom: r.insight.linhasVermelho ? 'vermelho' : 'verde' },
            { id: 'im', rotulo: 'Margem em risco', valor: `${euroInteiro(r.insight.impactoAnual)}/ano`, tom: r.insight.impactoAnual > 0 ? 'vermelho' : 'verde' }
        ];
    }
    if (modo === 'proposta' && ctx.proposta) {
        const q = ctx.proposta;
        return [
            { id: 'mk', rotulo: 'Markup', valor: pct(q.markup), tom: q.nVermelho ? 'amarelo' : 'verde' },
            { id: 'vr', rotulo: 'Vermelho', valor: numero(q.nVermelho), tom: q.nVermelho ? 'vermelho' : 'verde' },
            { id: 'ap', rotulo: 'Aprovação', valor: estadoAprovacao(q), tom: q.aprovacao === 'Approved' ? 'verde' : q.requerAprovacao ? 'amarelo' : 'verde' }
        ];
    }
    return [];
}

export function subtitulo(ctx, modo, nome) {
    if (!ctx) {
        return '';
    }
    if (modo === 'territorio') {
        return `Carteira de ${nome || ctx.utilizador || 'vendas'} · ${ctx.territorio ? plural(ctx.territorio.clientes, 'cliente', 'clientes') : ''}`;
    }
    if (modo === 'cliente' && ctx.cliente) {
        return ctx.cliente.conta.ficha.nome;
    }
    if (modo === 'oportunidade' && ctx.renovacao) {
        return ctx.renovacao.insight.oportunidade.nome;
    }
    if (modo === 'proposta' && ctx.proposta) {
        return ctx.proposta.nome;
    }
    return '';
}

function estadoAprovacao(q) {
    if (q.aprovacao === 'Pending') {
        return 'Pendente';
    }
    if (q.aprovacao === 'Approved') {
        return 'Aprovada';
    }
    if (q.aprovacao === 'Rejected') {
        return 'Rejeitada';
    }
    return q.requerAprovacao ? 'Requer' : 'Não requer';
}

// --- Respostas ----------------------------------------------------------------------------

export function responder(intencao, ctx, modo) {
    if (!ctx) {
        return resposta('Sem dados', [], 'Ainda não consegui ler os dados deste registo. Tenta outra vez dentro de instantes.');
    }
    if (intencao.tipo === 'nao') {
        return resposta('Combinado', [], 'Combinado, não mexo em nada. Diz-me se precisares de outra coisa.');
    }
    const guiao = GUIOES[modo] && GUIOES[modo][intencao.tipo];
    if (!guiao) {
        return ajuda(modo);
    }
    return guiao(ctx);
}

function ajuda(modo) {
    const lista_ = MODOS[modo].sugestoes.map((s) => `• ${s.texto}`).join('\n');
    return resposta('Posso ajudar com isto', [], `Ainda não sei fazer isso. Posso ajudar-te com:\n${lista_}`);
}

// --- Território ---------------------------------------------------------------------------

function territorioVisitas(ctx) {
    const t = ctx.territorio;
    const vs = t.visitas;
    const pasos = [
        passo('carteira', 'Ler a carteira de clientes do território', 'crm'),
        passo('vendas', 'Cruzar faturação, variação e última compra', 'crm', 900),
        passo('cardex', 'Ver os Cardex a expirar e as renovações abertas', 'contrato'),
        passo('agenda', 'Ver a agenda e as visitas já marcadas', 'atividades'),
        passo('prioridade', 'Ordenar por risco e valor', 'crm', 600)
    ];
    if (!vs.length) {
        return resposta('Carteira em dia', pasos, 'Esta semana não vejo clientes que precisem de visita urgente. A carteira está em dia.');
    }
    const pendentes = vs.filter((v) => !v.agendada);
    const agendadas = vs.filter((v) => v.agendada);
    const v0 = vs[0];
    let texto = `Esta semana, ${plural(vs.length, 'cliente precisa', 'clientes precisam')} de ti. O mais urgente é ${v0.conta}: ${inicialMinuscula(v0.motivo)}.`;
    const cardex = vs.filter((v) => v.motivo.startsWith('Cardex') && v !== v0);
    if (cardex.length) {
        texto += ` ${enumerar(cardex.map((v) => v.conta))} também ${cardex.length === 1 ? 'tem' : 'têm'} o Cardex a vencer sem proposta.`;
    }
    if (agendadas.length) {
        texto += `\n\n${enumerar(agendadas.map((v) => v.conta))} já ${agendadas.length === 1 ? 'tem' : 'têm'} visita marcada.`;
    }
    const aMarcar = pendentes.slice(0, 3);
    let acao;
    if (aMarcar.length) {
        texto += ` Queres que agende ${aMarcar.length === 1 ? 'a visita a ' + aMarcar[0].conta : 'as visitas a ' + enumerar(aMarcar.map((v) => v.conta))} nos próximos dias úteis?`;
        acao = {
            id: 'agendarVisitas',
            parametros: { contaIds: aMarcar.map((v) => v.contaId) },
            confirmar: aMarcar.length === 1 ? 'Sim, agenda a visita' : `Sim, agenda as ${aMarcar.length} visitas`,
            titulo: 'A agendar as visitas',
            pasos: [
                passo('dias', 'Procurar os próximos dias úteis livres', 'atividades'),
                passo('tarefas', 'Criar as tarefas de visita', 'atividades', 900, true)
            ]
        };
    }
    return resposta(`${plural(vs.length, 'visita prioritária', 'visitas prioritárias')}`, pasos, texto, {
        blocos: [
            lista(
                vs.map((v) => ({
                    id: v.contaId,
                    titulo: v.conta,
                    detalhe: v.detalhe ? `${v.motivo} · ${v.detalhe}` : v.motivo,
                    valor: `${euroCurto(v.faturacao)}/ano`,
                    tom: v.agendada ? 'verde' : v.pontos >= 100 ? 'vermelho' : 'amarelo',
                    etiqueta: v.agendada ? 'Agendada' : undefined,
                    registoId: v.contaId
                }))
            )
        ],
        acao
    });
}

function territorioCardex(ctx) {
    const t = ctx.territorio;
    const cx = t.cardex;
    const pasos = [
        passo('contratos', 'Ler os Cardex ativos do território', 'contrato'),
        passo('fim', 'Filtrar os que terminam nos próximos 60 dias', 'contrato', 600),
        passo('renovacoes', 'Ver as renovações e propostas abertas', 'crm'),
        passo('valor', 'Somar a faturação anual em jogo', 'crm', 500)
    ];
    if (!cx.length) {
        return resposta('Sem Cardex a expirar', pasos, 'Nenhum Cardex termina nos próximos 60 dias.');
    }
    const total = cx.reduce((s, c) => s + (c.valorAnual || 0), 0);
    const semRenovacao = cx.filter((c) => !c.renovacaoId);
    const semProposta = cx.filter((c) => c.renovacaoId && c.semProposta);
    let texto = `${plural(cx.length, 'Cardex termina', 'Cardex terminam')} nos próximos 60 dias, com ${euroCurto(total)} de faturação anual. O primeiro é ${cx[0].conta}, daqui a ${cx[0].dias} dias.`;
    if (semProposta.length) {
        const g = semProposta.sort((a, b) => (b.valorAnual || 0) - (a.valorAnual || 0))[0];
        texto += `\n\n${g.conta} já tem a renovação aberta, mas ainda sem proposta: vence em ${g.dias} dias e vale ${euroCurto(g.valorAnual)} por ano.`;
    }
    let acao;
    if (semRenovacao.length) {
        texto += `\n\n${enumerar(semRenovacao.map((c) => c.conta))} ainda não ${semRenovacao.length === 1 ? 'tem' : 'têm'} renovação aberta. Queres que as abra agora?`;
        acao = {
            id: 'criarRenovacoes',
            parametros: { contaIds: semRenovacao.map((c) => c.contaId) },
            confirmar: semRenovacao.length === 1 ? 'Sim, abre a renovação' : `Sim, abre as ${semRenovacao.length} renovações`,
            titulo: 'A abrir as renovações',
            pasos: [
                passo('ler', 'Ler o Cardex, o canal e a loja de cada cliente', 'contrato'),
                passo('lista', 'Escolher a lista de preços da loja', 'precos', 600),
                passo('criar', 'Criar as oportunidades de renovação', 'crm', 1000, true)
            ]
        };
    }
    return resposta(`${plural(cx.length, 'Cardex a expirar', 'Cardex a expirar')}`, pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Cliente' }, { rotulo: 'Dias', num: true }, { rotulo: 'Valor/ano', num: true }, { rotulo: 'Renovação' }],
                cx.map((c) => ({
                    id: c.contratoId || c.contaId,
                    registoId: c.renovacaoId || c.contaId,
                    celulas: [
                        celula(c.conta),
                        celula(c.dias, c.dias <= 15 ? 'vermelho' : c.dias <= 30 ? 'amarelo' : undefined, true),
                        celula(euroCurto(c.valorAnual), undefined, true),
                        celula(!c.renovacaoId ? 'Por abrir' : c.semProposta ? 'Sem proposta' : c.etapa, !c.renovacaoId ? 'vermelho' : c.semProposta ? 'amarelo' : 'verde')
                    ]
                }))
            )
        ],
        ligacoes: semProposta.slice(0, 1).map((c) => ({ id: c.renovacaoId, rotulo: `Abrir a renovação · ${c.conta}`, registoId: c.renovacaoId })),
        acao
    });
}

const ROTULO_FUGA = { Cardex: 'Renovação', Proposta: 'Proposta', Cliente: 'Cliente' };

function territorioFugas(ctx) {
    const t = ctx.territorio;
    const fs = t.fugas;
    const pasos = [
        passo('abertas', 'Ler as propostas e renovações abertas', 'crm'),
        passo('custos', 'Recalcular o markup com o custo de hoje', 'custos', 1000),
        passo('limiares', 'Comparar com os limiares da Comercial', 'limiares', 800),
        passo('impacto', 'Somar o impacto anual', 'crm', 500)
    ];
    if (!fs.length) {
        return resposta('Margem protegida', pasos, 'Não encontrei fugas de margem: as propostas abertas estão dentro dos limiares.');
    }
    const total = fs.reduce((s, f) => s + (f.impacto || 0), 0);
    const f0 = fs[0];
    let texto = `Estás a deixar cerca de ${euroInteiro(total)} de margem por ano em ${plural(fs.length, 'sítio', 'sítios')}. A maior fuga é a ${f0.titulo}: ${inicialMinuscula(f0.detalhe)}.`;
    const cardex = fs.find((f) => f.tipo === 'Cardex');
    if (cardex) {
        texto += `\n\nA mais urgente é a ${cardex.titulo}: ainda não tem proposta e, se renovar ao mesmo preço, ${inicialMinuscula(cardex.detalhe)} · ${euroInteiro(cardex.impacto)} por ano. Convém prepará-la antes da reunião.`;
    }
    return resposta('Onde se perde margem', pasos, texto, {
        blocos: [
            lista(
                fs.map((f) => ({
                    id: `${f.tipo}-${f.registoId}`,
                    titulo: f.conta,
                    detalhe: f.detalhe,
                    valor: `${euroInteiro(f.impacto)}/ano`,
                    tom: f.impacto >= 1000 ? 'vermelho' : 'amarelo',
                    etiqueta: ROTULO_FUGA[f.tipo],
                    registoId: f.registoId
                }))
            )
        ],
        ligacoes: cardex ? [{ id: cardex.registoId, rotulo: `Abrir a ${cardex.titulo}`, registoId: cardex.registoId }] : []
    });
}

function territorioDia(ctx) {
    const t = ctx.territorio;
    const pasos = [
        passo('agenda', 'Ler a agenda de hoje', 'atividades'),
        passo('carteira', 'Ler os indicadores da carteira', 'crm'),
        passo('cardex', 'Ver os Cardex a expirar', 'contrato', 600)
    ];
    let texto = t.agenda.length
        ? `Hoje tens ${plural(t.agenda.length, 'compromisso', 'compromissos')}: ${enumerar(t.agenda.map((a) => `${hora(a.inicio)} ${a.conta || a.assunto}`))}.`
        : 'Hoje não tens compromissos na agenda.';
    const chave = t.agenda
        .map((a) => ({ a, c: t.cardex.find((c) => c.contaId === a.contaId && c.semProposta) }))
        .find((x) => x.c);
    if (chave) {
        texto += `\n\nA reunião das ${hora(chave.a.inicio)} com ${chave.c.conta} é a mais importante: o Cardex vence em ${chave.c.dias} dias e a renovação ainda não tem proposta. Abre a renovação e eu preparo-a contigo.`;
    }
    texto += `\n\nNa carteira: ${plural(t.emRisco, 'cliente em risco', 'clientes em risco')}, ${plural(t.cardex.length, 'Cardex', 'Cardex')} a expirar e ${euroInteiro(t.margemEmRisco)} de margem em risco por ano.`;
    return resposta('O teu dia', pasos, texto, {
        blocos: [
            kpis([
                { id: 'cl', rotulo: 'Clientes', valor: numero(t.clientes) },
                { id: 'rs', rotulo: 'Em risco', valor: numero(t.emRisco), tom: t.emRisco ? 'vermelho' : 'verde' },
                { id: 'ft', rotulo: 'Faturação 12M', valor: euroCurto(t.faturacao) },
                { id: 'mg', rotulo: 'Margem em risco', valor: euroCurto(t.margemEmRisco), tom: 'vermelho' }
            ]),
            lista(
                t.agenda.map((a) => ({
                    id: a.id,
                    titulo: `${hora(a.inicio)} · ${a.conta || ''}`,
                    detalhe: a.assunto,
                    registoId: a.contaId
                }))
            )
        ],
        ligacoes: chave && chave.c.renovacaoId ? [{ id: chave.c.renovacaoId, rotulo: `Abrir a ${chave.c.renovacao}`, registoId: chave.c.renovacaoId }] : []
    });
}

// --- Cliente ------------------------------------------------------------------------------

function clienteResumo(ctx) {
    const c = ctx.cliente;
    const f = c.conta.ficha;
    const cx = c.conta.cardex;
    const pasos = [
        passo('ficha', 'Ler a ficha do grupo e os restaurantes', 'crm'),
        passo('compras', 'Ler as compras dos últimos 12 meses', 'crm', 900),
        passo('cardex', 'Ler o Cardex vigente', 'contrato'),
        passo('custos', 'Recalcular o Cardex com o custo de hoje', 'custos', 800),
        passo('atividades', 'Ver oportunidades e atividades abertas', 'atividades', 500)
    ];
    const restaurantes = f.restaurantes || [];
    let texto = `${f.nome} é cliente ${f.segmento ? f.segmento.toLowerCase() + ' ' : ''}do canal ${f.canal}`;
    texto += restaurantes.length ? `, com ${plural(restaurantes.length, 'restaurante', 'restaurantes')} (${enumerar(restaurantes)}).` : '.';
    texto += ` Faturou ${euroCurto(f.faturacao12m)} nos últimos 12 meses (${pctSinal(f.variacao)} face ao ano anterior), com markup médio de ${pct(f.markup)}.`;
    if (f.concorrente) {
        texto += ` Também compra na ${f.concorrente}; o risco de perda é ${String(f.risco || 'médio').toLowerCase()}.`;
    }
    if (cx && cx.id) {
        texto += `\n\nO ${cx.nome} vence a ${data(cx.fim)}, daqui a ${cx.diasParaFim} dias.`;
        if (c.linhasVermelho) {
            texto += ` Com o custo de hoje, ${plural(c.linhasVermelho, 'artigo fica', 'artigos ficam')} em vermelho: ${euroInteiro(c.impactoAnual)} de margem por ano se renovar ao mesmo preço.`;
        }
        if (c.renovacaoId && !c.propostasRenovacao) {
            texto += ' A renovação está aberta, mas ainda sem proposta.';
        }
    }
    if (c.conta.familiasAusentes && c.conta.familiasAusentes.length) {
        texto += `\n\nNão compra ${enumerarNem(c.conta.familiasAusentes.map((x) => x.toLowerCase()))}: é a oportunidade de venda cruzada.`;
    }
    return resposta(`Resumo · ${f.nome}`, pasos, texto, {
        blocos: [
            kpis([
                { id: 'ft', rotulo: 'Faturação 12M', valor: euroCurto(f.faturacao12m) },
                { id: 'vr', rotulo: 'Variação', valor: pctSinal(f.variacao), tom: f.variacao < 0 ? 'vermelho' : 'verde' },
                { id: 'mk', rotulo: 'Markup', valor: pct(f.markup) },
                { id: 'c9', rotulo: 'Compras 90 dias', valor: euroCurto(c.compras90) }
            ]),
            lista(
                (c.conta.familias || []).slice(0, 4).map((x) => ({
                    id: x.nome,
                    titulo: x.nome,
                    detalhe: `${pct(x.peso)} das compras · markup ${pct(x.markup)}`,
                    valor: euroCurto(x.faturacao)
                }))
            )
        ],
        ligacoes: c.renovacaoId ? [{ id: c.renovacaoId, rotulo: 'Abrir a renovação do Cardex', registoId: c.renovacaoId }] : []
    });
}

function clienteCardex(ctx) {
    const c = ctx.cliente;
    const f = c.conta.ficha;
    const cx = c.conta.cardex;
    const pasos = [
        passo('cardex', 'Ler o Cardex vigente e os preços por artigo', 'contrato'),
        passo('volumes', 'Ler os volumes adjudicados', 'contrato', 600),
        passo('custos', 'Ler os custos de hoje', 'custos', 900),
        passo('limiares', 'Aplicar os limiares por família', 'limiares', 800)
    ];
    if (!cx || !cx.id) {
        return resposta('Sem Cardex', pasos, `${f.nome} não tem Cardex vigente. Compra ao PVP da loja.`);
    }
    let texto = `O ${cx.nome} tem ${numero(cx.nArtigos)} artigos e vale ${euroCurto(cx.valorAnual)} por ano. Vence a ${data(cx.fim)}, daqui a ${cx.diasParaFim} dias.`;
    if (c.linhasVermelho || c.linhasAmarelo) {
        texto += `\n\nCom o custo de hoje, ${plural(c.linhasVermelho, 'artigo fica', 'artigos ficam')} em vermelho e ${numero(c.linhasAmarelo)} em amarelo. Renovar ao mesmo preço custa ${euroInteiro(c.impactoAnual)} de margem por ano. Os que mais pesam são ${enumerar(c.linhasRisco.map((l) => curto(l.artigo)))}.`;
    }
    let acao;
    if (c.renovacaoId) {
        texto += c.propostasRenovacao
            ? ' A renovação já tem proposta.'
            : ' A renovação está aberta, mas sem proposta: abre-a e eu preparo-a contigo.';
    } else {
        texto += ' Ainda não há renovação aberta. Queres que a abra?';
        acao = {
            id: 'criarRenovacoes',
            parametros: { contaIds: [f.id] },
            confirmar: 'Sim, abre a renovação',
            titulo: 'A abrir a renovação',
            pasos: [
                passo('ler', 'Ler o Cardex, o canal e a loja', 'contrato'),
                passo('criar', 'Criar a oportunidade de renovação', 'crm', 900, true)
            ]
        };
    }
    const blocos = [
        tabela(
            [{ rotulo: 'Artigo' }, { rotulo: 'Preço', num: true }, { rotulo: 'Volume', num: true }, { rotulo: 'Valor', num: true }],
            c.topCardex.map((i) => ({
                id: i.artigo,
                celulas: [celula(i.artigo), celula(euro(i.preco), undefined, true), celula(numero(i.quantidade), undefined, true), celula(euroCurto(i.valor), undefined, true)]
            }))
        )
    ];
    if (c.linhasRisco.length) {
        blocos.push(
            tabela(
                [{ rotulo: 'Em risco' }, { rotulo: 'Cardex', num: true }, { rotulo: 'Mínimo', num: true }, { rotulo: 'Impacto', num: true }],
                c.linhasRisco.map((l) => ({
                    id: l.produtoId,
                    celulas: [
                        celula(l.artigo),
                        celula(euro(l.precoCardex), tomSemaforo(l.semaforo), true),
                        celula(euro(l.precoMinimo), undefined, true),
                        celula(euroInteiro(l.impactoAnual), 'vermelho', true)
                    ]
                }))
            )
        );
    }
    return resposta(`${cx.nome}`, pasos, texto, {
        blocos,
        ligacoes: c.renovacaoId ? [{ id: c.renovacaoId, rotulo: 'Abrir a renovação', registoId: c.renovacaoId }] : [],
        acao
    });
}

function clienteVenda(ctx) {
    const c = ctx.cliente;
    const f = c.conta.ficha;
    const ss = c.sugestoes;
    const n = Math.max(1, (f.restaurantes || []).length);
    const pasos = [
        passo('familias', 'Comparar as famílias que compra com o sortido', 'catalogo'),
        passo('qualificacao', 'Filtrar artigos disponíveis e não bloqueados em Lisboa', 'catalogo', 800),
        passo('consumo', `Estimar o consumo para ${plural(n, 'restaurante', 'restaurantes')}`, 'crm', 600),
        passo('preco', 'Preço sobre o PVP da loja e custo de hoje', 'precos', 800),
        passo('limiares', 'Validar o markup com os limiares', 'limiares', 600)
    ];
    if (!ss.length) {
        return resposta('Sem sugestões', pasos, `${f.nome} já compra todas as famílias do sortido. Não tenho venda cruzada para sugerir.`);
    }
    const total = ss.reduce((s, a) => s + (a.total || 0), 0);
    const custo = ss.reduce((s, a) => s + (a.custo || 0) * (a.quantidade || 0), 0);
    const mk = custo ? (total / custo - 1) * 100 : null;
    const familias = [...new Set(ss.map((a) => a.familia))];
    const texto = `${f.nome} não compra ${enumerarNem(familias.map((x) => x.toLowerCase()))} na Recheio. Para ${plural(n, 'restaurante', 'restaurantes')}, estes ${ss.length} artigos (a maioria de marca própria Masterchef) valem cerca de ${euroInteiro(total)} por mês, com ${pct(mk)} de markup, bem acima do objetivo.\n\nQueres que crie uma tarefa para os apresentares hoje? Quando fizermos a proposta da renovação, junto-os com um clique.`;
    return resposta('Venda cruzada', pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Artigo' }, { rotulo: 'Qtd', num: true }, { rotulo: 'Preço', num: true }, { rotulo: 'Markup', num: true }],
                ss.map((a) => ({
                    id: a.sku,
                    celulas: [celula(a.nome), celula(numero(a.quantidade), undefined, true), celula(euro(a.preco), undefined, true), celula(pct(a.markup), 'verde', true)]
                }))
            )
        ],
        acao: {
            id: 'criarTarefa',
            parametros: {
                registoId: f.id,
                assunto: `Apresentar a gama Masterchef: ${familias.join(', ')}`,
                descricao: ss.map((a) => `${a.nome}: ${numero(a.quantidade)} un a ${euro(a.preco)}`).join('\n'),
                dias: 0
            },
            confirmar: 'Sim, cria a tarefa',
            titulo: 'A criar a tarefa',
            pasos: [passo('tarefa', 'Criar a tarefa com os artigos e preços', 'atividades', 800, true)]
        }
    });
}

// --- Oportunidade -------------------------------------------------------------------------

function textoPedido(r) {
    const p = r.pedido;
    if (!p) {
        return '';
    }
    return `${primeiroNome(p.de)} escreveu a ${dataCurta(p.data)} a pedir revisão de preço em ${plural(p.artigos.length, 'artigo', 'artigos')}: ${enumerar(p.artigos.map(curto))}.`;
}

function oportunidadePreparar(ctx) {
    const r = ctx.renovacao;
    const ins = r.insight;
    const o = ins.oportunidade;
    const pasos = [
        passo('cardex', `Ler o ${o.cardexAnterior || 'Cardex anterior'}`, 'contrato'),
        passo('volumes', 'Ler os volumes adjudicados', 'contrato', 600),
        passo('custos', 'Ler os custos de hoje', 'custos', 900),
        passo('markup', 'Recalcular o markup por artigo', 'limiares', 900),
        passo('catalogo', 'Procurar descontinuados e substitutos', 'catalogo', 700),
        passo('email', 'Ler o email do cliente', 'email', 600),
        passo('agenda', 'Ver a reunião e o contacto', 'atividades', 500)
    ];
    if (!o.cardexAnteriorId) {
        return resposta('Sem Cardex anterior', pasos, 'Esta oportunidade não tem Cardex anterior, por isso não é uma renovação. Posso ajudar-te com outra coisa?');
    }
    const partes = [];
    partes.push(
        `O ${o.cardexAnterior}${String(o.cardexAnterior).includes(String(o.conta).split(',')[0]) ? '' : ` do ${o.conta}`} tem ${ins.totalArtigosCardex} artigos e ${euroCurto(r.valorCardex)} por ano${r.restaurantes ? `, para ${plural(r.restaurantes, 'restaurante', 'restaurantes')}` : ''}. Vence a ${data(o.cardexFim)}.`
    );
    if (ins.linhasVermelho || ins.linhasAmarelo) {
        partes.push(
            `Com o custo de hoje, ${plural(ins.linhasVermelho, 'artigo fica', 'artigos ficam')} em vermelho${r.abaixoCusto ? ` (${numero(r.abaixoCusto)} abaixo do custo)` : ''} e ${numero(ins.linhasAmarelo)} em amarelo. Renovar ao mesmo preço custa ${euroInteiro(ins.impactoAnual)} de margem por ano.`
        );
    }
    const extra = [];
    if (r.descontinuados.length) {
        const s = r.descontinuados[0];
        extra.push(
            s.substituto && s.substituto.startsWith(s.artigo)
                ? `${s.artigo} mudou de código: o ${s.sku} foi descontinuado e passa a ${s.substitutoSku}.`
                : `${s.artigo} foi descontinuado; o substituto é ${s.substituto || s.substitutoSku}.`
        );
    }
    if (r.pedido) {
        extra.push(textoPedido(r));
    }
    if (r.reuniaoInicio) {
        extra.push(`Tens reunião ${eHoje(r.reuniaoInicio, ctx.hoje) ? 'hoje' : 'a ' + dataCurta(r.reuniaoInicio)} às ${hora(r.reuniaoInicio)}${r.contacto ? ' com ' + r.contacto : ''}.`);
    }
    if (extra.length) {
        partes.push(extra.join(' '));
    }
    const resumo = partes.join('\n\n');
    const texto = `${resumo}\n\nQueres que guarde este resumo na oportunidade? A seguir crio a proposta.`;
    return resposta('Renovação preparada', pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Artigo' }, { rotulo: 'Cardex', num: true }, { rotulo: 'Custo', num: true }, { rotulo: 'Markup', num: true }, { rotulo: 'Mínimo', num: true }],
                ins.linhasRisco.slice(0, 8).map((l) => ({
                    id: l.produtoId,
                    celulas: [
                        celula(l.artigo),
                        celula(euro(l.precoCardex), undefined, true),
                        celula(euro(l.custoAtual), undefined, true),
                        celula(pct(l.markup), tomSemaforo(l.semaforo), true),
                        celula(euro(l.precoMinimo), undefined, true)
                    ]
                }))
            )
        ],
        acao: {
            id: 'guardarResumo',
            parametros: { texto: resumo },
            confirmar: 'Sim, guarda o resumo',
            titulo: 'A guardar o resumo',
            pasos: [passo('guardar', 'Guardar o resumo na oportunidade', 'crm', 700, true)]
        }
    });
}

function oportunidadeCriar(ctx) {
    const r = ctx.renovacao;
    const o = r.insight.oportunidade;
    const pasos = [
        passo('cardex', 'Ler os artigos e preços do Cardex', 'contrato'),
        passo('qualificacao', 'Verificar as regras de qualificação do catálogo', 'catalogo', 700),
        passo('pvp', 'Ler o PVP da lista da loja', 'precos', 600)
    ];
    if (r.propostas > 0) {
        return resposta('Já existe proposta', [], `Esta renovação já tem ${plural(r.propostas, 'proposta', 'propostas')}. A mais recente é a ${r.proposta}.`, {
            ligacoes: r.propostaId ? [{ id: r.propostaId, rotulo: 'Abrir a proposta', registoId: r.propostaId }] : []
        });
    }
    if (!o.cardexAnteriorId) {
        return resposta('Sem Cardex anterior', [], 'Esta oportunidade não tem Cardex anterior: crie a proposta com o botão Create Quote.');
    }
    const n = r.insight.totalArtigosCardex;
    const texto = `Vou criar a proposta v1 com os ${n} artigos do ${o.cardexAnterior}, ao mesmo preço e com os volumes adjudicados. O preço do Cardex entra como desconto sobre o PVP da loja, para poderes mexer em qualquer linha. Depois calculo o semáforo de cada linha com o custo de hoje.\n\nAvanço?`;
    return resposta('Pronto para criar a proposta', pasos, texto, {
        acao: {
            id: 'criarProposta',
            parametros: {},
            confirmar: 'Sim, cria a proposta',
            titulo: 'A criar a proposta',
            pasos: [
                passo('linhas', `Preparar as ${n} linhas com o preço do Cardex`, 'contrato', 800),
                passo('criar', 'Criar a proposta no Revenue Cloud', 'transacao', 1600, true),
                passo('semaforo', 'Calcular o markup e o semáforo', 'limiares', 800),
                passo('etapa', 'Passar a oportunidade a Preparação da proposta', 'crm', 500)
            ]
        }
    });
}

function oportunidadePedido(ctx) {
    const r = ctx.renovacao;
    const ins = r.insight;
    const pasos = [
        passo('email', 'Ler os emails do cliente', 'email'),
        passo('artigos', 'Identificar os artigos pedidos', 'catalogo', 600),
        passo('custos', 'Cruzar com o Cardex e o custo de hoje', 'custos', 800)
    ];
    if (!r.pedido) {
        return resposta('Sem pedidos', pasos, 'Não encontrei emails do cliente com pedidos sobre esta renovação.');
    }
    const p = r.pedido;
    const risco = ins.linhasRisco.filter((l) => p.artigos.some((a) => normalizar(a) === normalizar(l.artigo)));
    let texto = `${p.de} escreveu a ${data(p.data)} («${p.assunto}»). Pede revisão de preço em ${plural(p.artigos.length, 'artigo', 'artigos')}: ${enumerar(p.artigos)}.`;
    if (risco.length) {
        texto += `\n\n${risco.length === p.artigos.length ? 'Todos já estão' : enumerar(risco.map((l) => curto(l.artigo))) + (risco.length === 1 ? ' já está' : ' já estão')} abaixo do limiar com o custo de hoje, por isso baixar o preço sai caro. Sugiro manter o preço do Cardex na v1 e responder com uma versão 2 depois da aprovação da Comercial.`;
    }
    return resposta('Pedido do cliente', pasos, texto, {
        blocos: risco.length
            ? [
                  tabela(
                      [{ rotulo: 'Artigo' }, { rotulo: 'Cardex', num: true }, { rotulo: 'Custo hoje', num: true }, { rotulo: 'Markup', num: true }],
                      risco.map((l) => ({
                          id: l.produtoId,
                          celulas: [celula(l.artigo), celula(euro(l.precoCardex), undefined, true), celula(euro(l.custoAtual), undefined, true), celula(pct(l.markup), tomSemaforo(l.semaforo), true)]
                      }))
                  )
              ]
            : []
    });
}

// --- Proposta -----------------------------------------------------------------------------

function bloqueada(q) {
    const estado = q.aprovacao === 'Pending' ? 'está à espera da Comercial' : q.aprovacao === 'Approved' ? 'já foi aprovada' : `está em ${q.estado}`;
    return resposta('Proposta bloqueada', [], `A ${q.nome} ${estado}, por isso já não a altero. Se o cliente pedir mudanças, pede-me uma nova versão.`);
}

function linhasFora(q) {
    return q.linhas.filter((l) => l.semaforo && l.semaforo !== 'Verde').sort((a, b) => (a.markup || 0) - (b.markup || 0));
}

function propostaMargem(ctx) {
    const q = ctx.proposta;
    const pasos = [
        passo('linhas', 'Ler as linhas da proposta', 'transacao'),
        passo('custos', 'Ler os custos de hoje', 'custos', 800),
        passo('limiares', 'Aplicar os limiares por família', 'limiares', 800),
        passo('aprovacao', 'Ver o estado da aprovação', 'aprovacao', 500)
    ];
    const fora = linhasFora(q);
    let texto = `A ${q.nome} tem ${q.linhas.length} linhas e ${euro(q.total)}, com markup total de ${pct(q.markup)}: ${numero(q.nVerde)} linhas em verde, ${numero(q.nAmarelo)} em amarelo e ${numero(q.nVermelho)} em vermelho.`;
    if (fora.length) {
        texto += ` As piores são ${enumerar(fora.slice(0, 3).map((l) => `${curto(l.artigo)} (${pct(l.markup)})`))}.`;
    }
    if (q.aprovacao === 'Pending') {
        texto += '\n\nEstá à espera da aprovação da Comercial.';
    } else if (q.aprovacao === 'Approved') {
        texto += '\n\nA Comercial já aprovou esta versão.';
    } else if (q.requerAprovacao) {
        texto += `\n\nComo há linhas em vermelho${q.nDescontoAcima ? ' e descontos acima do limite' : ''}, precisa da aprovação da Comercial. Pergunta-me que linhas estão abaixo do limiar e eu corrijo as que der.`;
    } else {
        texto += '\n\nEstá toda dentro dos limiares: não precisa de aprovação.';
    }
    return resposta('Margem da proposta', pasos, texto, {
        blocos: [
            kpis([
                { id: 'tt', rotulo: 'Total', valor: euroCurto(q.total) },
                { id: 'mk', rotulo: 'Markup', valor: pct(q.markup) },
                { id: 'am', rotulo: 'Amarelo', valor: numero(q.nAmarelo), tom: q.nAmarelo ? 'amarelo' : 'verde' },
                { id: 'vr', rotulo: 'Vermelho', valor: numero(q.nVermelho), tom: q.nVermelho ? 'vermelho' : 'verde' }
            ]),
            tabela(
                [{ rotulo: 'Artigo' }, { rotulo: 'Preço', num: true }, { rotulo: 'Custo', num: true }, { rotulo: 'Markup', num: true }],
                fora.slice(0, 8).map((l) => ({
                    id: l.id,
                    celulas: [celula(l.artigo), celula(euro(l.liquido), undefined, true), celula(euro(l.custo), undefined, true), celula(pct(l.markup), tomSemaforo(l.semaforo), true)]
                }))
            )
        ]
    });
}

function propostaSubstituir(ctx) {
    const q = ctx.proposta;
    if (!q.editavel) {
        return bloqueada(q);
    }
    const pasos = [
        passo('estado', 'Ver o estado de cada artigo no catálogo', 'catalogo'),
        passo('substituto', 'Encontrar o substituto ativo', 'catalogo', 700),
        passo('preco', 'Ler o PVP e o custo do substituto', 'precos', 600)
    ];
    const ds = q.descontinuados;
    if (!ds.length) {
        return resposta('Sem descontinuados', pasos, 'Todos os artigos da proposta estão ativos no catálogo.');
    }
    const s = ds[0];
    const texto =
        ds.length === 1
            ? `${s.substituto && s.substituto.startsWith(s.artigo) ? `${s.artigo} mudou de código: o ${s.sku} foi descontinuado e passa a ${s.substitutoSku}` : `${s.artigo} (${s.sku}) foi descontinuado. O substituto é ${s.substituto} (${s.substitutoSku})`}. A linha nova fica ao mesmo preço de ${euro(s.preco)}, com markup de ${pct(s.markupNovo)}.\n\nTroco?`
            : `${ds.length} artigos foram descontinuados. Troco cada um pelo substituto ativo, ao mesmo preço.\n\nAvanço?`;
    return resposta(`${plural(ds.length, 'artigo descontinuado', 'artigos descontinuados')}`, pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Sai' }, { rotulo: 'Entra' }, { rotulo: 'Preço', num: true }, { rotulo: 'Markup', num: true }],
                ds.map((x) => ({
                    id: x.linhaId,
                    celulas: [celula(x.sku), celula(x.substitutoSku), celula(euro(x.preco), undefined, true), celula(pct(x.markupNovo), 'verde', true)]
                }))
            )
        ],
        acao: {
            id: 'substituirDescontinuados',
            parametros: {},
            confirmar: 'Sim, troca',
            titulo: 'A substituir os descontinuados',
            pasos: [
                passo('preparar', 'Preparar a troca ao mesmo preço', 'catalogo', 600),
                passo('proposta', 'Atualizar a proposta', 'transacao', 1300, true),
                passo('semaforo', 'Recalcular o semáforo', 'limiares', 600)
            ]
        }
    });
}

function propostaDetergentes(ctx) {
    const q = ctx.proposta;
    if (!q.editavel) {
        return bloqueada(q);
    }
    const n = q.restaurantes || 1;
    const pasos = [
        passo('familias', 'Ver as famílias que o cliente não compra', 'catalogo'),
        passo('qualificacao', 'Filtrar disponibilidade e bloqueios em Lisboa', 'catalogo', 800),
        passo('consumo', `Estimar o consumo para ${plural(n, 'restaurante', 'restaurantes')}`, 'crm', 600),
        passo('preco', 'Preço sobre o PVP da loja', 'precos', 700),
        passo('limiares', 'Validar o markup com os limiares', 'limiares', 600)
    ];
    const ds = q.detergentes;
    if (!ds.length) {
        return resposta('Sem sugestões', pasos, 'Os detergentes Masterchef já estão na proposta.');
    }
    const total = ds.reduce((s, a) => s + (a.total || 0), 0);
    const custo = ds.reduce((s, a) => s + (a.custo || 0) * (a.quantidade || 0), 0);
    const mk = custo ? (total / custo - 1) * 100 : null;
    const texto = `${q.conta} não compra detergentes na Recheio. Para ${plural(n, 'restaurante', 'restaurantes')}, sugiro ${plural(ds.length, 'artigo', 'artigos')} Masterchef com um desconto ligeiro sobre o PVP: +${euro(total)} na proposta, com ${pct(mk)} de markup, acima do objetivo.\n\nJunto-os?`;
    return resposta('Detergentes Masterchef', pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Artigo' }, { rotulo: 'Qtd', num: true }, { rotulo: 'Preço', num: true }, { rotulo: 'Markup', num: true }],
                ds.map((a) => ({
                    id: a.sku,
                    celulas: [celula(a.nome), celula(numero(a.quantidade), undefined, true), celula(euro(a.preco), undefined, true), celula(pct(a.markup), 'verde', true)]
                }))
            )
        ],
        acao: {
            id: 'adicionarArtigos',
            parametros: { artigos: ds.map((a) => ({ sku: a.sku, quantidade: a.quantidade, preco: a.preco })) },
            confirmar: 'Sim, junta-os',
            titulo: 'A juntar os detergentes',
            pasos: [
                passo('linhas', 'Preparar as linhas com preço e quantidade', 'precos', 600),
                passo('proposta', 'Acrescentar à proposta', 'transacao', 1300, true),
                passo('semaforo', 'Recalcular o markup total', 'limiares', 600)
            ]
        }
    });
}

function chavesPedido(q) {
    return new Set(((q.pedido && q.pedido.linhas) || []).map((l) => l.id));
}

function propostaLimiar(ctx) {
    const q = ctx.proposta;
    const pasos = [
        passo('linhas', 'Ler as linhas e o preço líquido', 'transacao'),
        passo('custos', 'Ler os custos de hoje', 'custos', 800),
        passo('limiares', 'Comparar com os limiares por família', 'limiares', 900),
        passo('pvp', 'Ver até onde o PVP da loja deixa subir', 'precos', 700),
        passo('pedido', 'Ver as linhas em negociação com o cliente', 'email', 500)
    ];
    const fora = linhasFora(q);
    if (!fora.length) {
        return resposta('Tudo dentro do limiar', pasos, 'Todas as linhas estão em verde: nada a corrigir.');
    }
    const negociacao = chavesPedido(q);
    const ajustar = [];
    const semPvp = [];
    const negociar = [];
    for (const l of fora) {
        if (negociacao.has(l.id)) {
            negociar.push(l);
            continue;
        }
        const alvo = l.semaforo === 'Vermelho' ? l.precoMinimo : l.precoObjetivo || l.precoMinimo;
        const novo = r2(l.pvp ? Math.min(alvo, l.pvp) : alvo);
        if (alvo && novo > r2(l.liquido)) {
            ajustar.push({ l, novo, ateAoPvp: novo < alvo });
        } else {
            semPvp.push(l);
        }
    }
    const nV = fora.filter((l) => l.semaforo === 'Vermelho').length;
    const nA = fora.length - nV;
    let texto = `${plural(fora.length, 'linha está', 'linhas estão')} abaixo do limiar: ${numero(nV)} em vermelho e ${numero(nA)} em amarelo.`;
    const ganho = ajustar.reduce((s, a) => s + (a.novo - a.l.liquido) * (a.l.quantidade || 0), 0);
    if (ajustar.length) {
        texto += `\n\nPosso corrigir ${plural(ajustar.length, 'linha', 'linhas')} já, subindo ao preço mínimo (ou ao objetivo, nas amarelas) sem passar o PVP da loja: +${euroInteiro(ganho)} de margem.`;
        const pvp = ajustar.filter((a) => a.ateAoPvp);
        if (pvp.length) {
            texto += ` ${enumerar(pvp.map((a) => curto(a.l.artigo)))} só ${pvp.length === 1 ? 'sobe' : 'sobem'} até ao PVP e ${pvp.length === 1 ? 'continua' : 'continuam'} abaixo do mínimo.`;
        }
    }
    if (semPvp.length) {
        texto += `\n\n${enumerar(semPvp.map((l) => `${curto(l.artigo)} (${pct(l.markup)})`))} não ${semPvp.length === 1 ? 'tem' : 'têm'} por onde subir: já ${semPvp.length === 1 ? 'está' : 'estão'} ao PVP da loja e o custo subiu acima do mínimo. É um tema para falar com Compras.`;
    }
    if (negociar.length) {
        const quem = q.pedido ? primeiroNome(q.pedido.de) : 'o cliente';
        texto += `\n\nNão mexo em ${enumerar(negociar.map((l) => curto(l.artigo)))}: ${negociar.length === 1 ? 'está' : 'estão'} no pedido de revisão da ${quem} e tratamo-${negociar.length === 1 ? 'lo' : 'los'} na contraproposta.`;
    }
    let acao;
    if (ajustar.length && q.editavel) {
        texto += '\n\nAplico as correções?';
        acao = {
            id: 'ajustarPrecos',
            parametros: { linhas: ajustar.map((a) => ({ linhaId: a.l.id, preco: a.novo })) },
            confirmar: `Sim, corrige as ${ajustar.length}`,
            titulo: 'A corrigir os preços',
            pasos: [
                passo('calcular', 'Calcular o novo preço líquido de cada linha', 'limiares', 600),
                passo('proposta', 'Atualizar os descontos na proposta', 'transacao', 1300, true),
                passo('semaforo', 'Recalcular o semáforo', 'limiares', 600)
            ]
        };
    } else if (ajustar.length) {
        texto += `\n\nA ${q.nome} já não é editável: para aplicar, pede-me uma nova versão.`;
    }
    const acaoDe = new Map();
    ajustar.forEach((a) => acaoDe.set(a.l.id, { texto: euro(a.novo), rotulo: a.ateAoPvp ? 'Até ao PVP' : 'Subir' }));
    return resposta('Linhas abaixo do limiar', pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Artigo' }, { rotulo: 'Agora', num: true }, { rotulo: 'Markup', num: true }, { rotulo: 'Proposto', num: true }],
                fora.map((l) => {
                    const a = acaoDe.get(l.id);
                    const quando = negociacao.has(l.id) ? 'Negociação' : 'Compras';
                    return {
                        id: l.id,
                        celulas: [
                            celula(l.artigo),
                            celula(euro(l.liquido), undefined, true),
                            celula(pct(l.markup), tomSemaforo(l.semaforo), true),
                            celula(a ? a.texto : quando, a ? 'verde' : 'cinza', true)
                        ]
                    };
                })
            )
        ],
        acao
    });
}

function propostaVersao(ctx) {
    const q = ctx.proposta;
    const pasos = [
        passo('email', 'Ler o email do cliente', 'email'),
        passo('linhas', 'Encontrar os artigos na proposta', 'transacao', 600),
        passo('custos', 'Ler o custo de hoje e o mínimo de cada linha', 'custos', 800),
        passo('simular', 'Simular duas contrapropostas', 'limiares', 1000)
    ];
    const p = q.pedido;
    if (!p || !p.linhas.length) {
        return resposta('Sem pedidos', pasos, 'Não encontrei pedidos do cliente sobre os artigos desta proposta.');
    }
    const versao = (q.versao || 1) + 1;
    const quem = primeiroNome(p.de);
    const simular = (regra) =>
        p.linhas.map((l) => {
            const novo = regra(l);
            return { l, novo, custo: (l.liquido - novo) * (l.quantidade || 0) };
        });
    const proteger = simular((l) => (l.liquido <= l.precoMinimo ? r2(l.liquido) : r2(Math.max(l.liquido * 0.97, l.precoMinimo))));
    const igualar = simular((l) => r2(l.liquido * 0.97));
    const opcao = (clave, titulo, recomendada, linhas, descricao) => {
        const custo = linhas.reduce((s, x) => s + x.custo, 0);
        const mudancas = linhas.filter((x) => x.novo !== r2(x.l.liquido));
        const abaixo = linhas.filter((x) => x.novo < x.l.precoMinimo).length;
        return {
            clave,
            titulo,
            recomendada,
            descricao,
            custoTexto: `−${euroInteiro(custo)}/ano`,
            abaixoTexto: abaixo ? `${plural(abaixo, 'linha', 'linhas')} abaixo do mínimo` : 'Nenhuma abaixo do mínimo',
            linhas: linhas.map((x) => ({
                id: x.l.id,
                artigo: curto(x.l.artigo),
                antes: euro(x.l.liquido),
                depois: euro(x.novo),
                mantem: x.novo === r2(x.l.liquido)
            })),
            acao: {
                id: 'criarVersao',
                parametros: {
                    ajustes: mudancas.map((x) => ({ sku: x.l.sku, preco: x.novo })),
                    motivo: `${titulo} ao pedido de ${p.de} de ${data(p.data)}: ${linhas.map((x) => `${curto(x.l.artigo)} ${euro(x.l.liquido)} → ${euro(x.novo)}`).join('; ')}.`
                },
                confirmar: recomendada ? 'Sim, cria a v' + versao : 'Criar com esta',
                titulo: `A criar a versão ${versao}`,
                pasos: [
                    passo('copiar', `Copiar a v${versao - 1} com os preços atuais`, 'transacao', 700),
                    passo('ajustar', 'Aplicar a contraproposta', 'precos', 600),
                    passo('criar', `Criar a v${versao} no Revenue Cloud`, 'transacao', 1600, true),
                    passo('semaforo', 'Recalcular o semáforo e a aprovação', 'limiares', 700)
                ]
            }
        };
    };
    const opcoes = [
        opcao('proteger', 'Contraproposta', true, proteger, 'Desce até 3 % só onde há margem e nunca abaixo do mínimo; mantém o que já está abaixo.'),
        opcao('igualar', 'Igualar a concorrência', false, igualar, 'Baixa 3 % nas três linhas, como pede o cliente.')
    ];
    const texto = `${quem} pediu a ${dataCurta(p.data)} melhor preço em ${plural(p.linhas.length, 'artigo', 'artigos')}: ${enumerar(p.linhas.map((l) => curto(l.artigo)))}. Preparei duas respostas para a v${versao}.\n\nA contraproposta custa ${opcoes[0].custoTexto.replace('−', '')} e não deixa nenhuma linha pior do que está; igualar custa ${opcoes[1].custoTexto.replace('−', '')}. Como continua a haver linhas em vermelho, a v${versao} volta à aprovação da Comercial.`;
    return resposta(`Resposta ao pedido de ${quem}`, pasos, texto, { opcoes });
}

function razaoVermelho(l, negociacao, q) {
    if (negociacao.has(l.id)) {
        const quem = q.pedido ? primeiroNome(q.pedido.de) : 'o cliente';
        return q.versao > 1 ? `pedido de ${quem}; fica igual na contraproposta` : `em negociação, pedido de ${quem} (concorrência)`;
    }
    if (l.pvp && r2(l.liquido) >= r2(l.pvp)) {
        return 'já ao PVP da loja; o custo subiu, rever com Compras';
    }
    return 'preço do Cardex anterior';
}

function propostaSubmeter(ctx) {
    const q = ctx.proposta;
    if (q.aprovacao === 'Pending') {
        return resposta('Já submetida', [], `A ${q.nome} já está à espera da Comercial.`);
    }
    if (q.aprovacao === 'Approved') {
        return resposta('Aprovada', [], `A Comercial já aprovou a ${q.nome}. Podes gerar o documento.`);
    }
    if (!q.requerAprovacao) {
        return resposta('Não requer aprovação', [], `A ${q.nome} está toda dentro dos limiares: não precisa de aprovação da Comercial.`);
    }
    const pasos = [
        passo('semaforo', 'Ler o semáforo e os descontos', 'limiares'),
        passo('razoes', 'Explicar cada linha em vermelho', 'custos', 900),
        passo('resumo', 'Redigir o pedido para a Comercial', 'aprovacao', 800)
    ];
    const negociacao = chavesPedido(q);
    const vermelhas = q.linhas.filter((l) => l.semaforo === 'Vermelho').sort((a, b) => (a.markup || 0) - (b.markup || 0));
    const titulo = q.oportunidade || q.nome;
    const conta = String(titulo).includes(String(q.conta).split(',')[0]) ? '' : ` · ${q.conta}`;
    const linhas = [
        `${titulo}${conta}${q.restaurantes ? ` (${plural(q.restaurantes, 'restaurante', 'restaurantes')})` : ''}.`,
        `${q.linhas.length} linhas · ${euro(q.total)} · markup total ${pct(q.markup)}.`
    ];
    if (q.versao > 1 && q.pedido) {
        const pedidas = q.linhas.filter((l) => negociacao.has(l.id)).sort((x, y) => x.artigo.localeCompare(y.artigo, 'pt'));
        const descidas = pedidas.filter((l) => l.precoCardex && r2(l.liquido) < r2(l.precoCardex));
        const mantidas = pedidas.filter((l) => !descidas.includes(l));
        let frase = `A v${q.versao} responde ao pedido de ${primeiroNome(q.pedido.de)} de ${dataCurta(q.pedido.data)}:`;
        if (descidas.length) {
            frase += ` desce ${enumerar(descidas.map((l) => `${curto(l.artigo)} (${euro(l.precoCardex)} → ${euro(l.liquido)})`))}`;
        }
        if (mantidas.length) {
            frase += `${descidas.length ? '; mantém' : ' mantém'} ${enumerar(mantidas.map((l) => curto(l.artigo)))}, sem margem para descer`;
        }
        linhas.push(`${frase}.`);
    }
    if (vermelhas.length) {
        linhas.push(`${plural(vermelhas.length, 'linha', 'linhas')} em vermelho:`);
        vermelhas.forEach((l) => linhas.push(`• ${curto(l.artigo)} a ${euro(l.liquido)} (markup ${pct(l.markup)}): ${razaoVermelho(l, negociacao, q)}.`));
    }
    if (q.nDescontoAcima) {
        linhas.push(`${plural(q.nDescontoAcima, 'linha tem', 'linhas têm')} desconto acima do limite sobre o PVP, por manterem o preço do Cardex.`);
    }
    const novos = q.linhas.filter((l) => l.familia === 'Detergentes e higiene');
    if (novos.length) {
        linhas.push(`Venda cruzada: ${plural(novos.length, 'artigo', 'artigos')} de detergentes Masterchef (+${euro(novos.reduce((s, l) => s + (l.total || 0), 0))}).`);
    }
    linhas.push('Peço aprovação para manter estas condições.');
    const comentario = linhas.join('\n');
    return resposta('Pedido para a Comercial', pasos, `Este é o resumo que envio à Comercial:\n\n${comentario}\n\nSubmeto?`, {
        acao: {
            id: 'submeter',
            parametros: { comentario },
            confirmar: 'Sim, submete',
            titulo: 'A submeter à Comercial',
            pasos: [
                passo('guardar', 'Guardar o resumo na oportunidade', 'crm', 500),
                passo('submeter', 'Submeter à aprovação da Comercial', 'aprovacao', 1500, true),
                passo('notificar', 'Notificar a Comercial', 'aprovacao', 500)
            ]
        }
    });
}

const GUIOES = {
    territorio: { visitas: territorioVisitas, cardex: territorioCardex, fugas: territorioFugas, dia: territorioDia },
    cliente: { resumo: clienteResumo, cardex: clienteCardex, venda: clienteVenda },
    oportunidade: { preparar: oportunidadePreparar, criar: oportunidadeCriar, pedido: oportunidadePedido },
    proposta: {
        margem: propostaMargem,
        substituir: propostaSubstituir,
        detergentes: propostaDetergentes,
        limiar: propostaLimiar,
        versao: propostaVersao,
        submeter: propostaSubmeter
    }
};

// --- Resultado das ações ------------------------------------------------------------------

const ROTULO_REGISTO = { Opportunity: 'Abrir a oportunidade', Quote: 'Abrir a proposta', Task: 'Abrir a tarefa' };

const FECHO = {
    agendarVisitas: 'Ficaram na tua lista de tarefas, com o motivo de cada visita.',
    criarRenovacoes: 'Já aparecem no painel e no alerta de Cardex a expirar.',
    guardarResumo: 'Pede-me «Cria a proposta» quando quiseres.',
    criarTarefa: 'Ficou na tua lista de tarefas de hoje.',
    criarProposta: 'Abre-a para ver o semáforo linha a linha: no painel da proposta continuo a ajudar-te.',
    substituirDescontinuados: 'A linha nova mantém a quantidade e o preço.',
    adicionarArtigos: 'Mantive o markup acima do objetivo da família.',
    ajustarPrecos: 'O semáforo e o markup total já estão atualizados.',
    criarVersao: 'A versão anterior fica intacta para comparar.',
    submeter: 'A proposta fica bloqueada até à decisão. Quando a Comercial aprovar, podes gerar o PDF.'
};

export function resultadoAcao(acao, r) {
    if (!r || !r.ok) {
        const mensagem = (r && r.mensagem) || 'O Revenue Cloud não respondeu.';
        return {
            ok: false,
            texto: `Não consegui fazer isto: ${mensagem}`,
            blocos: [],
            ligacoes: r && r.registoId ? [{ id: r.registoId, rotulo: ROTULO_REGISTO[r.registoTipo] || 'Abrir o registo', registoId: r.registoId }] : []
        };
    }
    const nome = r.registoNome ? ` ${r.registoNome}` : '';
    let texto;
    if (acao.id === 'criarProposta' || acao.id === 'criarVersao') {
        texto = `Criei a${nome}. ${FECHO[acao.id]}`;
    } else {
        texto = `${r.mensagem}. ${FECHO[acao.id] || ''}`.trim();
    }
    const detalhes = (r.detalhes || []).map((d, i) => ({ id: `d${i}`, titulo: d }));
    return {
        ok: true,
        texto,
        blocos: detalhes.length ? [lista(detalhes)] : [],
        ligacoes:
            r.registoId && r.registoTipo !== 'Task'
                ? [{ id: r.registoId, rotulo: ROTULO_REGISTO[r.registoTipo] || 'Abrir o registo', registoId: r.registoId }]
                : []
    };
}

export { euro, pct, numero };
