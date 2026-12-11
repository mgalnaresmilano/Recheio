import { LightningElement, api } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { notifyRecordUpdateAvailable } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { RefreshEvent } from 'lightning/refresh';
import obterContexto from '@salesforce/apex/RecheioAgenteController.contexto';
import executarAcao from '@salesforce/apex/RecheioAgenteController.executar';
import LOGO_AGENTFORCE from '@salesforce/resourceUrl/RecheioAgentforce';
import { mensagemErro } from 'c/recheioFormato';
import {
    FONTES,
    MODOS,
    enumerar,
    faixa,
    interpretar,
    proximosPassos,
    responder,
    resultadoAcao,
    seguimento,
    subtitulo
} from 'c/recheioAgenteMotor';

// O agente trabalha a um ritmo que se consegue ler em voz alta durante a demo.
export const RITMO = 1.35;
export const PENSANDO_MS = 3500;
const PENSANDO_CURTO_MS = 1200;
const TICK_MS = 100;
const ESCRITA_TICKS = 19;
const DISPOSICOES = ['lateral', 'painel', 'ficha'];
const CLASE_CIFRA = { custo: 'opcion__custo', ganho: 'opcion__ganho', neutro: 'opcion__abaixo' };

function duracao(paso) {
    return Math.round((paso.duracao * RITMO) / TICK_MS) * TICK_MS;
}

function saudacao() {
    const h = new Date().getHours();
    if (h < 12) {
        return 'Bom dia';
    }
    return h < 20 ? 'Boa tarde' : 'Boa noite';
}

export default class RecheioAgente extends NavigationMixin(LightningElement) {
    @api recordId;
    @api modo = 'territorio';
    @api disposicao = 'lateral';
    @api nomeComercial;

    logo = LOGO_AGENTFORCE;
    contexto;
    erro;
    carregando = true;
    turnos = [];
    borrador = '';
    expandidas = {};

    _reloj;
    _contador = 0;
    _pendiente;
    _desplazar = false;

    connectedCallback() {
        this.refrescar().finally(() => {
            this.carregando = false;
            this.arrancar();
        });
    }

    disconnectedCallback() {
        this.pararReloj();
    }

    renderedCallback() {
        if (this._desplazar) {
            const hilo = this.template.querySelector('.chat__hilo');
            if (hilo) {
                hilo.scrollTop = hilo.scrollHeight;
            }
            this._desplazar = false;
        }
    }

    // --- Dados ------------------------------------------------------------------------------

    get config() {
        return MODOS[this.modo] || MODOS.territorio;
    }

    async refrescar() {
        try {
            this.contexto = await obterContexto({ modo: this.modo, recordId: this.recordId || null });
            this.erro = undefined;
        } catch (e) {
            this.erro = mensagemErro(e);
        }
        return this.contexto;
    }

    get titulo() {
        return this.config.titulo;
    }

    get nome() {
        return this.nomeComercial || (this.contexto && this.contexto.utilizador);
    }

    get subtituloTexto() {
        return subtitulo(this.contexto, this.modo, this.nome);
    }

    get boasVindas() {
        const nome = this.nome;
        // Na ficha do painel, a saudação já está ao lado, no cabeçalho do dia.
        if (!nome || this.modo !== 'territorio' || this.disposicao === 'ficha') {
            return this.config.boasVindas;
        }
        return `${saudacao()}, ${nome}. ${this.config.boasVindas}`;
    }

    get indicadores() {
        return faixa(this.contexto, this.modo).map((k) => ({ ...k, clase: `faixa__item${k.tom ? ' faixa__item--' + k.tom : ''}` }));
    }

    get temIndicadores() {
        return this.indicadores.length > 0;
    }

    /** Num agente que abre sozinho, os próximos passos vão debaixo de cada resposta e não aqui. */
    get sugestoes() {
        return this.config.inicio && !this.erro ? [] : this.config.sugestoes;
    }

