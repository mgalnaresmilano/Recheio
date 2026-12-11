import { LightningElement, api, wire } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { getRecord, getFieldValue, updateRecord, notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import { RefreshEvent, registerRefreshHandler, unregisterRefreshHandler } from 'lightning/refresh';
import obter from '@salesforce/apex/RecheioOportunidadeController.obter';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import LOGO_AGENTFORCE from '@salesforce/resourceUrl/RecheioAgentforce';
import { euroCurto, pct, data, mensagemErro } from 'c/recheioFormato';
import { ETAPAS, ETAPA_GANHA, ETAPA_PERDIDA, ETAPA_FECHO, CAMPOS_REGISTO } from './etapas';

const CAMPOS_BASE = ['Opportunity.StageName', 'Opportunity.IsClosed', 'Opportunity.IsWon'];
const RAIO = 22;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO;
const DURACAO_FESTA_MS = 3200;
const CORES_CONFETES = ['#00773d', '#ffb644', '#ffffff', '#cf0000', '#3ba755', '#f49500'];
const N_CONFETES = 36;
const UM_DIA_MS = 24 * 60 * 60 * 1000;

function vazio(v) {
    return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
}

function diasAte(iso) {
    if (!iso) {
        return null;
    }
    const alvo = new Date(`${iso}T12:00:00`);
    const hoje = new Date();
    hoje.setHours(12, 0, 0, 0);
    return Math.round((alvo - hoje) / UM_DIA_MS);
}

export default class RecheioCaminhoVenda extends NavigationMixin(LightningElement) {
    @api recordId;

    logoUrl = LOGO;
    logoAgentforce = LOGO_AGENTFORCE;
    registo;
    erro;
    insight;
    resultadoInsight;
    selecionada;
    rascunho = {};
    alterado = false;
    aGuardar = false;
    destinoPendente;
    avisoFalta = false;
    avisoMotivo = false;
    recolhido = false;
    festa = false;
    confetes = [];
    etapaVista;

    @wire(getRecord, { recordId: '$recordId', fields: CAMPOS_BASE, optionalFields: CAMPOS_REGISTO })
    carregarRegisto({ data: dados, error }) {
        if (dados) {
            const etapa = getFieldValue(dados, 'Opportunity.StageName');
            if (this.etapaVista && this.etapaVista !== etapa && etapa === ETAPA_GANHA) {
                this.festejar();
            }
            if (this.etapaVista !== etapa) {
                this.selecionada = undefined;
            }
            this.etapaVista = etapa;
            this.registo = dados;
            this.erro = undefined;
        } else if (error) {
            this.erro = mensagemErro(error);
        }
    }

    @wire(obter, { opportunityId: '$recordId' })
    carregarInsight(res) {
        this.resultadoInsight = res;
        if (res.data) {
            this.insight = res.data;
        }
    }

    // O agente e os fluxos mudam a etapa por Apex: o RefreshEvent da página volta a ler tudo.
    connectedCallback() {
        this._refresco = registerRefreshHandler(this, () => this.atualizar());
    }

    disconnectedCallback() {
        unregisterRefreshHandler(this._refresco);
        clearTimeout(this._fimFesta);
    }

    atualizar() {
        const pedidos = [notifyRecordUpdateAvailable([{ recordId: this.recordId }])];
        if (this.resultadoInsight) {
            pedidos.push(refreshApex(this.resultadoInsight));
        }
        return Promise.all(pedidos).then(() => true);
    }

    // ---------- estado do registo ----------
    get carregando() {
        return !this.registo && !this.erro;
    }

    get etapaRegisto() {
        return this.registo ? getFieldValue(this.registo, 'Opportunity.StageName') : undefined;
    }

    get fechada() {
        return !!this.registo && getFieldValue(this.registo, 'Opportunity.IsClosed') === true;
    }

    get ganha() {
        return this.etapaRegisto === ETAPA_GANHA || (!!this.registo && getFieldValue(this.registo, 'Opportunity.IsWon') === true);
    }

    get indiceAtual() {
        if (this.fechada) {
            return ETAPAS.length - 1;
        }
        return ETAPAS.findIndex((e) => e.valor === this.etapaRegisto);
    }

    get conhecida() {
        return this.indiceAtual >= 0;
    }

    get valorSelecionado() {
        if (this.selecionada) {
            return this.selecionada;
        }
        return this.fechada ? ETAPA_FECHO : this.etapaRegisto;
    }

    get indiceSelecionado() {
        return ETAPAS.findIndex((e) => e.valor === this.valorSelecionado);
    }

    valor(api) {
        if (Object.prototype.hasOwnProperty.call(this.rascunho, api)) {
            const v = this.rascunho[api];
            return Array.isArray(v) ? v[0] : v;
        }
        return this.registo ? getFieldValue(this.registo, `Opportunity.${api}`) : undefined;
    }

    preenchido(api) {
        return !vazio(this.valor(api));
    }

    get contexto() {
        const versoes = (this.insight && this.insight.versoes) || [];
        return {
            valor: (a) => this.valor(a),
            preenchido: (a) => this.preenchido(a),
            insight: this.insight,
            versoes,
            primeira: versoes[0],
            ultima: versoes[versoes.length - 1]
        };
    }

    // ---------- faixa e trilho ----------
    get tituloFaixa() {
        if (this.fechada) {
            return this.ganha ? 'Adjudicada · Cardex ganho' : 'Perdida';
        }
        const e = ETAPAS[this.indiceAtual];
        return `Etapa ${this.indiceAtual + 1} de ${ETAPAS.length} · ${e.valor}`;
    }

    get chips() {
        const out = [];
        const e = ETAPAS[this.indiceAtual];
        const prob = this.fechada ? (this.ganha ? 100 : 0) : e.probabilidade;
        out.push({ id: 'prob', texto: `Probabilidade ${pct(prob, 0)}` });
        if (!this.fechada) {
            const dias = diasAte(this.valor('CloseDate'));
            if (dias !== null) {
                out.push({ id: 'fecho', texto: dias >= 0 ? `Fecho em ${dias} dias` : 'Fecho ultrapassado' });
            }
        }
        return out;
    }

    get passos() {
        const atual = this.indiceAtual;
        return ETAPAS.map((e, i) => {
            let estado = 'futura';
            if (i < atual) {
                estado = 'feita';
            } else if (i === atual) {
                estado = this.fechada ? (this.ganha ? 'ganha' : 'perdida') : 'atual';
            }
            const selecionada = i === this.indiceSelecionado;
            let rotulo = e.rotulo;
            let icone = e.icone;
            let meta = `${pct(e.probabilidade, 0)}`;
            if (estado === 'feita') {
                icone = 'utility:check';
                meta = 'Concluída';
            } else if (estado === 'atual') {
                meta = `Etapa atual · ${pct(e.probabilidade, 0)}`;
            } else if (estado === 'ganha') {
                rotulo = ETAPA_GANHA;
                icone = 'utility:ribbon';
                meta = 'Ganha · 100 %';
            } else if (estado === 'perdida') {
                rotulo = ETAPA_PERDIDA;
                icone = 'utility:close';
                meta = 'Fechada';
            } else if (e.fecho) {
                meta = 'Adjudicada ou perdida';
            }
            const classes = ['etapa', `etapa--${estado}`];
            if (selecionada && !this.recolhido) {
                classes.push('etapa--selecionada');
            }
            if (i <= atual) {
                classes.push('etapa--antes-feita');
            }
            if (i < atual) {
                classes.push('etapa--depois-feita');
            }
            return {
                valor: e.valor,
                rotulo,
                icone,
                meta,
                classe: classes.join(' '),
                atual: estado === 'atual' || estado === 'ganha' || estado === 'perdida' ? 'step' : null,
                titulo: `Ver a etapa ${rotulo}`,
                pressionada: selecionada ? 'true' : 'false'
            };
        });
    }

    get classeCaminho() {
        return this.recolhido ? 'rch caminho caminho--recolhido' : 'rch caminho';
    }

    get iconeAlternar() {
        return this.recolhido ? 'utility:chevrondown' : 'utility:chevronup';
    }

    get textoAlternar() {
        return this.recolhido ? 'Mostrar a guia da etapa' : 'Ocultar a guia da etapa';
    }

    get expandido() {
        return this.recolhido ? 'false' : 'true';
    }

    // ---------- painel da etapa selecionada ----------
    get etapaSel() {
        return ETAPAS[this.indiceSelecionado];
    }

    get mostrarPainel() {
        return !this.recolhido && !!this.etapaSel;
    }

    get tipoPainel() {
        const e = this.etapaSel;
        if (!e || !e.fecho) {
            return 'aberta';
        }
        if (!this.fechada) {
            return 'fecho';
        }
        return this.ganha ? 'ganha' : 'perdida';
    }

    get painelAberta() {
        return this.tipoPainel === 'aberta';
    }

    get painelFecho() {
        return this.tipoPainel === 'fecho';
    }

    get painelGanha() {
        return this.tipoPainel === 'ganha';
    }

    get painelPerdida() {
        return this.tipoPainel === 'perdida';
    }

    mapearCampos(campos, prefixo) {
        return (campos || []).map((c) => {
            const ok = this.preenchido(c.api);
            const falta = !ok && c.obrigatorio && !c.leitura && (this.avisoFalta || (this.avisoMotivo && prefixo === 'perda'));
            const classes = ['campo'];
            if (c.largo) {
                classes.push('campo--largo');
            }
            if (ok) {
                classes.push('campo--preenchido');
            }
            if (falta) {
                classes.push('campo--falta');
            }
            return {
                ...c,
                chave: `${prefixo}-${c.api}`,
                classe: classes.join(' '),
                marcaClasse: ok ? 'campo__marca campo__marca--ok' : 'campo__marca',
                preenchido: ok
            };
        });
    }

    get painel() {
        const e = this.etapaSel;
        const i = this.indiceSelecionado;
        const c = this.contexto;
        const campos = this.mapearCampos(e.campos, e.valor);
        const criterios = (e.criterios ? e.criterios(c) : []).map((x) => ({
            ...x,
            classe: x.feito ? 'criterio criterio--feito' : 'criterio',
            marcaClasse: x.feito ? 'criterio__marca criterio__marca--ok' : 'criterio__marca'
        }));
        const indicadores = (e.indicadores ? e.indicadores(c) : []).map((x) => ({
            ...x,
            classe: `indicador indicador--${x.tom}`
        }));
        const fases = (e.fases ? e.fases(c) : []).map((f) => ({ ...f, classe: `fase fase--${f.estado}` }));
        const feitos = criterios.filter((x) => x.feito).length;
        const proporcao = criterios.length ? feitos / criterios.length : 0;
        const editaveis = campos.filter((x) => !x.leitura);
        const eAtual = !this.fechada && i === this.indiceAtual;
        const passada = i < this.indiceAtual;
        let estadoTexto = 'Etapa futura';
        if (eAtual) {
            estadoTexto = 'Etapa atual';
        } else if (passada) {
            estadoTexto = 'Concluída';
        } else if (i === this.indiceAtual + 1) {
            estadoTexto = 'Próxima etapa';
        }
        return {
            ...e,
            numero: i + 1,
            total: ETAPAS.length,
            probabilidadeTexto: e.probabilidade !== undefined ? pct(e.probabilidade, 0) : '',
            estadoTexto,
            estadoClasse: eAtual ? 'rch-chip rch-chip--verde' : 'rch-chip rch-chip--cinza',
            campos,
            temCampos: campos.length > 0,
            preenchidosTexto: `${editaveis.filter((x) => x.preenchido).length} de ${editaveis.length} preenchidos`,
            criterios,
            temCriterios: criterios.length > 0,
            indicadores,
            temIndicadores: indicadores.length > 0,
            fases,
            temFases: fases.length > 0,
            feitos,
            totalCriterios: criterios.length,
            dash: CIRCUNFERENCIA.toFixed(1),
            offset: (CIRCUNFERENCIA * (1 - proporcao)).toFixed(1),
            anelClasse: proporcao === 1 ? 'anel__valor anel__valor--completo' : 'anel__valor',
            prontidaoTexto: proporcao === 1 ? 'Pronta para avançar' : `Faltam ${criterios.length - feitos}`,
            prontidaoClasse: proporcao === 1 ? 'rch-chip rch-chip--verde' : 'rch-chip rch-chip--amarelo',
            eAtual,
            temAgente: !!e.agente
        };
    }

    get camposPerda() {
        return this.mapearCampos(ETAPAS[ETAPAS.length - 1].camposPerda, 'perda');
    }

    get camposGanho() {
        return this.mapearCampos(ETAPAS[ETAPAS.length - 1].camposGanho, 'ganho');
    }

    get proxima() {
        return this.fechada ? undefined : ETAPAS[this.indiceAtual + 1];
    }

    get textoAvancar() {
        const p = this.proxima;
        if (!p) {
            return '';
        }
        return p.fecho ? 'Ir para o fecho' : `Avançar para ${p.valor}`;
    }

    get mostrarAvancar() {
        return this.painelAberta && this.painel.eAtual && !!this.proxima;
    }

    get mostrarDefinirAtual() {
        return this.painelAberta && !this.painel.eAtual;
    }

    get textoDefinirAtual() {
        return this.fechada ? 'Reabrir nesta etapa' : 'Definir como etapa atual';
    }

    get camposEmFalta() {
        if (!this.painelAberta) {
            return [];
        }
        return this.painel.campos.filter((c) => c.obrigatorio && !c.leitura && !c.preenchido).map((c) => c.rotulo);
    }

    get textoEmFalta() {
        return this.camposEmFalta.join(', ');
    }

    // ---------- última versão (fecho) ----------
    get ultima() {
        return this.contexto.ultima;
    }

    get temProposta() {
        return !!this.ultima;
    }

    get resumoUltima() {
        const v = this.ultima;
        if (!v) {
            return '';
        }
        return `v${v.numero || 1} · ${euroCurto(v.total)} · markup ${pct(v.markup)}`;
    }

    get vitoria() {
        const conta = this.registo ? getFieldValue(this.registo, 'Opportunity.Account.Name') : '';
        const inicio = this.valor('Recheio_Vigencia_Inicio__c');
        return {
            texto: `${conta || 'O cliente'} renovou com a Recheio. O Cardex foi criado com a vigência da proposta aceite e enviado para SAP/POS.`,
            vigencia: inicio ? `${data(inicio)} – ${data(this.valor('Recheio_Vigencia_Fim__c'))}` : '—',
            valor: euroCurto(this.valor('Amount')),
            versao: this.resumoUltima || '—'
        };
    }

    // ---------- interação ----------
    selecionar(event) {
        const valor = event.currentTarget.dataset.valor;
        const atual = this.fechada ? ETAPA_FECHO : this.etapaRegisto;
        this.selecionada = valor === atual ? undefined : valor;
        this.rascunho = {};
        this.alterado = false;
        this.avisoFalta = false;
        this.avisoMotivo = false;
        this.recolhido = false;
    }

    alternar() {
        this.recolhido = !this.recolhido;
    }

    aoMudarCampo(event) {
        const api = event.target.fieldName;
        this.rascunho = { ...this.rascunho, [api]: event.detail.value };
        this.alterado = true;
    }

    guardar() {
        const form = this.template.querySelector('lightning-record-edit-form');
        if (!form) {
            return;
        }
        this.aGuardar = true;
        form.submit();
    }

    avancar() {
        const p = this.proxima;
        if (!p) {
            return;
        }
        if (p.fecho) {
            this.selecionada = ETAPA_FECHO;
            return;
        }
        if (this.camposEmFalta.length > 0 && !this.avisoFalta) {
            this.avisoFalta = true;
            return;
        }
        this.guardarEMudar(p.valor);
    }

    avancarMesmoAssim() {
        if (this.proxima) {
            this.guardarEMudar(this.proxima.valor);
        }
    }

    definirAtual() {
        this.guardarEMudar(this.etapaSel.valor);
    }

    fecharPerdida() {
        if (!this.preenchido('Recheio_Motivo_Perda__c')) {
            this.avisoMotivo = true;
            return;
        }
        this.guardarEMudar(ETAPA_PERDIDA);
    }

    guardarEMudar(destino) {
        const form = this.template.querySelector('lightning-record-edit-form');
        if (form && this.alterado) {
            this.destinoPendente = destino;
            this.aGuardar = true;
            form.submit();
            return;
        }
        this.mudarEtapa(destino);
    }

    aoGuardar() {
        this.aGuardar = false;
        this.alterado = false;
        this.rascunho = {};
        const destino = this.destinoPendente;
        this.destinoPendente = undefined;
        if (destino) {
            this.mudarEtapa(destino);
            return;
        }
        this.avisar('Alterações guardadas', 'Os campos da etapa foram atualizados.', 'success');
        this.dispatchEvent(new RefreshEvent());
    }

    aoErro(event) {
        this.aGuardar = false;
        this.destinoPendente = undefined;
        const d = event.detail || {};
        this.avisar('Não foi possível guardar', d.detail || d.message || 'Reveja os campos assinalados.', 'error');
    }

    async mudarEtapa(destino) {
        this.aGuardar = true;
        try {
            await updateRecord({ fields: { Id: this.recordId, StageName: destino } });
            this.selecionada = undefined;
            this.avisoFalta = false;
            this.avisoMotivo = false;
            this.rascunho = {};
            this.alterado = false;
            this.avisar('Etapa atualizada', `A oportunidade está agora em ${destino}.`, 'success');
            this.dispatchEvent(new RefreshEvent());
        } catch (e) {
            this.avisar('Não foi possível mudar a etapa', mensagemErro(e), 'error');
        } finally {
            this.aGuardar = false;
        }
    }

    abrirProposta() {
        if (this.ultima) {
            this[NavigationMixin.Navigate]({
                type: 'standard__recordPage',
                attributes: { recordId: this.ultima.id, actionName: 'view' }
            });
        }
    }

    avisar(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    festejar() {
        this.confetes = Array.from({ length: N_CONFETES }, (_, i) => ({
            id: `c${i}`,
            estilo: [
                `left: ${(i * 37) % 100}%`,
                `background: ${CORES_CONFETES[i % CORES_CONFETES.length]}`,
                `animation-delay: ${(i % 9) * 0.09}s`,
                `animation-duration: ${2.2 + (i % 5) * 0.2}s`
            ].join('; ')
        }));
        this.festa = true;
        clearTimeout(this._fimFesta);
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._fimFesta = setTimeout(() => {
            this.festa = false;
        }, DURACAO_FESTA_MS);
    }
}
