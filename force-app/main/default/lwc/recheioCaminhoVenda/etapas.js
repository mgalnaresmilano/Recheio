/**
 * Etapas do processo comercial Recheio: campos a preencher, indicadores, critérios e guia de
 * cada etapa. As funções recebem o contexto montado pelo componente (valores do registo com o
 * rascunho por guardar e o insight da oportunidade).
 */
import { euro, euroCurto, euroInteiro, pct, numero, data } from 'c/recheioFormato';

export const ETAPA_GANHA = 'Adjudicada';
export const ETAPA_PERDIDA = 'Perdida';
export const ETAPA_FECHO = 'Fecho';

const LIMIAR_VERDE = 17;
const LIMIAR_VERMELHO = 14;
const VALIDADE_PROPOSTA_DIAS = 30;

const APROVACAO = { Approved: 'Aprovada', Pending: 'Pendente', Rejected: 'Rejeitada', Recalled: 'Retirada' };
const ESTADO_PROPOSTA = {
    Draft: 'Rascunho',
    'Needs Review': 'Em revisão',
    'In Review': 'Em revisão',
    Approved: 'Aprovada',
    Rejected: 'Rejeitada',
    Presented: 'Apresentada',
    Accepted: 'Aceite',
    Denied: 'Recusada'
};

function campo(api, rotulo, ajuda, opcoes = {}) {
    return { api, rotulo, ajuda, obrigatorio: false, leitura: false, largo: false, ...opcoes };
}

function indicador(id, rotulo, valor, tom = 'neutro', detalhe = '') {
    return { id, rotulo, valor, tom, detalhe };
}

function criterio(id, texto, feito) {
    return { id, texto, feito: feito === true };
}

function tomMarkup(v) {
    if (v === null || v === undefined) {
        return 'neutro';
    }
    if (v >= LIMIAR_VERDE) {
        return 'verde';
    }
    return v >= LIMIAR_VERMELHO ? 'amarelo' : 'vermelho';
}

function tomContagem(n, tomSeHouver = 'vermelho') {
    if (n === null || n === undefined) {
        return 'neutro';
    }
    return n > 0 ? tomSeHouver : 'verde';
}

function rotuloVersao(v) {
    return v ? `v${v.numero !== null && v.numero !== undefined ? numero(v.numero) : 1}` : '—';
}

function excecoes(v) {
    return v ? (v.linhasVermelho || 0) + (v.linhasDesconto || 0) : null;
}

function validade(v) {
    if (!v || !v.criada) {
        return null;
    }
    const d = new Date(v.criada);
    d.setDate(d.getDate() + VALIDADE_PROPOSTA_DIAS);
    return d;
}

function variacao(primeira, ultima) {
    if (!primeira || !ultima || primeira === ultima || primeira.total === null || ultima.total === null) {
        return null;
    }
    return ultima.total - primeira.total;
}

function comSinal(v) {
    if (v === null || v === undefined) {
        return '—';
    }
    if (v === 0) {
        return euro(0);
    }
    return `${v > 0 ? '+' : '−'}${euro(Math.abs(v))}`;
}

const CAMPO_PROXIMO_PASSO = (ajuda) => campo('NextStep', 'Próximo passo', ajuda, { largo: true });
const CAMPO_FECHO = (ajuda) => campo('CloseDate', 'Data prevista de adjudicação', ajuda);

