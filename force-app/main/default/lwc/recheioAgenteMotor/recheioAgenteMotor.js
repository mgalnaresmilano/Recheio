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
            'Sou o agente da proposta. Vigio a margem linha a linha contra a política da Comercial e guio-te, passo a passo, até à margem objetivo.',
        marcador: 'Pergunta-me pela margem ou pede-me uma alteração…',
        // Abre a conversa sozinho com a margem; daí em diante, cada resposta traz os próximos passos.
        inicio: 'margem',
        sugestoes: [
            { id: 'margem', texto: 'Como vai a margem?', icone: 'utility:chart' },
            { id: 'substituir', texto: 'Substitui os descontinuados', icone: 'utility:sync' },
            { id: 'limiar', texto: 'Corrige as linhas abaixo do limiar', icone: 'utility:warning' },
            { id: 'equivalentes', texto: 'Troca por equivalentes com mais margem', icone: 'utility:replace' },
            { id: 'reforcos', texto: 'Junta artigos que sobem a margem', icone: 'utility:add' },
            { id: 'submeter', texto: 'Envia para aprovação', icone: 'utility:approval' },
            { id: 'contrato', texto: 'Cria o contrato', icone: 'utility:contract' }
        ]
    }
};

/** Margem objetivo quando o contexto não a traz (a do Cash & Carry em RecheioAgenteContexto). */
const MARGEM_OBJETIVO_PADRAO = 22;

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
        ['contrato', /contrato|docusign|assinatura|assinar|\bclm\b/],
        ['submeter', /comercial|aprova|submet|envia/],
        ['substituir', /descontinu|substitu/],
        ['equivalentes', /equivalent|alternativ|marca propria|troca/],
        ['reforcos', /detergent|masterchef|higiene|adiciona|junta|acrescenta|venda cruzada|sobe|subir|aument/],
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

/** Junta a cada passo a explicação, com os dados reais, do que o agente encontrou nele. */
function detalhar(pasos, detalhes) {
    return pasos.map((p) => (detalhes[p.id] ? { ...p, detalhe: detalhes[p.id] } : p));
}

function somarDias(iso, dias) {
    const d = iso ? new Date(`${iso}T12:00:00`) : new Date();
    d.setDate(d.getDate() + dias);
    return d;
}

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Os n dias úteis a seguir a hoje, como os escolhe RecheioAgenteController.proximoDiaUtil. */
function diasUteis(iso, n) {
    const dias = [];
    const d = somarDias(iso, 0);
    while (dias.length < n) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() !== 0 && d.getDay() !== 6) {
            dias.push(`${DIAS_SEMANA[d.getDay()]} ${dataCurta(d)}`);
        }
    }
    return dias;
}

function r1(v) {
    return Math.round(Number(v) * 10) / 10;
}

function r2(v) {
    return Math.round(Number(v) * 100) / 100;
}

function soma(itens, valor) {
    return (itens || []).reduce((s, x) => s + (Number(valor(x)) || 0), 0);
}

/** «1,3 pontos»: diferença entre duas percentagens. */
function pontos(v) {
    const n = r1(v);
    return `${pct(n).replace(' %', '')} ${n === 1 ? 'ponto' : 'pontos'}`;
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
        const mg = margemDe(q);
        const obj = objetivoDe(q);
        const itens = [
            { id: 'mg', rotulo: `Margem · objetivo ${pct(obj, 0)}`, valor: pct(mg), tom: mg !== null && mg >= obj ? 'verde' : 'amarelo' },
            { id: 'vr', rotulo: 'Vermelho', valor: numero(q.nVermelho), tom: q.nVermelho ? 'vermelho' : 'verde' },
            { id: 'ap', rotulo: 'Aprovação', valor: estadoAprovacao(q), tom: q.aprovacao === 'Approved' ? 'verde' : q.requerAprovacao ? 'amarelo' : 'verde' }
        ];
        if (q.contratoId) {
            itens.push({ id: 'ct', rotulo: 'Contrato', valor: q.contratoNumero || 'Criado', tom: 'verde' });
        }
        return itens;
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
    let r;
    if (intencao.tipo === 'nao') {
        r = resposta('Combinado', [], 'Combinado, não mexo em nada. Diz-me se precisares de outra coisa.');
    } else {
        const guiao = GUIOES[modo] && GUIOES[modo][intencao.tipo];
        r = guiao ? guiao(ctx) : ajuda(modo);
    }
    if (modo === 'proposta') {
        r.seguintes = proximosPassos(ctx, intencao.tipo);
    }
    return r;
}

function ajuda(modo) {
    const lista_ = MODOS[modo].sugestoes.map((s) => `• ${s.texto}`).join('\n');
    return resposta('Posso ajudar com isto', [], `Ainda não sei fazer isso. Posso ajudar-te com:\n${lista_}`);
}

// --- Território ---------------------------------------------------------------------------

function sinaisDeRisco(t) {
    const vs = t.visitas;
    const sinais = [plural(t.emRisco, 'cliente em risco', 'clientes em risco')];
    const queda = vs.filter((v) => Number(v.variacao) < 0).sort((a, b) => a.variacao - b.variacao)[0];
    const parado = vs.filter((v) => Number(v.diasSemComprar) > 0).sort((a, b) => b.diasSemComprar - a.diasSemComprar)[0];
    if (queda) {
        const semCompras = parado === queda ? `, sem compras há ${parado.diasSemComprar} dias` : '';
        sinais.push(`maior queda: ${queda.conta} (${pctSinal(queda.variacao)}${semCompras})`);
    }
    if (parado && parado !== queda) {
        sinais.push(`${parado.conta} sem compras há ${parado.diasSemComprar} dias`);
    }
    return sinais.join(' · ');
}