    get haySugestoes() {
        return this.sugestoes.length > 0;
    }

    get claseRaiz() {
        return `agente agente--${DISPOSICOES.includes(this.disposicao) ? this.disposicao : 'lateral'}`;
    }

    // --- Estado do chat ---------------------------------------------------------------------

    get turnoActivo() {
        return this.turnos.find((t) => t.rol === 'agente' && t.fase !== 'listo');
    }

    get agenteOcupado() {
        return Boolean(this.turnoActivo) || this.carregando;
    }

    get envioDeshabilitado() {
        return this.agenteOcupado || !this.borrador.trim();
    }

    get claseEstado() {
        return `chat__estado${this.agenteOcupado ? ' chat__estado--ocupado' : ''}`;
    }

    get etiquetaEstado() {
        if (this.carregando) {
            return 'A ler dados';
        }
        return this.agenteOcupado ? 'A trabalhar' : 'Online';
    }

    get claseAvatar() {
        return `avatar${this.agenteOcupado ? ' avatar--ocupado' : ''}`;
    }

    get placeholderEntrada() {
        return this.agenteOcupado ? 'O agente está a trabalhar…' : this.config.marcador;
    }

    get turnosVista() {
        return this.turnos.map((t) => (t.rol === 'usuario' ? { id: t.id, esUsuario: true, texto: t.texto } : this.vistaAgente(t)));
    }

    vistaAgente(turno) {
        const r = turno.respuesta || { titulo: 'A pensar', pasos: [], texto: '', blocos: [], opcoes: [], ligacoes: [] };
        const espera = turno.pensandoMs;
        const trabalhando = turno.fase === 'trabalhando';
        const pensando = trabalhando && (turno.transcurridoMs < espera || !turno.respuesta);
        const escrevendo = turno.fase === 'escrevendo';
        const listo = turno.fase === 'listo';
        const clavePasos = `${turno.id}-pasos`;
        const expandida = Boolean(this.expandidas[clavePasos]);
        const chavesFontes = [...new Set(r.pasos.map((p) => p.fonte).filter((f) => FONTES[f]))];
        let inicio = espera;
        const pasos = r.pasos.map((paso) => {
            const fin = inicio + duracao(paso);
            let estado = 'pendiente';
            if (!trabalhando || turno.transcurridoMs >= fin) {
                estado = 'hecho';
            } else if (turno.transcurridoMs >= inicio) {
                estado = 'en-curso';
            }
            inicio = fin;
            const fonte = FONTES[paso.fonte];
            const detalhe = estado === 'pendiente' ? undefined : paso.detalhe;
            return {
                id: `${turno.id}-${paso.id}`,
                titulo: paso.titulo,
                fonte: fonte ? fonte.rotulo : undefined,
                detalhe,
                temDetalhe: Boolean(detalhe),
                hecho: estado === 'hecho',
                enCurso: estado === 'en-curso',
                clase: `paso paso--${estado}`
            };
        });
        const fontes = chavesFontes.map((f) => ({
            id: `${turno.id}-f-${f}`,
            rotulo: FONTES[f].rotulo,
            icone: FONTES[f].icone
        }));
        let titulo = r.titulo;
        if (pensando) {
            titulo = 'A pensar';
        } else if (trabalhando) {
            const atual = Math.min(pasos.filter((p) => p.hecho).length + 1, pasos.length);
            titulo = `${turno.esAcao ? r.titulo : 'A analisar os dados'} · passo ${atual} de ${pasos.length}`;
        }
        const pensamentos = trabalhando || expandida ? this.pensamentos(turno, r, chavesFontes, pensando) : [];
        const verPasos = (trabalhando && !pensando) || expandida;
        const ultimo = this.turnos.length && this.turnos[this.turnos.length - 1].id === turno.id;
        const accionable = listo && ultimo && !turno.cerrado;
        const texto = turno.texto !== undefined ? turno.texto : r.texto;
        const visivel = escrevendo ? texto.slice(0, turno.mostrados) : texto;
        const blocos = listo ? (turno.blocos || r.blocos || []).map((b, i) => this.vistaBloco(b, `${turno.id}-b${i}`)) : [];
        const ligacoes = listo ? turno.ligacoes || r.ligacoes || [] : [];
        const hayConfirmacion = accionable && Boolean(r.acao) && !turno.semAcao;
        const seguintes = accionable && !hayConfirmacion ? turno.seguintes || r.seguintes || [] : [];
        return {
            id: turno.id,
            clase: `mensaje mensaje--agente${turno.falhou ? ' mensaje--erro' : ''}`,
            claseLog: `log${trabalhando ? '' : ' log--cerrado'}`,
            trabalhando,
            titulo,
            pensamentos,
            hayPensamentos: pensamentos.length > 0,
            hayPasos: r.pasos.length > 0,
            verPasos: verPasos && r.pasos.length > 0,
            pasos,
            fontes,
            hayFontes: !trabalhando && fontes.length > 0,
            clavePasos,
            ariaPasos: String(verPasos),
            etiquetaVerPasos: verPasos ? 'Ocultar passos' : 'Ver passos',
            resumenPasos: `${r.pasos.length} passos`,
            hayTexto: !trabalhando && Boolean(visivel),
            paragrafos: (visivel || '').split('\n\n').map((p, i) => ({ id: `${turno.id}-p${i}`, texto: p })),
            escrevendo,
            blocos,
            ligacoes: ligacoes.map((l) => ({ ...l, chave: `${turno.id}-l-${l.id}` })),
            hayLigacoes: ligacoes.length > 0,
            opcoes: listo ? (r.opcoes || []).map((o) => this.vistaOpcion(o, accionable)) : [],
            hayOpciones: listo && (r.opcoes || []).length > 0,
            hayConfirmacion,
            etiquetaConfirmar: r.acao ? r.acao.confirmar : 'Sim',
            seguintes: seguintes.map((s) => ({
                ...s,
                chave: `${turno.id}-s-${s.id}`,
                clase: `sugerencia seguinte${s.recomendado ? ' seguinte--recomendado' : ''}`
            })),
            haySeguintes: seguintes.length > 0,
            tituloSeguintes: seguintes.length === 1 ? 'Próximo passo' : 'Próximos passos'
        };
    }

