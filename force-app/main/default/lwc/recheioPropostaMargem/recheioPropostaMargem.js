import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { refreshApex } from '@salesforce/apex';
import { registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import { getRecord } from 'lightning/uiRecordApi';
import obter from '@salesforce/apex/RecheioPropostaController.obter';
import comparar from '@salesforce/apex/RecheioPropostaController.comparar';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import { euro, euroCurto, pct, numero, data, dataCurta, hora, classeSemaforo, mensagemErro } from 'c/recheioFormato';

const CAMPOS_QUOTE = ['Quote.TotalPrice', 'Quote.Status', 'Quote.RLM_Approval_Status__c', 'Quote.LastModifiedDate'];

const ESTADOS_QUOTE = {
    Draft: 'Rascunho',
    'Needs Review': 'Em revisão',
    'In Review': 'Em revisão',
    Approved: 'Aprovada',
    Rejected: 'Rejeitada',
    Presented: 'Apresentada',
    Accepted: 'Aceite',
    Denied: 'Recusada'
};

const DECISOES = {
    Approved: { texto: 'Aprovou', classe: 'rch-chip rch-chip--verde', icone: 'utility:success' },
    Rejected: { texto: 'Rejeitou', classe: 'rch-chip rch-chip--vermelho', icone: 'utility:error' },
    Assigned: { texto: 'Pendente', classe: 'rch-chip rch-chip--amarelo', icone: 'utility:clock' },
    Pending: { texto: 'Pendente', classe: 'rch-chip rch-chip--amarelo', icone: 'utility:clock' }
};

const TIPOS = {
    Alterada: 'rch-chip rch-chip--amarelo',
    Nova: 'rch-chip rch-chip--verde',
    Removida: 'rch-chip rch-chip--vermelho',
    Igual: 'rch-chip rch-chip--cinza'
};

export default class RecheioPropostaMargem extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    dados;
    erro;
    resultado;
    comparacao;
    resultadoComparacao;
    outraId = null;
    mostrarIguais = false;
    ultimaVersaoRegisto;

    @wire(obter, { quoteId: '$recordId' })
    carregar(res) {
        this.resultado = res;
        if (res.data) {
            this.dados = res.data;
            this.erro = undefined;
        } else if (res.error) {
            this.erro = mensagemErro(res.error);
            this.dados = undefined;
        }
    }

    @wire(comparar, { quoteId: '$recordId', outraId: '$outraId' })
    carregarComparacao(res) {
        this.resultadoComparacao = res;
        this.comparacao = res.data || null;
    }

    @wire(getRecord, { recordId: '$recordId', optionalFields: CAMPOS_QUOTE })
    registoAlterado({ data: registo }) {
        if (!registo) {
            return;
        }
        const marca = registo.lastModifiedDate || JSON.stringify(registo.fields);
        if (this.ultimaVersaoRegisto && this.ultimaVersaoRegisto !== marca) {
            this.atualizar();
        }
        this.ultimaVersaoRegisto = marca;
    }

    get carregando() {
        return !this.dados && !this.erro;
    }

    get p() {
        return this.dados ? this.dados.proposta : {};
    }

    get subtitulo() {
        const p = this.p;
        return [p.conta, p.canal, p.cardex ? `Preços do ${p.cardex}` : null].filter(Boolean).join(' · ');
    }

    get chips() {
        const p = this.p;
        const out = [];
        if (p.versao != null) {
            out.push({ id: 'v', texto: `Versão ${numero(p.versao)}` });
        }
        if (p.estado) {
            out.push({ id: 'e', texto: ESTADOS_QUOTE[p.estado] || p.estado });
        }
        if (p.validade) {
            out.push({ id: 'val', texto: `Válida até ${data(p.validade)}` });
        }
        return out;
    }

    // ---------- KPIs ----------
    get aprovacao() {
        const p = this.p;
        if (p.aprovacao === 'Approved') {
            return { texto: 'Aprovada pela Comercial', classe: 'rch-kpi', chip: 'rch-chip rch-chip--verde', det: 'Pode apresentar ao cliente' };
        }
        if (p.aprovacao === 'Pending') {
            return { texto: 'Pendente', classe: 'rch-kpi rch-kpi--alerta', chip: 'rch-chip rch-chip--amarelo', det: 'À espera da Comercial' };
        }
        if (p.aprovacao === 'Rejected') {
            return { texto: 'Rejeitada', classe: 'rch-kpi rch-kpi--perigo', chip: 'rch-chip rch-chip--vermelho', det: 'Rever e criar nova versão' };
        }
        if (p.requerAprovacao) {
            return { texto: 'Requer aprovação', classe: 'rch-kpi rch-kpi--alerta', chip: 'rch-chip rch-chip--amarelo', det: 'Submeter à Comercial antes de apresentar' };
        }
        return { texto: 'Dentro da política', classe: 'rch-kpi', chip: 'rch-chip rch-chip--verde', det: 'Não precisa de aprovação' };
    }

    get kpis() {
        const p = this.p;
        const d = this.dados;
        return [
            { id: 'total', rotulo: 'Total sem IVA', valor: euroCurto(p.total), det: `${numero(d.totalLinhas)} linhas`, classe: 'rch-kpi' },
            {
                id: 'mk',
                rotulo: 'Markup total',
                valor: pct(p.markup),
                det: p.custo != null ? `Custo ${euroCurto(p.custo)}` : 'Sem custo',
                classe: p.markup != null && p.markup < 14 ? 'rch-kpi rch-kpi--alerta' : 'rch-kpi'
            }
        ];
    }

    get distribuicao() {
        const d = this.dados;
        const total = Math.max(1, d.totalLinhas);
        return {
            verdes: d.verdes,
            amarelas: d.amarelas,
            vermelhas: d.vermelhas,
            estiloVerde: `width:${(d.verdes / total) * 100}%`,
            estiloAmarelo: `width:${(d.amarelas / total) * 100}%`,
            estiloVermelho: `width:${(d.vermelhas / total) * 100}%`
        };
    }

    // ---------- famílias ----------
    get familias() {
        return this.dados.familias.map((f) => {
            const n = Math.max(1, f.linhas);
            return {
                ...f,
                classe: `familia familia--${(f.semaforo || 'Verde').toLowerCase()}`,
                chip: classeSemaforo(f.semaforo),
                markupTexto: pct(f.markup),
                totalTexto: euroCurto(f.total),
                linhasTexto: `${f.linhas} ${f.linhas === 1 ? 'linha' : 'linhas'}`,
                limiarTexto: f.limiarVerde != null ? `objetivo ${pct(f.limiarVerde, 0)} · vermelho < ${pct(f.limiarVermelho, 0)}` : '',
                estiloVerde: `width:${(f.verdes / n) * 100}%`,
                estiloAmarelo: `width:${(f.amarelas / n) * 100}%`,
                estiloVermelho: `width:${(f.vermelhas / n) * 100}%`
            };
        });
    }

    // ---------- alertas ----------
    get temAlertas() {
        return this.dados && this.dados.alertas.length > 0;
    }

    get alertas() {
        return this.dados.alertas.map((l) => ({
            ...l,
            pvpTexto: euro(l.pvp),
            cardexTexto: l.precoCardex != null ? euro(l.precoCardex) : '—',
            liquidoTexto: euro(l.precoLiquido),
            custoTexto: euro(l.custo),
            descontoTexto: pct(l.desconto),
            descontoClasse: l.descontoAcima ? 'rch-num rch-neg' : 'rch-num',
            markupTexto: pct(l.markup),
            markupClasse: classeSemaforo(l.semaforo)
        }));
    }

    get resumoAlertas() {
        const d = this.dados;
        return `${d.vermelhas} em vermelho · ${d.amarelas} em amarelo · ${numero(this.p.linhasDesconto || 0)} com desconto acima do máximo`;
    }

    // ---------- aprovação ----------
    get temDecisoes() {
        return this.dados && this.dados.decisoes.length > 0;
    }

    get decisoes() {
        return this.dados.decisoes.map((d) => {
            const x = DECISOES[d.estado] || { texto: d.estado, classe: 'rch-chip rch-chip--cinza', icone: 'utility:info' };
            return {
                ...d,
                estadoTexto: x.texto,
                classe: x.classe,
                icone: x.icone,
                quando: d.data ? `${dataCurta(d.data)} · ${hora(d.data)}` : ''
            };
        });
    }

    // ---------- comparação ----------
    get temOutras() {
        return this.dados && this.dados.outrasVersoes.length > 0;
    }

    get opcoesVersao() {
        return this.dados.outrasVersoes.map((o) => ({
            id: o.id,
            texto: o.versao != null ? `v${numero(o.versao)}` : o.nome,
            classe: (this.comparacao && this.comparacao.antes && this.comparacao.antes.id === o.id)
                ? 'segmento segmento--ativo' : 'segmento'
        }));
    }

    escolherVersao(event) {
        this.outraId = event.currentTarget.dataset.id;
    }

    get temComparacao() {
        return !!this.comparacao;
    }

    get cmp() {
        const c = this.comparacao;
        const a = c.antes;
        const d = c.depois;
        const delta = (x, y) => (x != null && y != null ? y - x : null);
        const dTotal = delta(a.total, d.total);
        const dMk = delta(a.markup, d.markup);
        const dVerm = delta(a.linhasVermelho, d.linhasVermelho);
        const rotulo = (r) => (r.versao != null ? `v${numero(r.versao)}` : r.nome);
        return {
            rotuloAntes: rotulo(a),
            rotuloDepois: rotulo(d),
            cartoes: [
                {
                    id: 'total', rotulo: 'Total', antes: euroCurto(a.total), depois: euroCurto(d.total),
                    delta: dTotal != null ? `${dTotal >= 0 ? '+' : '−'}${euroCurto(Math.abs(dTotal))}` : '',
                    classe: 'delta'
                },
                {
                    id: 'mk', rotulo: 'Markup', antes: pct(a.markup), depois: pct(d.markup),
                    delta: dMk != null ? `${dMk >= 0 ? '+' : '−'}${Math.abs(dMk).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} p.p.` : '',
                    classe: dMk != null && dMk < 0 ? 'delta delta--neg' : 'delta delta--pos'
                },
                {
                    id: 'verm', rotulo: 'Linhas em vermelho', antes: numero(a.linhasVermelho || 0), depois: numero(d.linhasVermelho || 0),
                    delta: dVerm != null && dVerm !== 0 ? `${dVerm > 0 ? '+' : '−'}${Math.abs(dVerm)}` : 'igual',
                    classe: dVerm != null && dVerm > 0 ? 'delta delta--neg' : 'delta delta--pos'
                }
            ],
            resumo: `${c.alteradas} alteradas · ${c.novas} novas · ${c.removidas} removidas`
        };
    }

    get diferencas() {
        return this.comparacao.linhas
            .filter((l) => this.mostrarIguais || l.tipo !== 'Igual')
            .map((l) => ({
                ...l,
                chave: `${l.produtoId}-${l.tipo}`,
                tipoClasse: TIPOS[l.tipo],
                precoAntesTexto: l.precoAntes != null ? euro(l.precoAntes) : '—',
                precoDepoisTexto: l.precoDepois != null ? euro(l.precoDepois) : '—',
                mkAntesTexto: l.markupAntes != null ? pct(l.markupAntes) : '—',
                mkDepoisTexto: l.markupDepois != null ? pct(l.markupDepois) : '—',
                mkAntesClasse: classeSemaforo(l.semaforoAntes),
                mkDepoisClasse: classeSemaforo(l.semaforoDepois),
                qtd: l.quantidadeAntes != null && l.quantidadeDepois != null && l.quantidadeAntes !== l.quantidadeDepois
                    ? `${numero(l.quantidadeAntes)} → ${numero(l.quantidadeDepois)}` : numero(l.quantidadeDepois != null ? l.quantidadeDepois : l.quantidadeAntes)
            }));
    }

    get temDiferencas() {
        return this.diferencas.length > 0;
    }

    get textoIguais() {
        return this.mostrarIguais ? 'Esconder linhas iguais' : 'Mostrar também as linhas iguais';
    }

    alternarIguais() {
        this.mostrarIguais = !this.mostrarIguais;
    }

    // ---------- navegação ----------
    abrir(event) {
        event.preventDefault();
        const id = event.currentTarget.dataset.id;
        if (id) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: id, actionName: 'view' }
            });
        }
    }

    // O agente lateral dispara um RefreshEvent depois de cada ação.
    connectedCallback() {
        this._refresco = registerRefreshHandler(this, () => this.atualizar().then(() => true));
    }

    disconnectedCallback() {
        unregisterRefreshHandler(this._refresco);
    }

    atualizar() {
        return Promise.all([refreshApex(this.resultado), refreshApex(this.resultadoComparacao)]);
    }
}