function territorioVisitas(ctx) {
    const t = ctx.territorio;
    const vs = t.visitas;
    const pendentes = vs.filter((v) => !v.agendada);
    const agendadas = vs.filter((v) => v.agendada);
    const semProposta = t.cardex.filter((c) => c.semProposta);
    const pasos = detalhar(
        [
            passo('carteira', 'Ler a carteira de clientes do território', 'crm'),
            passo('vendas', 'Cruzar faturação, variação e última compra', 'crm', 900),
            passo('cardex', 'Ver os Cardex a expirar e as renovações abertas', 'contrato'),
            passo('agenda', 'Ver a agenda e as visitas já marcadas', 'atividades'),
            passo('prioridade', 'Ordenar por risco e valor', 'crm', 600)
        ],
        {
            carteira: `${plural(t.clientes, 'cliente', 'clientes')} · ${euroCurto(t.faturacao)} faturados nos últimos 12 meses`,
            vendas: sinaisDeRisco(t),
            cardex: `${plural(t.cardex.length, 'Cardex termina', 'Cardex terminam')} nos próximos 60 dias · ${numero(semProposta.length)} sem proposta`,
            agenda: `${plural(t.agenda.length, 'compromisso hoje', 'compromissos hoje')} · ${plural(agendadas.length, 'cliente prioritário já tem', 'clientes prioritários já têm')} visita marcada`,
            prioridade: vs.length
                ? `Topo da lista: ${enumerar(vs.slice(0, 3).map((v) => v.conta))}`
                : 'Nenhum cliente com sinais de risco esta semana'
        }
    );
    const raciocinio = [
        'Pedido: os clientes que precisam de visita esta semana, por ordem de prioridade.',
        'Critério: risco de perda (compras em queda ou paradas), Cardex a vencer sem proposta e visitas já marcadas.'
    ];
    if (!vs.length) {
        return resposta('Carteira em dia', pasos, 'Esta semana não vejo clientes que precisem de visita urgente. A carteira está em dia.', { raciocinio });
    }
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
        const nomes = enumerar(aMarcar.map((v) => v.conta));
        acao = {
            id: 'agendarVisitas',
            parametros: { contaIds: aMarcar.map((v) => v.contaId) },
            confirmar: aMarcar.length === 1 ? 'Sim, agenda a visita' : `Sim, agenda as ${aMarcar.length} visitas`,
            titulo: 'A agendar as visitas',
            raciocinio: [
                `Pedido: agendar ${aMarcar.length === 1 ? 'a visita' : `as ${aMarcar.length} visitas`} a ${nomes}.`,
                'Regra: uma visita por dia útil, a começar no próximo dia útil, com o motivo de cada uma.'
            ],
            pasos: detalhar(
                [
                    passo('dias', 'Procurar os próximos dias úteis livres', 'atividades'),
                    passo('tarefas', 'Criar as tarefas de visita', 'atividades', 900, true)
                ],
                {
                    dias: enumerar(diasUteis(ctx.hoje, aMarcar.length)),
                    tarefas: `${plural(aMarcar.length, 'tarefa', 'tarefas')} de prioridade alta: ${nomes}`
                }
            )
        };
    }
    return resposta(`${plural(vs.length, 'visita prioritária', 'visitas prioritárias')}`, pasos, texto, {
        raciocinio,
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
    const limite = dataCurta(somarDias(ctx.hoje, 60));
    const total = cx.reduce((s, c) => s + (c.valorAnual || 0), 0);
    const semRenovacao = cx.filter((c) => !c.renovacaoId);
    const semProposta = cx.filter((c) => c.renovacaoId && c.semProposta);
    const pasos = detalhar(
        [
            passo('contratos', 'Ler os Cardex ativos do território', 'contrato'),
            passo('fim', 'Filtrar os que terminam nos próximos 60 dias', 'contrato', 600),
            passo('renovacoes', 'Ver as renovações e propostas abertas', 'crm'),
            passo('valor', 'Somar a faturação anual em jogo', 'crm', 500)
        ],
        {
            contratos: `Cardex vigentes dos ${plural(t.clientes, 'cliente', 'clientes')} da carteira`,
            fim: cx.length
                ? `${plural(cx.length, 'termina', 'terminam')} até ${limite} · o primeiro, ${cx[0].conta}, daqui a ${cx[0].dias} dias`
                : `Nenhum termina até ${limite}`,
            renovacoes: `${numero(cx.length - semRenovacao.length)} com renovação aberta · ${numero(semProposta.length)} sem proposta · ${numero(semRenovacao.length)} por abrir`,
            valor: `${euroCurto(total)} de faturação anual em jogo`
        }
    );
    const raciocinio = [
        `Pedido: os Cardex que terminam nos próximos 60 dias, até ${limite}.`,
        'Critério: dias até ao fim, faturação anual e se a renovação já tem proposta.'
    ];
    if (!cx.length) {
        return resposta('Sem Cardex a expirar', pasos, 'Nenhum Cardex termina nos próximos 60 dias.', { raciocinio });
    }
    let texto = `${plural(cx.length, 'Cardex termina', 'Cardex terminam')} nos próximos 60 dias, com ${euroCurto(total)} de faturação anual. O primeiro é ${cx[0].conta}, daqui a ${cx[0].dias} dias.`;
    if (semProposta.length) {
        const g = semProposta.sort((a, b) => (b.valorAnual || 0) - (a.valorAnual || 0))[0];
        texto += `\n\n${g.conta} já tem a renovação aberta, mas ainda sem proposta: vence em ${g.dias} dias e vale ${euroCurto(g.valorAnual)} por ano.`;
    }
    let acao;
    if (semRenovacao.length) {
        const nomes = enumerar(semRenovacao.map((c) => c.conta));
        texto += `\n\n${nomes} ainda não ${semRenovacao.length === 1 ? 'tem' : 'têm'} renovação aberta. Queres que as abra agora?`;
        acao = {
            id: 'criarRenovacoes',
            parametros: { contaIds: semRenovacao.map((c) => c.contaId) },
            confirmar: semRenovacao.length === 1 ? 'Sim, abre a renovação' : `Sim, abre as ${semRenovacao.length} renovações`,
            titulo: 'A abrir as renovações',
            raciocinio: [
                `Pedido: abrir a renovação de ${nomes}.`,
                'Regra: a renovação parte do Cardex vigente, com a lista de preços da loja e o fecho 10 dias antes do fim do Cardex.'
            ],
            pasos: detalhar(
                [
                    passo('ler', 'Ler o Cardex, o canal e a loja de cada cliente', 'contrato'),
                    passo('lista', 'Escolher a lista de preços da loja', 'precos', 600),
                    passo('criar', 'Criar as oportunidades de renovação', 'crm', 1000, true)
                ],
                {
                    ler: semRenovacao.map((c) => `${c.conta}: fim a ${dataCurta(c.fim)}, ${euroCurto(c.valorAnual)}/ano`).join(' · '),
                    lista: 'PVP Loja Alfragide · Novembro 2026',
                    criar: `${plural(semRenovacao.length, 'oportunidade', 'oportunidades')} em Identificação, com o valor dos últimos 12 meses`
                }
            )
        };
    }
    return resposta(`${plural(cx.length, 'Cardex a expirar', 'Cardex a expirar')}`, pasos, texto, {
        raciocinio,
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
    const total = fs.reduce((s, f) => s + (f.impacto || 0), 0);
    const f0 = fs[0];
    const propostas = fs.filter((f) => f.tipo !== 'Cliente');
    const linhas = propostas.reduce((s, f) => s + (f.linhas || 0), 0);
    const pasos = detalhar(
        [
            passo('abertas', 'Ler as propostas e renovações abertas', 'crm'),
            passo('custos', 'Recalcular o markup com o custo de hoje', 'custos', 1000),
            passo('limiares', 'Comparar com os limiares da Comercial', 'limiares', 800),
            passo('impacto', 'Somar o impacto anual', 'crm', 500)
        ],
        {
            abertas: `Propostas e renovações abertas dos ${plural(t.clientes, 'cliente', 'clientes')} da carteira`,
            custos: linhas
                ? `Com o custo de hoje, ${plural(linhas, 'linha fica', 'linhas ficam')} abaixo do limiar em ${plural(propostas.length, 'proposta ou renovação', 'propostas e renovações')}`
                : 'Com o custo de hoje, nenhuma linha fica abaixo do limiar',
            limiares: f0 ? `Maior desvio: ${f0.conta}, markup ${pct(f0.markup)} contra o objetivo de ${pct(f0.objetivo)}` : 'Todas dentro dos limiares',
            impacto: `${euroInteiro(total)} de margem por ano em ${plural(fs.length, 'sítio', 'sítios')}`
        }
    );
    const raciocinio = [
        'Pedido: onde a margem da carteira fica abaixo dos limiares da Comercial.',
        'Critério: markup com o custo de hoje contra o objetivo do canal, pesado pelo volume anual.'
    ];
    if (!fs.length) {
        return resposta('Margem protegida', pasos, 'Não encontrei fugas de margem: as propostas abertas estão dentro dos limiares.', { raciocinio });
    }
    let texto = `Estás a deixar cerca de ${euroInteiro(total)} de margem por ano em ${plural(fs.length, 'sítio', 'sítios')}. A maior fuga é a ${f0.titulo}: ${inicialMinuscula(f0.detalhe)}.`;
    const cardex = fs.find((f) => f.tipo === 'Cardex');
    if (cardex) {
        texto += `\n\nA mais urgente é a ${cardex.titulo}: ainda não tem proposta e, se renovar ao mesmo preço, ${inicialMinuscula(cardex.detalhe)} · ${euroInteiro(cardex.impacto)} por ano. Convém prepará-la antes da reunião.`;
    }
    return resposta('Onde se perde margem', pasos, texto, {
        raciocinio,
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
    const chave = t.agenda
        .map((a) => ({ a, c: t.cardex.find((c) => c.contaId === a.contaId && c.semProposta) }))
        .find((x) => x.c);
    const pasos = detalhar(
        [
            passo('agenda', 'Ler a agenda de hoje', 'atividades'),
            passo('carteira', 'Ler os indicadores da carteira', 'crm'),
            passo('cardex', 'Ver os Cardex a expirar', 'contrato', 600)
        ],
        {
            agenda: t.agenda.length
                ? `${plural(t.agenda.length, 'compromisso', 'compromissos')}: ${enumerar(t.agenda.map((a) => hora(a.inicio)))}`
                : 'Sem compromissos marcados para hoje',
            carteira: `${plural(t.clientes, 'cliente', 'clientes')} · ${numero(t.emRisco)} em risco · ${euroCurto(t.faturacao)} em 12 meses`,
            cardex: chave
                ? `${plural(t.cardex.length, 'Cardex a expirar', 'Cardex a expirar')} · ${chave.c.conta} vence em ${chave.c.dias} dias, sem proposta`
                : `${plural(t.cardex.length, 'Cardex a expirar', 'Cardex a expirar')} nos próximos 60 dias`
        }
    );
    const raciocinio = [
        `Pedido: o resumo do teu dia, ${dataCurta(ctx.hoje)}.`,
        'Critério: o que tens marcado hoje e o que, na carteira, não pode esperar.'
    ];
    let texto = t.agenda.length
        ? `Hoje tens ${plural(t.agenda.length, 'compromisso', 'compromissos')}: ${enumerar(t.agenda.map((a) => `${hora(a.inicio)} ${a.conta || a.assunto}`))}.`
        : 'Hoje não tens compromissos na agenda.';
    if (chave) {
        texto += `\n\nA reunião das ${hora(chave.a.inicio)} com ${chave.c.conta} é a mais importante: o Cardex vence em ${chave.c.dias} dias e a renovação ainda não tem proposta. Abre a renovação e eu preparo-a contigo.`;
    }
    texto += `\n\nNa carteira: ${plural(t.emRisco, 'cliente em risco', 'clientes em risco')}, ${plural(t.cardex.length, 'Cardex', 'Cardex')} a expirar e ${euroInteiro(t.margemEmRisco)} de margem em risco por ano.`;
    return resposta('O teu dia', pasos, texto, {
        raciocinio,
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
        texto += `\n\n${risco.length === p.artigos.length ? 'Todos já estão' : enumerar(risco.map((l) => curto(l.artigo))) + (risco.length === 1 ? ' já está' : ' já estão')} abaixo do limiar com o custo de hoje, por isso baixar o preço sai caro. Sugiro manter o preço do Cardex e justificar estas linhas no pedido de aprovação à Comercial.`;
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
    return resposta('Proposta bloqueada', [], `A ${q.nome} ${estado}, por isso já não a altero.${q.aprovacao === 'Approved' ? fraseContrato(q) : ''}`);
}

function linhasFora(q) {
    return q.linhas.filter((l) => l.semaforo && l.semaforo !== 'Verde').sort((a, b) => (a.markup || 0) - (b.markup || 0));
}

/** Margem sobre o preço de venda, em %, como o campo Margem do Quote. */
function margemDe(q) {
    if (q.margem !== undefined && q.margem !== null) {
        return Number(q.margem);
    }
    return q.total > 0 && q.custo > 0 ? r1(((q.total - q.custo) / q.total) * 100) : null;
}

function objetivoDe(q) {
    return Number(q.margemObjetivo) || MARGEM_OBJETIVO_PADRAO;
}

/** Margem da proposta, em %, se ganhar «ganho» € de margem e «venda» € de total. */
function margemCom(q, ganho, venda) {
    const total = (q.total || 0) + venda;
    return total > 0 ? (((q.total || 0) - (q.custo || 0) + ganho) / total) * 100 : null;
}

function margemEuro(a) {
    return ((a.preco || 0) - (a.custo || 0)) * (a.quantidade || 0);
}

function tomMargem(mg, obj) {
    return mg !== null && mg >= obj ? 'verde' : 'amarelo';
}

/** Porque é que a proposta ainda precisa da Comercial. */
function excecoes(q) {
    if (q.nVermelho) {
        return `ainda há ${plural(q.nVermelho, 'linha', 'linhas')} em vermelho`;
    }
    return `há ${plural(q.nDescontoAcima, 'linha', 'linhas')} com desconto acima do limite`;
}

/** Frase sobre a margem face ao objetivo e o que falta fazer, para abrir ou fechar um passo. */
function fraseObjetivo(q, mg, obj, haMelhorias) {
    if (mg !== null && mg >= obj) {
        const fim = q.requerAprovacao
            ? ` Como ${excecoes(q)}, precisa da aprovação da Comercial. Queres enviá-la?`
            : ' Está toda dentro da política: não precisa de aprovação.';
        return `, acima do objetivo de ${pct(obj, 0)}.${fim}`;
    }
    const resto = haMelhorias
        ? ' Escolhe abaixo o próximo passo: em cada um mostro a margem com que ficas.'
        : ' Já não vejo por onde subir sem mexer nos preços em negociação: podes enviá-la à Comercial com a justificação.';
    return `: faltam ${pontos(obj - mg)} para o objetivo de ${pct(obj, 0)}.${resto}`;
}

function propostaMargem(ctx) {
    const q = ctx.proposta;
    const mg = margemDe(q);
    const obj = objetivoDe(q);
    const fora = linhasFora(q);
    const pasos = detalhar(
        [
            passo('linhas', 'Ler as linhas da proposta', 'transacao'),
            passo('custos', 'Ler os custos de hoje', 'custos', 800),
            passo('limiares', 'Aplicar os limiares por família', 'limiares', 800),
            passo('objetivo', 'Comparar com a margem objetivo do canal', 'limiares', 600),
            passo('aprovacao', 'Ver o estado da aprovação', 'aprovacao', 500)
        ],
        {
            linhas: `${plural(q.linhas.length, 'linha', 'linhas')} · ${euro(q.total)}`,
            custos: `Custo total ${euro(q.custo)} · margem ${pct(mg)} · markup ${pct(q.markup)}`,
            limiares: `${numero(q.nVerde)} em verde, ${numero(q.nAmarelo)} em amarelo e ${numero(q.nVermelho)} em vermelho`,
            objetivo: `Objetivo ${q.canal ? `do ${q.canal}` : 'do canal'}: ${pct(obj, 0)} de margem`,
            aprovacao: estadoAprovacao(q)
        }
    );
    let texto = `A ${q.nome} tem ${plural(q.linhas.length, 'linha', 'linhas')} e ${euro(q.total)}. A margem está em ${pct(mg)} (markup de ${pct(q.markup)})`;
    if (q.aprovacao === 'Pending' || q.aprovacao === 'Approved') {
        texto += `, para um objetivo de ${pct(obj, 0)}.`;
        texto += q.aprovacao === 'Pending' ? '\n\nEstá à espera da aprovação da Comercial.' : `\n\nA Comercial já aprovou esta versão.${fraseContrato(q)}`;
    } else if (!q.editavel) {
        texto += `, para um objetivo de ${pct(obj, 0)}.\n\nA ${q.nome} está em ${q.estado}: já não a altero.`;
    } else {
        if (mg !== null && mg < obj) {
            const falta = (obj / 100) * q.total - (q.total - q.custo);
            texto += `, abaixo do objetivo de ${pct(obj, 0)} ${q.canal ? `do ${q.canal}` : 'do canal'}: faltam ${pontos(obj - mg)}, cerca de ${euroInteiro(falta)} de margem por ano.`;
        } else {
            texto += `, acima do objetivo de ${pct(obj, 0)}.`;
        }
        texto += ` Tem ${numero(q.nVerde)} linhas em verde, ${numero(q.nAmarelo)} em amarelo e ${numero(q.nVermelho)} em vermelho`;
        texto += fora.length ? `; as piores são ${enumerar(fora.slice(0, 3).map((l) => `${curto(l.artigo)} (${pct(l.markup)})`))}.` : '.';
        if (mg !== null && mg < obj) {
            texto += melhorias(q).length
                ? '\n\nVamos subi-la passo a passo: escolhe abaixo por onde começamos. Em cada passo mostro a margem com que ficas.'
                : '\n\nJá não vejo por onde subir sem mexer nos preços em negociação: podes enviá-la à Comercial com a justificação.';
        } else if (q.requerAprovacao) {
            texto += `\n\nComo ${excecoes(q)}, precisa da aprovação da Comercial. Queres enviá-la?`;
        } else {
            texto += `\n\nEstá toda dentro da política: não precisa de aprovação.${fraseContrato(q)}`;
        }
    }
    return resposta('Margem da proposta', pasos, texto, {
        ligacoes: ligacaoContrato(q),
        blocos: [
            kpis([
                { id: 'mg', rotulo: 'Margem', valor: pct(mg), tom: tomMargem(mg, obj) },
                { id: 'ob', rotulo: 'Objetivo', valor: pct(obj, 0) },
                { id: 'mk', rotulo: 'Markup', valor: pct(q.markup) },
                { id: 'vr', rotulo: 'Vermelho', valor: numero(q.nVermelho), tom: q.nVermelho ? 'vermelho' : 'verde' }
            ]),
            tabela(
                [{ rotulo: 'Artigo' }, { rotulo: 'Preço', num: true }, { rotulo: 'Custo', num: true }, { rotulo: 'Markup', num: true }],
                fora.slice(0, 5).map((l) => ({
                    id: l.id,
                    celulas: [celula(l.artigo), celula(euro(l.liquido), undefined, true), celula(euro(l.custo), undefined, true), celula(pct(l.markup), tomSemaforo(l.semaforo), true)]
                }))
            )
        ]
    });
}

/**
 * Os passos que ainda sobem a margem desta proposta, do que mais a sobe para o que menos, com a
 * margem com que fica depois de cada um. Os descontinuados vêm primeiro: não se podem vender.
 */
function melhorias(q) {
    if (!q.editavel) {
        return [];
    }
    const out = [];
    const plano = planoLimiar(q);
    if (plano.ajustar.length) {
        const nova = margemCom(q, plano.ganho, plano.ganho);
        out.push({ id: 'limiar', nova, detalhe: `${plural(plano.ajustar.length, 'linha', 'linhas')} · margem → ${pct(nova)}` });
    }
    const eq = q.equivalentes || [];
    if (eq.length) {
        const nova = margemCom(q, soma(eq, (e) => e.ganho), soma(eq, (e) => e.variacao));
        out.push({ id: 'equivalentes', nova, detalhe: `${plural(eq.length, 'artigo', 'artigos')} · margem → ${pct(nova)}` });
    }
    const rf = opcoesReforco(q);
    if (rf.length) {
        out.push({ id: 'reforcos', nova: rf[0].nova, detalhe: `${plural(rf.length, 'opção', 'opções')} · margem até ${pct(rf[0].nova)}` });
    }
    out.sort((a, b) => b.nova - a.nova);
    if ((q.descontinuados || []).length) {
        out.unshift({ id: 'substituir', detalhe: `${plural(q.descontinuados.length, 'artigo', 'artigos')} fora do catálogo` });
    }
    return out;
}

/**
 * Os próximos passos que o agente propõe debaixo da resposta: o caminho até à margem objetivo,
 * quando lá chega (ou já não há por onde subir) o envio para aprovação e, depois de aprovada, só o
 * contrato. O primeiro é o recomendado.
 */
export function proximosPassos(ctx, atual) {
    const q = ctx && ctx.proposta;
    if (!q) {
        return [];
    }
    const passos = [];
    const contrato = motivoSemContrato(q) ? null : { id: 'contrato', detalhe: `${plural(q.linhas.length, 'artigo', 'artigos')} · ${euroCurto(q.total)}/ano` };
    if (q.editavel) {
        const mg = margemDe(q);
        const obj = objetivoDe(q);
        const atingido = mg !== null && mg >= obj;
        const caminho = melhorias(q);
        if (q.requerAprovacao && (atingido || !caminho.length)) {
            passos.push({ id: 'submeter', detalhe: atingido ? `Margem ${pct(mg)} · objetivo ${pct(obj, 0)}` : 'Com a justificação das exceções' });
        } else if (contrato && (atingido || !caminho.length)) {
            passos.push(contrato);
        }
        passos.push(...caminho);
    } else if (contrato) {
        passos.push(contrato);
    }
    return passos
        .filter((p) => p.id !== atual)
        .map((p, i) => {
            const s = MODOS.proposta.sugestoes.find((x) => x.id === p.id);
            return { ...p, texto: s.texto, icone: s.icone, recomendado: i === 0 };
        });
}

const MUDAM_LINHAS = new Set(['substituirDescontinuados', 'adicionarArtigos', 'trocarEquivalentes', 'ajustarPrecos']);

/** Depois de uma ação na proposta: como fica a margem face ao objetivo e os próximos passos. */
export function seguimento(acao, antes, depois, modo) {
    if (modo !== 'proposta' || !depois || !depois.proposta) {
        return { texto: '', blocos: [], seguintes: [] };
    }
    const seguintes = proximosPassos(depois);
    if (!MUDAM_LINHAS.has(acao.id)) {
        return { texto: '', blocos: [], seguintes };
    }
    const q = depois.proposta;
    const m0 = antes && antes.proposta ? margemDe(antes.proposta) : null;
    const m1 = margemDe(q);
    const obj = objetivoDe(q);
    const mudou = m0 !== null && m1 !== null && r1(m0) !== r1(m1);
    const inicio = mudou ? `A margem ${m1 > m0 ? 'sobe' : 'desce'} de ${pct(m0)} para ${pct(m1)}` : `A margem fica em ${pct(m1)}`;
    return {
        texto: `${inicio}${fraseObjetivo(q, m1, obj, melhorias(q).length > 0)}`,
        blocos: [
            kpis([
                { id: 'mg', rotulo: 'Margem', valor: pct(m1), tom: tomMargem(m1, obj) },
                { id: 'ob', rotulo: 'Objetivo', valor: pct(obj, 0) },
                { id: 'vr', rotulo: 'Vermelho', valor: numero(q.nVermelho), tom: q.nVermelho ? 'vermelho' : 'verde' },
                { id: 'tt', rotulo: 'Total', valor: euroCurto(q.total) }
            ])
        ],
        seguintes
    };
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

function propostaEquivalentes(ctx) {
    const q = ctx.proposta;
    if (!q.editavel) {
        return bloqueada(q);
    }
    const eq = q.equivalentes || [];
    const mg = margemDe(q);
    const plano = planoLimiar(q);
    const pasos = detalhar(
        [
            passo('linhas', 'Ler as linhas fora do limiar', 'transacao'),
            passo('catalogo', 'Procurar o mesmo artigo noutra marca', 'catalogo', 800),
            passo('qualificacao', 'Filtrar disponibilidade e bloqueios em Lisboa', 'catalogo', 600),
            passo('preco', 'Preço sobre o PVP da loja e custo de hoje', 'precos', 700),
            passo('limiares', 'Validar o markup com os limiares', 'limiares', 600)
        ],
        {
            linhas:
                `${plural(plano.fora.length - plano.negociar.length, 'linha', 'linhas')} em amarelo ou vermelho` +
                (plano.negociar.length ? ` · ${plural(plano.negociar.length, 'em negociação fica', 'em negociação ficam')} de fora` : ''),
            catalogo: eq.length ? enumerar(eq.map((e) => e.equivalente.nome)) : 'Nenhum artigo do mesmo tipo com mais margem'
        }
    );
    if (!eq.length) {
        return resposta(
            'Sem equivalentes',
            pasos,
            'Não encontrei no catálogo artigos do mesmo tipo, com mais margem e sem subir o preço ao cliente, para as linhas fora do limiar.'
        );
    }
    const ganho = soma(eq, (e) => e.ganho);
    const variacao = soma(eq, (e) => e.variacao);
    const e0 = eq[0];
    const quais =
        eq.length === 1
            ? `${e0.artigo} (markup ${pct(e0.markup)}) tem um equivalente com mais margem: ${e0.equivalente.nome}`
            : `${plural(eq.length, 'linha tem', 'linhas têm')} um equivalente com mais margem: ${enumerar(eq.map((e) => `${curto(e.artigo)} → ${e.equivalente.nome}`))}`;
    const poupa = variacao < 0 ? `: o cliente poupa ${euroInteiro(-variacao)} por ano e` : ' e';
    const texto = `${quais}. Mantenho a quantidade e ponho o preço sobre o PVP da loja${poupa} a margem sobe ${euroInteiro(ganho)}.\n\nA margem da proposta passa de ${pct(mg)} para ${pct(margemCom(q, ganho, variacao))}. Troco?`;
    return resposta(`${plural(eq.length, 'equivalente', 'equivalentes')} com mais margem`, pasos, texto, {
        blocos: [
            tabela(
                [{ rotulo: 'Sai' }, { rotulo: 'Entra' }, { rotulo: 'Preço', num: true }, { rotulo: 'Markup', num: true }],
                eq.map((e) => ({
                    id: e.linhaId,
                    celulas: [
                        celula(e.artigo),
                        celula(e.equivalente.nome),
                        celula(`${euro(e.preco)} → ${euro(e.equivalente.preco)}`, undefined, true),
                        celula(`${pct(e.markup)} → ${pct(e.equivalente.markup)}`, 'verde', true)
                    ]
                }))
            )
        ],
        acao: {
            id: 'trocarEquivalentes',
            parametros: { linhas: eq.map((e) => e.linhaId) },
            confirmar: eq.length === 1 ? 'Sim, troca' : `Sim, troca as ${eq.length}`,
            titulo: 'A trocar por equivalentes',
            pasos: [
                passo('preparar', 'Preparar as linhas com a mesma quantidade', 'catalogo', 600),
                passo('proposta', 'Atualizar a proposta', 'transacao', 1300, true),
                passo('semaforo', 'Recalcular o semáforo e a margem', 'limiares', 600)
            ]
        }
    });
}

/** Porque é que cada família faz sentido num grupo de restaurantes. */
const SENTIDO_FAMILIA = {
    'Detergentes e higiene': 'Gama profissional Masterchef para a cozinha e a sala, que o grupo não compra na Recheio.',
    Descartáveis: 'Embalagens de take-away e cafetaria Masterchef, a família com mais margem do sortido.',
    Garrafeira: 'Vinhos para a carta dos restaurantes.',
    'Talho e charcutaria': 'Enchidos e fumados para petiscos e grelhados.',
    Mercearia: 'Petiscos e especiarias para a cozinha.',
    Congelados: 'Salgados e pratos prontos para a carta.',
    Peixaria: 'Marisco e peixe para os pratos do dia.',
    'Laticínios e ovos': 'Queijos profissionais para a cozinha.',
    Bebidas: 'Bebidas para a sala.',
    'Frutas e legumes': 'Frescos para a cozinha.'
};

/** Os artigos que sobem a margem, agrupados por família: cada família é uma opção, a que mais sobe primeiro. */
function opcoesReforco(q, max = 3) {
    const familias = new Map();
    for (const a of q.reforcos || []) {
        familias.set(a.familia, [...(familias.get(a.familia) || []), a]);
    }
    return [...familias.entries()]
        .map(([familia, artigos]) => {
            const itens = [...artigos].sort((x, y) => margemEuro(y) - margemEuro(x)).slice(0, 3);
            const venda = soma(itens, (a) => a.total);
            const ganho = soma(itens, margemEuro);
            return { familia, itens, venda, ganho, nova: margemCom(q, ganho, venda) };
        })
        .sort((a, b) => b.nova - a.nova)
        .slice(0, max);
}

function cartaoReforco(o, i, mg) {
    return {
        clave: `reforco-${i}`,
        titulo: o.familia,
        recomendada: i === 0,
        descricao: SENTIDO_FAMILIA[o.familia] || `${plural(o.itens.length, 'artigo', 'artigos')} com margem acima da proposta.`,
        linhas: o.itens.map((a) => ({
            id: a.sku,
            artigo: a.nome,
            detalhe: `${numero(a.quantidade)} × ${euro(a.preco)} · margem ${pct(a.margem)}`
        })),
        cifras: [
            { id: 'ganho', texto: `+${euroInteiro(o.ganho)} de margem/ano`, tom: 'ganho' },
            { id: 'margem', texto: `Margem ${pct(mg)} → ${pct(o.nova)}`, tom: 'neutro' }
        ],
        acao: {
            id: 'adicionarArtigos',
            parametros: { artigos: o.itens.map((a) => ({ sku: a.sku, quantidade: a.quantidade, preco: a.preco })) },
            confirmar: i === 0 ? 'Sim, junta esta' : 'Juntar esta',
            titulo: `A juntar ${inicialMinuscula(o.familia)}`,
            pasos: [
                passo('linhas', 'Preparar as linhas com preço e quantidade', 'precos', 600),
                passo('proposta', 'Acrescentar à proposta', 'transacao', 1300, true),
                passo('semaforo', 'Recalcular a margem e o semáforo', 'limiares', 600)
            ]
        }
    };
}

function propostaReforcos(ctx) {
    const q = ctx.proposta;
    if (!q.editavel) {
        return bloqueada(q);
    }
    const n = q.restaurantes || 1;
    const mg = margemDe(q);
    const opcoes = opcoesReforco(q);
    const pasos = detalhar(
        [
            passo('familias', 'Ver o que o grupo já tem na proposta', 'transacao'),
            passo('catalogo', 'Procurar artigos com margem acima da proposta', 'catalogo', 800),
            passo('qualificacao', 'Filtrar disponibilidade e bloqueios em Lisboa', 'catalogo', 600),
            passo('consumo', `Estimar o consumo anual de ${plural(n, 'restaurante', 'restaurantes')}`, 'crm', 600),
            passo('preco', 'Preço sobre o PVP da loja e custo de hoje', 'precos', 700),
            passo('simular', 'Simular a margem da proposta com cada opção', 'limiares', 700)
        ],
        {
            familias: `${plural(new Set(q.linhas.map((l) => l.familia)).size, 'família', 'famílias')} na proposta`,
            catalogo: `${plural((q.reforcos || []).length, 'artigo', 'artigos')} com margem acima de ${pct(mg)}`,
            simular: opcoes.length ? `Melhor opção: ${opcoes[0].familia} (${pct(mg)} → ${pct(opcoes[0].nova)})` : undefined
        }
    );
    if (!opcoes.length) {
        return resposta('Sem sugestões', pasos, `Não encontrei no catálogo artigos fora da proposta com margem acima dos ${pct(mg)} atuais.`);
    }
    const texto = `Preparei ${plural(opcoes.length, 'opção', 'opções')} com artigos que ainda não estão na proposta, todos com margem acima dos ${pct(mg)} atuais e com o consumo anual de ${plural(n, 'restaurante', 'restaurantes')}. Como são novos para o cliente, entram só com um desconto de boas-vindas, até 3 % sobre o PVP. A que mais sobe a margem é «${opcoes[0].familia}»: ${pct(mg)} → ${pct(opcoes[0].nova)}.\n\nEscolhe a que faz sentido para o cliente e eu junto-a à proposta.`;
    return resposta('Artigos que sobem a margem', pasos, texto, { opcoes: opcoes.map((o, i) => cartaoReforco(o, i, mg)) });
}

function chavesPedido(q) {
    return new Set(((q.pedido && q.pedido.linhas) || []).map((l) => l.id));
}

/**
 * Linhas fora do limiar e o que se pode fazer com cada uma: subir ao mínimo (ou ao objetivo, nas
 * amarelas) sem passar o PVP, nada (já ao PVP) ou esperar pela negociação com o cliente.
 */
function planoLimiar(q) {
    const fora = linhasFora(q);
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
    const ganho = soma(ajustar, (a) => (a.novo - a.l.liquido) * (a.l.quantidade || 0));
    return { fora, negociacao, ajustar, semPvp, negociar, ganho };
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
    const { fora, negociacao, ajustar, semPvp, negociar, ganho } = planoLimiar(q);
    if (!fora.length) {
        return resposta('Tudo dentro do limiar', pasos, 'Todas as linhas estão em verde: nada a corrigir.');
    }
    const nV = fora.filter((l) => l.semaforo === 'Vermelho').length;
    const nA = fora.length - nV;
    let texto = `${plural(fora.length, 'linha está', 'linhas estão')} abaixo do limiar: ${numero(nV)} em vermelho e ${numero(nA)} em amarelo.`;
    if (ajustar.length) {
        texto += `\n\nPosso corrigir ${plural(ajustar.length, 'linha', 'linhas')} já, subindo ao preço mínimo (ou ao objetivo, nas amarelas) sem passar o PVP da loja: +${euroInteiro(ganho)} de margem, que passa de ${pct(margemDe(q))} para ${pct(margemCom(q, ganho, ganho))}.`;
        const pvp = ajustar.filter((a) => a.ateAoPvp);
        if (pvp.length) {
            texto += ` ${enumerar(pvp.map((a) => curto(a.l.artigo)))} só ${pvp.length === 1 ? 'sobe' : 'sobem'} até ao PVP e ${pvp.length === 1 ? 'continua' : 'continuam'} abaixo do mínimo.`;
        }
    }
    if (semPvp.length) {
        texto += `\n\n${enumerar(semPvp.map((l) => `${curto(l.artigo)} (${pct(l.markup)})`))} não ${semPvp.length === 1 ? 'tem' : 'têm'} por onde subir: já ${semPvp.length === 1 ? 'está' : 'estão'} ao PVP da loja e o custo subiu acima do mínimo. É um tema para falar com Compras.`;
    }
    if (negociar.length) {
        const quem = q.pedido ? `a ${primeiroNome(q.pedido.de)}` : 'o cliente';
        texto += `\n\nNão mexo em ${enumerar(negociar.map((l) => curto(l.artigo)))}: ${negociar.length === 1 ? 'está' : 'estão'} em negociação com ${quem}.`;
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
        texto += `\n\nA ${q.nome} já não é editável, por isso não aplico estes ajustes.`;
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

function razaoVermelho(l, negociacao, q) {
    if (negociacao.has(l.id)) {
        const quem = q.pedido ? primeiroNome(q.pedido.de) : 'o cliente';
        return `em negociação, pedido de ${quem} (concorrência)`;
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
        return resposta('Aprovada', [], `A Comercial já aprovou a ${q.nome}.${fraseContrato(q)}`, { ligacoes: ligacaoContrato(q) });
    }
    if (!q.requerAprovacao) {
        return resposta('Não requer aprovação', [], `A ${q.nome} está toda dentro dos limiares: não precisa de aprovação da Comercial.${fraseContrato(q)}`, {
            ligacoes: ligacaoContrato(q)
        });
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
    const mg = margemDe(q);
    const obj = objetivoDe(q);
    const linhas = [
        `${titulo}${conta}${q.restaurantes ? ` (${plural(q.restaurantes, 'restaurante', 'restaurantes')})` : ''}.`,
        `${q.linhas.length} linhas · ${euro(q.total)} · margem ${pct(mg)} (objetivo ${pct(obj, 0)}) · markup total ${pct(q.markup)}.`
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
    const novos = q.linhas.filter((l) => !l.precoCardex);
    if (novos.length) {
        const venda = soma(novos, (l) => l.total);
        const custo = soma(novos, (l) => (l.custo || 0) * (l.quantidade || 0));
        linhas.push(`Novos face ao Cardex: ${plural(novos.length, 'artigo', 'artigos')} (+${euro(venda)}), com margem de ${pct(venda ? ((venda - custo) / venda) * 100 : null)}.`);
    }
    let pedido = 'Peço aprovação para manter estas condições.';
    if (mg !== null) {
        pedido = `${mg >= obj ? 'A margem está no objetivo.' : `A margem fica ${pontos(obj - mg)} abaixo do objetivo.`} ${pedido}`;
    }
    linhas.push(pedido);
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

/**
 * Porque a proposta ainda não dá origem a um contrato, ou nulo se dá. O motivo vem de
 * RecheioContratoService.bloqueio; sem ele, aplicam-se as mesmas regras de aprovação.
 */
function motivoSemContrato(q) {
    if (q.contratoId) {
        return q.contratoNumero ? `A proposta já tem o contrato ${q.contratoNumero}.` : 'A proposta já tem contrato.';
    }
    if (q.bloqueioContrato) {
        return q.bloqueioContrato;
    }
    if (q.aprovacao === 'Rejected') {
        return 'A proposta foi recusada.';
    }
    if (q.aprovacao === 'Pending') {
        return 'A proposta aguarda a aprovação da Comercial.';
    }
    if (q.requerAprovacao && q.aprovacao !== 'Approved') {
        return 'A proposta precisa da aprovação da Comercial antes do contrato.';
    }
    return (q.linhas || []).length ? null : 'A proposta não tem artigos.';
}

function fraseContrato(q) {
    if (q.contratoId) {
        return ` O contrato ${q.contratoNumero || q.contratoNome} já foi criado a partir dela.`;
    }
    return motivoSemContrato(q) ? '' : ' Já podes criar o contrato Cardex: pede-me «Cria o contrato».';
}

function ligacaoContrato(q) {
    return q.contratoId ? [{ id: q.contratoId, rotulo: 'Abrir o contrato', registoId: q.contratoId }] : [];
}

function propostaContrato(ctx) {
    const q = ctx.proposta;
    if (q.contratoId) {
        return resposta(
            'Contrato criado',
            [],
            `A ${q.nome} já deu origem ao contrato ${q.contratoNumero || q.contratoNome}. No painel do contrato tens o ciclo CLM, o documento com a marca Recheio e a assinatura por DocuSign.`,
            { ligacoes: ligacaoContrato(q) }
        );
    }
    const motivo = motivoSemContrato(q);
    if (motivo) {
        let texto = `Ainda não posso criar o contrato: ${inicialMinuscula(motivo)}`;
        if (q.editavel && q.requerAprovacao && !q.aprovacao) {
            texto += ' Quando a margem estiver pronta, envio-a à Comercial: pede-me «Envia para aprovação».';
        } else if (/vers[aã]o mais recente/i.test(motivo)) {
            texto += ' O contrato cria-se a partir da última versão.';
        }
        return resposta('Ainda sem contrato', [], texto);
    }
    const mg = margemDe(q);
    const n = q.linhas.length;
    const aprovada = q.aprovacao === 'Approved';
    const pasos = detalhar(
        [
            passo('aprovacao', 'Confirmar a aprovação da proposta', 'aprovacao', 500),
            passo('linhas', 'Ler os artigos e os preços líquidos', 'transacao'),
            passo('clausulas', 'Escolher as cláusulas comerciais da biblioteca CLM', 'contrato', 800),
            passo('modelo', 'Preparar o modelo Microsoft 365 da Recheio', 'contrato', 600)
        ],
        {
            aprovacao: aprovada ? 'Aprovada pela Comercial' : 'Dentro da política de margens: não precisa de aprovação',
            linhas: `${plural(n, 'artigo', 'artigos')} · ${euro(q.total)} por ano · margem ${pct(mg)}`,
            clausulas: q.clausulas
                ? `${plural(q.clausulas, 'cláusula ativa', 'cláusulas ativas')}, com os valores deste contrato`
                : 'Cláusulas ativas da biblioteca, com os valores deste contrato',
            modelo: 'Documento Word e PDF para o cliente assinar por DocuSign'
        }
    );
    const clausulas = q.clausulas ? `as ${plural(q.clausulas, 'cláusula comercial', 'cláusulas comerciais')}` : 'as cláusulas comerciais';
    const texto =
        `A ${q.nome} ${aprovada ? 'está aprovada pela Comercial' : 'está toda dentro da política de margens'}. ` +
        `Crio o contrato Cardex com ${n === 1 ? 'o artigo' : `os ${n} artigos`} aos preços da proposta e preencho os campos com os dados da proposta e da oportunidade: valor anual, margem, vigência, decisor e condições de pagamento. ` +
        `Junto ${clausulas} da biblioteca CLM e gero o documento com a marca Recheio, pronto para o cliente assinar por DocuSign.\n\nCrio o contrato?`;
    return resposta('Pronto para o contrato', pasos, texto, {
        blocos: [
            kpis([
                { id: 'vl', rotulo: 'Valor anual', valor: euroCurto(q.total) },
                { id: 'mg', rotulo: 'Margem', valor: pct(mg), tom: tomMargem(mg, objetivoDe(q)) },
                { id: 'ar', rotulo: 'Artigos', valor: numero(n) },
                { id: 'cl', rotulo: 'Cláusulas', valor: numero(q.clausulas || 0) }
            ])
        ],
        acao: {
            id: 'criarContrato',
            parametros: {},
            confirmar: 'Sim, cria o contrato',
            titulo: 'A criar o contrato',
            pasos: [
                passo('contrato', 'Criar o contrato com os preços da proposta', 'contrato', 1600, true),
                passo('campos', 'Preencher os campos da proposta e da oportunidade', 'crm', 600),
                passo('clausulas', 'Juntar as cláusulas comerciais', 'contrato', 600),
                passo('documento', 'Pôr o documento a gerar', 'contrato', 500)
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
        limiar: propostaLimiar,
        equivalentes: propostaEquivalentes,
        reforcos: propostaReforcos,
        submeter: propostaSubmeter,
        contrato: propostaContrato
    }
};

// --- Resultado das ações ------------------------------------------------------------------

const ROTULO_REGISTO = {
    Opportunity: 'Abrir a oportunidade',
    Quote: 'Abrir a proposta',
    Task: 'Abrir a tarefa',
    Contract: 'Abrir o contrato'
};

const FECHO = {
    agendarVisitas: 'Ficaram na tua lista de tarefas, com o motivo de cada visita.',
    criarRenovacoes: 'Já aparecem no painel e no alerta de Cardex a expirar.',
    guardarResumo: 'Pede-me «Cria a proposta» quando quiseres.',
    criarTarefa: 'Ficou na tua lista de tarefas de hoje.',
    criarProposta: 'Abre-a para ver o semáforo linha a linha: no painel da proposta continuo a ajudar-te.',
    substituirDescontinuados: 'A linha nova mantém a quantidade e o preço.',
    adicionarArtigos: 'Mantive o markup acima do objetivo da família.',
    trocarEquivalentes: 'Cada linha nova mantém a quantidade, ao preço sugerido sobre o PVP da loja.',
    ajustarPrecos: 'O semáforo e o markup total já estão atualizados.',
    submeter: 'A proposta fica bloqueada até à decisão. Quando a Comercial aprovar, crio o contrato contigo.',
    criarContrato: 'O documento com a marca Recheio fica pronto dentro de segundos; no painel do contrato envias para assinatura por DocuSign.'
};

/** O resultado de uma ação. Não liga ao registo em que o agente já está (`atual`). */
export function resultadoAcao(acao, r, atual) {
    const abre = Boolean(r && r.registoId && r.registoId !== atual);
    if (!r || !r.ok) {
        const mensagem = (r && r.mensagem) || 'O Revenue Cloud não respondeu.';
        return {
            ok: false,
            texto: `Não consegui fazer isto: ${mensagem}`,
            blocos: [],
            ligacoes: abre ? [{ id: r.registoId, rotulo: ROTULO_REGISTO[r.registoTipo] || 'Abrir o registo', registoId: r.registoId }] : []
        };
    }
    const nome = r.registoNome ? ` ${r.registoNome}` : '';
    let texto;
    if (acao.id === 'criarProposta') {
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
            abre && r.registoTipo !== 'Task'
                ? [{ id: r.registoId, rotulo: ROTULO_REGISTO[r.registoTipo] || 'Abrir o registo', registoId: r.registoId }]
                : []
    };
}

export { euro, pct, numero };