    /** O raciocínio antes dos passos: o que o agente lê, o que percebeu do pedido e o plano. */
    pensamentos(turno, r, chavesFontes, pensando) {
        const linhas = [turno.esAcao ? 'A preparar a execução no Salesforce' : 'A ler os dados atuais no Salesforce', ...(r.raciocinio || [])];
        if (r.pasos.length) {
            const n = r.pasos.length;
            linhas.push(`Plano: ${n} ${n === 1 ? 'passo' : 'passos'} em ${enumerar(chavesFontes.map((f) => FONTES[f].rotulo))}.`);
        }
        const fatia = turno.pensandoMs / linhas.length;
        return linhas
            .map((texto, i) => {
                let estado = 'hecho';
                if (pensando && turno.transcurridoMs < (i + 1) * fatia) {
                    estado = turno.transcurridoMs >= i * fatia ? 'en-curso' : 'pendiente';
                }
                return {
                    id: `${turno.id}-r${i}`,
                    texto,
                    estado,
                    hecho: estado === 'hecho',
                    enCurso: estado === 'en-curso',
                    clase: `pensamento pensamento--${estado}`
                };
            })
            .filter((p) => p.estado !== 'pendiente');
    }

    vistaBloco(b, id) {
        const base = { id, eKpis: b.tipo === 'kpis', eTabela: b.tipo === 'tabela', eLista: b.tipo === 'lista' };
        if (b.tipo === 'kpis') {
            return { ...base, itens: b.itens.map((k) => ({ ...k, clase: `kpi${k.tom ? ' kpi--' + k.tom : ''}` })) };
        }
        if (b.tipo === 'tabela') {
            return {
                ...base,
                colunas: b.colunas.map((c, i) => ({ id: `${id}-c${i}`, rotulo: c.rotulo, clase: c.num ? 'num' : '' })),
                linhas: b.linhas.map((l, i) => ({
                    id: `${id}-r${i}`,
                    registoId: l.registoId,
                    clase: l.registoId ? 'clicavel' : '',
                    celulas: l.celulas.map((c, j) => ({
                        id: `${id}-r${i}-${j}`,
                        texto: c.texto,
                        clase: `${c.num ? 'num' : ''}${c.tom ? ' tom tom--' + c.tom : ''}`
                    }))
                }))
            };
        }
        return {
            ...base,
            itens: b.itens.map((x, i) => ({
                ...x,
                chave: `${id}-i${i}`,
                clase: `item${x.tom ? ' item--' + x.tom : ''}${x.registoId ? ' item--clicavel' : ''}`,
                temEtiqueta: Boolean(x.etiqueta)
            }))
        };
    }