export const ETAPAS = [
    {
        valor: 'Identificação',
        rotulo: 'Identificação',
        icone: 'utility:search',
        probabilidade: 10,
        objetivo: 'Qualificar a necessidade e enquadrar a proposta antes de mexer em preços.',
        campos: [
            campo('Recheio_Tipo__c', 'Tipo de proposta',
                'Define o caminho: uma renovação parte do Cardex vigente; um concurso segue o caderno de encargos do cliente.',
                { obrigatorio: true }),
            campo('Recheio_Origem__c', 'Origem',
                'As renovações abertas pela alerta, 30 dias antes do fim do Cardex, ficam como «Alerta de renovação».'),
            campo('Recheio_Cardex_Anterior__c', 'Cardex a renovar',
                'O contrato em vigor: os preços de partida e o volume anual vêm daqui.'),
            campo('Recheio_Decisor__c', 'Decisor do cliente',
                'Quem aprova o Cardex do lado do cliente. É a ele que se envia a proposta.', { obrigatorio: true }),
            campo('Recheio_Canal__c', 'Canal',
                'Cash & Carry ou Masterchef (entrega): muda os limiares de margem e o modelo do documento.',
                { obrigatorio: true }),
            campo('Recheio_Loja__c', 'Loja de referência', 'O PVP de partida da proposta é o desta loja.')
        ],
        indicadores: (c) => {
            const i = c.insight;
            if (!i) {
                return [];
            }
            const o = i.oportunidade || {};
            const dias = o.cardexDiasParaFim;
            const risco = (i.linhasVermelho || 0) + (i.linhasAmarelo || 0);
            const out = [];
            if (dias !== null && dias !== undefined) {
                out.push(indicador('fim', 'Cardex atual termina', dias < 0 ? 'Terminou' : `${numero(dias)} dias`,
                    dias <= 30 ? 'vermelho' : dias <= 60 ? 'amarelo' : 'verde', data(o.cardexFim)));
            }
            if (i.totalArtigosCardex) {
                out.push(indicador('risco', 'Linhas em risco', numero(risco), tomContagem(i.linhasVermelho),
                    `${numero(i.linhasVermelho)} em vermelho · ${numero(i.linhasAmarelo)} em amarelo`));
                out.push(indicador('impacto', 'Margem em risco', `${euroInteiro(i.impactoAnual)}/ano`,
                    tomContagem(i.impactoAnual), 'com o custo de hoje'));
            }
            if (i.saude) {
                out.push(indicador('saude', 'Saúde da renovação', `${i.saude.pontuacao}/100`, i.saude.tom, i.saude.estado));
            }
            return out;
        },
        criterios: (c) => [
            criterio('tipo', 'Tipo e origem da proposta definidos', c.preenchido('Recheio_Tipo__c') && c.preenchido('Recheio_Origem__c')),
            criterio('cardex', 'Cardex vigente associado', c.preenchido('Recheio_Cardex_Anterior__c')),
            criterio('decisor', 'Decisor do cliente identificado', c.preenchido('Recheio_Decisor__c')),
            criterio('resumo', 'Resumo do Agente guardado na oportunidade', c.preenchido('Recheio_Resumo_Agente__c'))
        ],
        automacao: 'Quando o Agente Recheio cria a proposta, a oportunidade passa sozinha a Preparação da proposta.',
        dica: 'Antes da reunião, peça ao agente o ponto de situação: o Cardex, as linhas que o custo de hoje põe em risco e o que o cliente pediu por email.',
        agente: { pedido: 'Prepara a renovação', onde: 'Agente da oportunidade' }
    },
    {
        valor: 'Preparação da proposta',
        rotulo: 'Preparação',
        icone: 'utility:cart',
        probabilidade: 25,
        objetivo: 'Montar a proposta com o sortido certo e o preço que a política permite.',
        campos: [
            campo('Recheio_Vigencia_Inicio__c', 'Início da vigência',
                'Primeiro dia do novo Cardex. Numa renovação, o dia a seguir ao fim do atual.', { obrigatorio: true }),
            campo('Recheio_Vigencia_Fim__c', 'Fim da vigência', 'Último dia do novo Cardex, normalmente 31 de dezembro.',
                { obrigatorio: true }),
            campo('Amount', 'Valor anual previsto', 'Faturação esperada no ano com os preços propostos. Alimenta o forecast.',
                { obrigatorio: true }),
            CAMPO_FECHO('Quando conta ter a resposta do cliente. Tem de ser antes do início da vigência.'),
            CAMPO_PROXIMO_PASSO('A próxima ação combinada com o cliente, em linguagem simples.')
        ],
        indicadores: (c) => {
            const i = c.insight;
            if (!i) {
                return [];
            }
            const v = c.ultima;
            return [
                indicador('artigos', 'Artigos no Cardex', numero(i.totalArtigosCardex), 'neutro', 'preços de partida'),
                indicador('versoes', 'Versões da proposta', numero(c.versoes.length), c.versoes.length ? 'verde' : 'amarelo',
                    v ? rotuloVersao(v) + ' · ' + (ESTADO_PROPOSTA[v.estado] || v.estado) : 'Ainda sem proposta'),
                indicador('valor', 'Valor da proposta', v ? euroCurto(v.total) : '—', 'neutro',
                    v ? `markup ${pct(v.markup)}` : 'criada pelo agente')
            ];
        },
        criterios: (c) => [
            criterio('proposta', 'Proposta criada a partir do Cardex', c.versoes.length > 0),
            criterio('vigencia', 'Vigência do novo Cardex definida',
                c.preenchido('Recheio_Vigencia_Inicio__c') && c.preenchido('Recheio_Vigencia_Fim__c')),
            criterio('valor', 'Valor anual e data de adjudicação atualizados', c.preenchido('Amount') && c.preenchido('CloseDate')),
            criterio('passo', 'Próximo passo combinado com o cliente', c.preenchido('NextStep'))
        ],
        automacao: 'Ao submeter a proposta à Comercial, a oportunidade passa sozinha a Em aprovação.',
        dica: 'O preço de cada linha vem da política: PVP da loja, preço Cardex do cliente e custo de hoje. Não há contas à mão.',
        agente: { pedido: 'Cria a proposta', onde: 'Agente da oportunidade' }
    },
    {
        valor: 'Validação de margem',
        rotulo: 'Validação de margem',
        icone: 'utility:chart',
        probabilidade: 40,
        objetivo: 'Garantir que cada linha cumpre a política de margem antes de pedir aprovação.',
        campos: [
            campo('Recheio_Justificacao_Margem__c', 'Justificação da margem',
                'Obrigatória se houver exceções: porque é que o preço se justifica (volume, cliente estratégico, concorrência). A Comercial lê-a na aprovação.',
                { largo: true }),
            campo('Recheio_Concorrente__c', 'Concorrente na disputa', 'Quem está a pressionar o preço. Ajuda a Comercial a decidir.')
        ],
        indicadores: (c) => {
            const v = c.ultima;
            const markup = v ? v.markup : c.valor('Recheio_Markup_Previsto__c');
            const vermelho = v ? v.linhasVermelho : c.valor('Recheio_Linhas_Abaixo_Limiar__c');
            return [
                indicador('markup', 'Markup da proposta', pct(markup), tomMarkup(markup),
                    `objetivo ≥ ${LIMIAR_VERDE} % · mínimo ${LIMIAR_VERMELHO} %`),
                indicador('vermelho', 'Linhas em vermelho', numero(vermelho), tomContagem(vermelho), 'abaixo do limiar da família'),
                indicador('desconto', 'Descontos acima do máximo', numero(v ? v.linhasDesconto : null),
                    tomContagem(v ? v.linhasDesconto : null, 'amarelo'), 'face ao PVP da loja'),
                indicador('aprovacao', 'Aprovação da Comercial', v ? (v.requerAprovacao ? 'Requerida' : 'Não requerida') : '—',
                    v ? (v.requerAprovacao ? 'amarelo' : 'verde') : 'neutro', v ? rotuloVersao(v) : 'sem proposta')
            ];
        },
        criterios: (c) => {
            const v = c.ultima;
            const n = excecoes(v);
            return [
                criterio('markup', `Markup global no objetivo (≥ ${LIMIAR_VERDE} %)`, !!v && v.markup >= LIMIAR_VERDE),
                criterio('vermelho', 'Sem linhas abaixo do limiar vermelho', !!v && !v.linhasVermelho),
                criterio('desconto', 'Descontos dentro do máximo da família', !!v && !v.linhasDesconto),
                criterio('justificacao', 'Exceções justificadas para a Comercial',
                    !!v && (n === 0 || c.preenchido('Recheio_Justificacao_Margem__c')))
            ];
        },
        automacao: 'Com exceções à política, a proposta segue para aprovação da Comercial. Se for rejeitada, a oportunidade volta aqui com o comentário.',
        dica: 'Uma linha em vermelho não é um «não»: suba ao preço mínimo, troque por marca própria ou justifique o preço.',
        agente: { pedido: 'Como vai a margem?', onde: 'Agente da proposta' }
    },
    {
        valor: 'Em aprovação',
        rotulo: 'Em aprovação',
        icone: 'utility:approval',
        probabilidade: 50,
        objetivo: 'A Comercial valida as exceções à política. O envio ao cliente fica bloqueado até à decisão.',
        campos: [
            campo('Recheio_Estado_Aprovacao__c', 'Estado de aprovação',
                'Atualizado pelo processo de aprovação da Comercial: não precisa de o mudar.', { leitura: true }),
            campo('Recheio_Justificacao_Margem__c', 'Justificação da margem',
                'É o que a Comercial lê para decidir. Ainda a pode completar.', { largo: true }),
            CAMPO_PROXIMO_PASSO('Ex.: «Ligar à Marta assim que a Comercial aprovar».')
        ],
        fases: (c) => {
            const v = c.ultima;
            const estado = v ? v.aprovacao : null;
            const submetido = ['Pending', 'Approved', 'Rejected'].includes(estado);
            const decidido = estado === 'Approved' || estado === 'Rejected';
            return [
                { id: 'pedido', rotulo: 'Pedido submetido', estado: submetido ? 'feito' : 'atual' },
                { id: 'analise', rotulo: 'Em análise pela Comercial', estado: decidido ? 'feito' : submetido ? 'atual' : 'futuro' },
                {
                    id: 'decisao',
                    rotulo: estado === 'Rejected' ? 'Rejeitada' : estado === 'Approved' ? 'Aprovada' : 'Decisão',
                    estado: estado === 'Rejected' ? 'erro' : estado === 'Approved' ? 'feito' : 'futuro'
                }
            ];
        },
        indicadores: (c) => {
            const v = c.ultima;
            const estado = v && v.aprovacao ? APROVACAO[v.aprovacao] : c.valor('Recheio_Estado_Aprovacao__c');
            const tons = { Aprovada: 'verde', Pendente: 'amarelo', 'Em aprovação': 'amarelo', Rejeitada: 'vermelho' };
            return [
                indicador('versao', 'Versão em aprovação', rotuloVersao(v), 'neutro', v ? euroCurto(v.total) : 'sem proposta'),
                indicador('excecoes', 'Exceções à política', numero(excecoes(v)), tomContagem(excecoes(v), 'amarelo'),
                    'linhas em vermelho e descontos'),
                indicador('decisao', 'Decisão', estado || '—', tons[estado] || 'neutro', 'Direção Comercial')
            ];
        },
        criterios: (c) => {
            const v = c.ultima;
            const estado = c.valor('Recheio_Estado_Aprovacao__c');
            return [
                criterio('pedido', 'Pedido de aprovação submetido',
                    (!!v && ['Pending', 'Approved', 'Rejected'].includes(v.aprovacao)) ||
                        ['Em aprovação', 'Aprovada', 'Rejeitada'].includes(estado)),
                criterio('justificacao', 'Justificação disponível para a Comercial', c.preenchido('Recheio_Justificacao_Margem__c')),
                criterio('aprovada', 'Proposta aprovada pela Comercial', (!!v && v.aprovacao === 'Approved') || estado === 'Aprovada')
            ];
        },
        automacao: 'A decisão da Comercial atualiza o estado de aprovação. Ao apresentar a proposta ao cliente (Presented), a oportunidade passa a Proposta enviada.',
        dica: 'Enquanto espera, prepare o envio: confirme o decisor e o modelo do documento (Recheio ou Masterchef).',
        agente: { pedido: 'Envia para aprovação', onde: 'Agente da proposta' }
    },
    {
        valor: 'Proposta enviada',
        rotulo: 'Proposta enviada',
        icone: 'utility:send',
        probabilidade: 65,
        objetivo: 'O cliente tem o documento na insígnia certa. Agora é garantir a resposta.',
        campos: [
            campo('Recheio_Decisor__c', 'Enviada a', 'O decisor do cliente que recebeu a proposta.', { obrigatorio: true }),
            campo('Recheio_Resposta_Ate__c', 'Resposta do cliente até',
                'Data combinada com o cliente para responder. Marque o seguimento para esse dia.', { obrigatorio: true }),
            CAMPO_FECHO('Atualize-a se o cliente pedir mais tempo.'),
            CAMPO_PROXIMO_PASSO('Ex.: «Ligar à Marta na sexta para recolher a resposta».')
        ],
        indicadores: (c) => {
            const v = c.ultima;
            const ate = validade(v);
            return [
                indicador('estado', 'Estado da proposta', v ? ESTADO_PROPOSTA[v.estado] || v.estado : '—',
                    v && ['Presented', 'Accepted'].includes(v.estado) ? 'verde' : 'neutro', v ? rotuloVersao(v) : 'sem proposta'),
                indicador('valor', 'Valor proposto', v ? euroCurto(v.total) : '—', 'neutro', v ? `markup ${pct(v.markup)}` : ''),
                indicador('validade', 'Válida até', ate ? data(ate) : '—', 'neutro', `${VALIDADE_PROPOSTA_DIAS} dias após a criação`)
            ];
        },
        criterios: (c) => [
            criterio('apresentada', 'Documento apresentado ao cliente', !!c.ultima && ['Presented', 'Accepted'].includes(c.ultima.estado)),
            criterio('decisor', 'Decisor identificado', c.preenchido('Recheio_Decisor__c')),
            criterio('resposta', 'Data de resposta combinada', c.preenchido('Recheio_Resposta_Ate__c')),
            criterio('seguimento', 'Seguimento marcado na agenda', !!c.insight && (c.insight.proximosPassos || []).length > 0)
        ],
        automacao: 'Quando o cliente pede alterações e se cria uma nova versão da proposta, a oportunidade passa a Em negociação. Se aceitar, fecha como Adjudicada.',
        dica: `A proposta é válida ${VALIDADE_PROPOSTA_DIAS} dias: depois disso, os custos podem ter mudado.`,
        agente: { pedido: 'O que pediu o cliente?', onde: 'Agente da oportunidade' }
    },
    {
        valor: 'Em negociação',
        rotulo: 'Em negociação',
        icone: 'utility:comments',
        probabilidade: 80,
        objetivo: 'Cada contraproposta é uma nova versão. Negociar sem sair da política.',
        campos: [
            campo('Recheio_Pedidos_Cliente__c', 'Pedidos do cliente',
                'O que o cliente pediu: artigos, preços ou prazos. É a base da nova versão.', { obrigatorio: true, largo: true }),
            campo('Recheio_Concorrente__c', 'Concorrente na disputa',
                'Se o cliente mostrou preços de outro fornecedor, registe aqui quem.'),
            CAMPO_FECHO('A data em que conta fechar o acordo.'),
            CAMPO_PROXIMO_PASSO('Ex.: «Enviar a v2 à Marta e ligar amanhã».')
        ],
        indicadores: (c) => {
            const v = c.ultima;
            const delta = variacao(c.primeira, v);
            return [
                indicador('versoes', 'Versões', numero(c.versoes.length), c.versoes.length >= 2 ? 'verde' : 'amarelo',
                    c.versoes.length >= 2 ? `v1 → ${rotuloVersao(v)}` : 'falta a contraproposta'),
                indicador('delta', 'Variação v1 → última', comSinal(delta), 'neutro', 'no valor anual'),
                indicador('markup', 'Markup da última versão', pct(v ? v.markup : null), tomMarkup(v ? v.markup : null),
                    `objetivo ≥ ${LIMIAR_VERDE} %`)
            ];
        },
        criterios: (c) => {
            const v = c.ultima;
            return [
                criterio('pedidos', 'Pedidos do cliente registados', c.preenchido('Recheio_Pedidos_Cliente__c')),
                criterio('versao', 'Nova versão criada', c.versoes.length >= 2),
                criterio('politica', 'Nova versão dentro da política ou aprovada',
                    c.versoes.length >= 2 && !!v && (!v.requerAprovacao || v.aprovacao === 'Approved'))
            ];
        },
        automacao: 'Ao aceitar a proposta (Accepted), a oportunidade fecha como Adjudicada e o Cardex é criado sozinho.',
        dica: 'Compare v1 e v2 em «Margem e versões» antes de voltar a enviar: cada cêntimo cedido aparece lá.'
    },
    {
        valor: ETAPA_FECHO,
        rotulo: 'Fecho',
        icone: 'utility:flag',
        fecho: true,
        objetivo: 'Adjudicada quando o cliente aceita a proposta; perdida se escolher outro fornecedor ou não decidir.',
        camposPerda: [
            campo('Recheio_Motivo_Perda__c', 'Motivo de perda', 'O principal motivo. É o que alimenta a análise de perdas.',
                { obrigatorio: true }),
            campo('Recheio_Concorrente__c', 'Concorrente que ganhou', 'Se o cliente foi para outro fornecedor, qual.')
        ],
        camposGanho: [
            campo('Recheio_Vigencia_Inicio__c', 'Início da vigência', 'O Cardex nasce com esta data.', { leitura: true }),
            campo('Recheio_Vigencia_Fim__c', 'Fim da vigência', 'E termina nesta.', { leitura: true }),
            campo('Amount', 'Valor anual', 'Valor anual adjudicado.', { leitura: true })
        ]
    }
];

/** Campos do registo lidos pelo componente (com os das etapas). */
export const CAMPOS_REGISTO = (() => {
    const nomes = new Set(['StageName', 'IsClosed', 'IsWon', 'Name', 'Account.Name', 'CloseDate', 'Recheio_Resumo_Agente__c',
        'Recheio_Markup_Previsto__c', 'Recheio_Linhas_Abaixo_Limiar__c']);
    ETAPAS.forEach((e) => [...(e.campos || []), ...(e.camposPerda || []), ...(e.camposGanho || [])].forEach((c) => nomes.add(c.api)));
    return [...nomes].map((n) => `Opportunity.${n}`);
})();