    vistaOpcion(o, accionable) {
        const cifras = o.cifras || [
            { id: 'custo', texto: o.custoTexto, tom: 'custo' },
            { id: 'abaixo', texto: o.abaixoTexto, tom: 'neutro' }
        ];
        return {
            ...o,
            clase: `opcion${o.recomendada ? ' opcion--recomendada' : ''}`,
            linhas: o.linhas.map((l) => ({
                ...l,
                temDetalhe: Boolean(l.detalhe),
                clase: `opcion__linha${l.mantem ? ' opcion__linha--mantem' : ''}`
            })),
            cifras: cifras.filter((c) => c.texto).map((c) => ({ ...c, clase: CLASE_CIFRA[c.tom] || CLASE_CIFRA.neutro })),
            etiquetaBoton: o.acao.confirmar,
            varianteBoton: o.recomendada ? 'brand' : 'neutral',
            mostrarBoton: accionable
        };
    }

    // --- Manipuladores ----------------------------------------------------------------------

    manejarSugerencia(event) {
        const s = this.sugestoes.find((x) => x.id === event.currentTarget.dataset.id);
        if (s) {
            this.enviar(s.texto);
        }
    }

    manejarSeguinte(event) {
        const turno = this.turnos[this.turnos.length - 1];
        const seguintes = (turno && (turno.seguintes || (turno.respuesta && turno.respuesta.seguintes))) || [];
        const s = seguintes.find((x) => x.id === event.currentTarget.dataset.id);
        if (s) {
            this.enviar(s.texto, { tipo: s.id });
        }
    }

    manejarBorrador(event) {
        this.borrador = event.target.value;
    }

    manejarTecla(event) {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            this.manejarEnviar();
        }
    }

    manejarEnviar() {
        if (this.envioDeshabilitado) {
            return;
        }
        this.enviar(this.borrador.trim());
        this.borrador = '';
        const entrada = this.template.querySelector('.chat__entrada');
        if (entrada) {
            entrada.value = '';
        }
    }

    manejarAlternar(event) {
        const clave = event.currentTarget.dataset.clave;
        this.expandidas = { ...this.expandidas, [clave]: !this.expandidas[clave] };
    }

    manejarConfirmar() {
        if (this._pendiente && !this.agenteOcupado) {
            const acao = this._pendiente;
            this.agregarUsuario(acao.confirmar);
            this.ejecutar(acao);
        }
    }

    manejarDescartar() {
        if (!this.agenteOcupado) {
            this.enviar('Não');
        }
    }

    manejarOpcion(event) {
        const turno = this.turnos[this.turnos.length - 1];
        const opcao = turno && turno.respuesta && (turno.respuesta.opcoes || []).find((o) => o.clave === event.currentTarget.dataset.clave);
        if (!opcao || this.agenteOcupado) {
            return;
        }
        this.agregarUsuario(`${opcao.acao.confirmar} · ${opcao.titulo}`);
        this.ejecutar(opcao.acao);
    }

    manejarAbrir(event) {
        const id = event.currentTarget.dataset.registo;
        if (id) {
            this[NavigationMixin.Navigate]({ type: 'standard__recordPage', attributes: { recordId: id, actionName: 'view' } });
        }
    }

    manejarNueva() {
        this.pararReloj();
        this.turnos = [];
        this.expandidas = {};
        this._pendiente = undefined;
        this.refrescar().then(() => this.arrancar());
    }

    notificar(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    // --- Conversa ---------------------------------------------------------------------------

    agregarUsuario(texto) {
        this.cerrarAcciones();
        this._contador += 1;
        this.turnos = [...this.turnos, { id: `t${this._contador}-u`, rol: 'usuario', texto }];
    }

    /** Abre a conversa sem pedido do utilizador, nos agentes com um ponto de partida. */
    arrancar() {
        const inicio = this.config.inicio;
        if (!inicio || !this.contexto || this.turnos.length) {
            return;
        }
        this.lanzarTurno(undefined, () => Promise.resolve(responder({ tipo: inicio }, this.contexto, this.modo)));
    }

    enviar(texto, intencaoEscolhida) {
        if (this.agenteOcupado || !texto) {
            return;
        }
        this.agregarUsuario(texto);
        const intencao = intencaoEscolhida || interpretar(texto, this.modo);
        if (intencao.tipo === 'sim') {
            if (this._pendiente) {
                this.ejecutar(this._pendiente);
            } else {
                this.lanzarTurno({ titulo: 'Entendido', pasos: [], texto: 'Não tenho nenhuma ação pendente. Diz-me o que precisas.', blocos: [], opcoes: [], ligacoes: [] });
            }
            return;
        }
        // O agente volta a ler os dados enquanto «pensa», como faria uma consulta real.
        this.lanzarTurno(undefined, () => this.refrescar().then(() => responder(intencao, this.contexto, this.modo)));
    }

    ejecutar(acao) {
        this._pendiente = undefined;
        const antes = this.contexto;
        const id = this.lanzarTurno(
            { titulo: acao.titulo, pasos: acao.pasos, raciocinio: acao.raciocinio, texto: '', blocos: [], opcoes: [], ligacoes: [] },
            undefined,
            true
        );
        this.actualizarTurno(id, { esperando: true });
        executarAcao({
            modo: this.modo,
            recordId: this.recordId || null,
            acao: acao.id,
            parametros: JSON.stringify(acao.parametros || {})
        })
            .then((r) => {
                const res = resultadoAcao(acao, r, this.recordId);
                if (r && r.contexto) {
                    this.contexto = r.contexto;
                }
                const seg = res.ok
                    ? seguimento(acao, antes, this.contexto, this.modo)
                    : { texto: '', blocos: [], seguintes: proximosPassos(this.contexto) };
                this.actualizarTurno(id, {
                    esperando: false,
                    texto: [res.texto, seg.texto].filter(Boolean).join('\n\n'),
                    blocos: [...res.blocos, ...seg.blocos],
                    ligacoes: res.ligacoes,
                    seguintes: seg.seguintes,
                    falhou: !res.ok
                });
                if (res.ok) {
                    this.refrescarPagina(r.registoId);
                    this.notificar(acao.titulo.replace(/^A /, '').replace(/^\w/, (c) => c.toUpperCase()), r.mensagem, 'success');
                } else {
                    this.notificar('O agente não conseguiu', r ? r.mensagem : '', 'error');
                }
            })
            .catch((e) => {
                const mensagem = mensagemErro(e);
                this.actualizarTurno(id, {
                    esperando: false,
                    texto: `Não consegui fazer isto: ${mensagem}`,
                    seguintes: proximosPassos(this.contexto),
                    falhou: true
                });
                this.notificar('O agente não conseguiu', mensagem, 'error');
            });
    }

    refrescarPagina(outroId) {
        const ids = [this.recordId, outroId].filter(Boolean).map((recordId) => ({ recordId }));
        if (ids.length) {
            notifyRecordUpdateAvailable(ids).catch(() => {});
        }
        this.dispatchEvent(new RefreshEvent());
    }

    /** Abre um turno do agente: o raciocínio, os passos, o texto a escrever-se e os blocos. */
    lanzarTurno(respuesta, preparar, esAcao = false) {
        this.cerrarAcciones();
        this._contador += 1;
        const id = `t${this._contador}-a`;
        const pensandoMs = respuesta && !respuesta.pasos.length ? PENSANDO_CURTO_MS : PENSANDO_MS;
        this.turnos = [
            ...this.turnos,
            { id, rol: 'agente', respuesta, esAcao, fase: 'trabalhando', transcurridoMs: 0, pensandoMs, esperando: false, mostrados: 0 }
        ];
        this._desplazar = true;
        if (preparar) {
            preparar()
                .then((r) => {
                    this.actualizarTurno(id, { respuesta: r, pensandoMs: r.pasos.length ? PENSANDO_MS : PENSANDO_CURTO_MS });
                    this._pendiente = r.acao;
                })
                .catch((e) => {
                    this.actualizarTurno(id, {
                        respuesta: { titulo: 'Erro', pasos: [], texto: `Não consegui ler os dados: ${mensagemErro(e)}`, blocos: [], opcoes: [], ligacoes: [] },
                        pensandoMs: PENSANDO_CURTO_MS,
                        falhou: true
                    });
                });
        } else {
            this._pendiente = respuesta && respuesta.acao;
        }
        this.pararReloj();
        // Relógio da simulação; para no fim do turno e em disconnectedCallback.
        // eslint-disable-next-line @lwc/lwc/no-async-operation
        this._reloj = window.setInterval(() => this.avanzar(), TICK_MS);
        return id;
    }

    avanzar() {
        const turno = this.turnoActivo;
        if (!turno) {
            this.pararReloj();
            return;
        }
        const r = turno.respuesta;
        if (turno.fase === 'escrevendo') {
            const texto = turno.texto !== undefined ? turno.texto : r.texto;
            const passo = Math.max(8, Math.ceil(texto.length / ESCRITA_TICKS));
            const mostrados = turno.mostrados + passo;
            if (mostrados >= texto.length) {
                this.actualizarTurno(turno.id, { mostrados: texto.length, fase: 'listo' });
                this.pararReloj();
            } else {
                this.actualizarTurno(turno.id, { mostrados });
            }
            this._desplazar = true;
            return;
        }
        let transcurrido = turno.transcurridoMs + TICK_MS;
        if (!r) {
            this.actualizarTurno(turno.id, { transcurridoMs: Math.min(transcurrido, turno.pensandoMs - TICK_MS) });
            return;
        }
        let fin = turno.pensandoMs;
        for (const paso of r.pasos) {
            fin += duracao(paso);
            if (paso.esperaApex && turno.esperando && transcurrido >= fin) {
                transcurrido = fin - TICK_MS;
                break;
            }
        }
        const total = turno.pensandoMs + r.pasos.reduce((s, p) => s + duracao(p), 0);
        if (transcurrido >= total && !turno.esperando) {
            this.actualizarTurno(turno.id, { transcurridoMs: total, fase: 'escrevendo', mostrados: 0 });
            this._desplazar = true;
            return;
        }
        this.actualizarTurno(turno.id, { transcurridoMs: transcurrido });
    }

    cerrarAcciones() {
        this.turnos = this.turnos.map((t) => (t.rol === 'agente' && t.fase === 'listo' ? { ...t, cerrado: true } : t));
    }

    actualizarTurno(id, cambios) {
        this.turnos = this.turnos.map((t) => (t.id === id ? { ...t, ...cambios } : t));
    }

    pararReloj() {
        if (this._reloj) {
            window.clearInterval(this._reloj);
            this._reloj = undefined;
        }
    }
}
