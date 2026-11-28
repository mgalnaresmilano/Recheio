import { LightningElement } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { NavigationMixin } from 'lightning/navigation';
import obterEstado from '@salesforce/apex/RecheioReiniciarDemo.estado';
import executarReinicio from '@salesforce/apex/RecheioReiniciarDemo.reiniciar';
import LOGO from '@salesforce/resourceUrl/RecheioLogo';
import { mensagemErro } from 'c/recheioFormato';

export default class RecheioReiniciarDemo extends NavigationMixin(LightningElement) {
    logoUrl = LOGO;
    estado;
    passos = [];
    carregando = true;
    reiniciando = false;
    confirmar = false;
    erro;

    connectedCallback() {
        this.carregar();
    }

    async carregar() {
        this.carregando = true;
        try {
            this.estado = await obterEstado();
            this.erro = undefined;
        } catch (e) {
            this.erro = mensagemErro(e);
        } finally {
            this.carregando = false;
        }
    }

    get verificacoes() {
        return (this.estado?.verificacoes || []).map((v) => ({
            ...v,
            ponto: `rch-ponto ${v.ok ? 'rch-ponto--verde' : 'rch-ponto--vermelho'}`
        }));
    }

    get pronta() {
        return this.estado?.pronta === true;
    }

    get chipEstado() {
        return this.pronta ? 'rch-chip rch-chip--verde' : 'rch-chip rch-chip--amarelo';
    }

    get textoEstado() {
        return this.pronta ? 'Pronta para apresentar' : 'Precisa de reinício';
    }

    get temPassos() {
        return this.passos.length > 0;
    }

    get bloqueado() {
        return this.reiniciando || this.carregando;
    }

    get textoBotao() {
        return this.reiniciando ? 'A reiniciar…' : 'Reiniciar demo';
    }

    pedirConfirmacao() {
        this.confirmar = true;
    }

    cancelar() {
        this.confirmar = false;
    }

    async reiniciar() {
        this.confirmar = false;
        this.reiniciando = true;
        try {
            const r = await executarReinicio();
            this.passos = r.passos.map((texto, i) => ({ chave: `p${i}`, texto }));
            this.estado = r.estado;
            this.dispatchEvent(
                new ShowToastEvent({
                    title: r.estado.pronta ? 'Demo reiniciada' : 'Reinício incompleto',
                    message: r.estado.pronta ? 'Tudo no ponto de partida.' : 'Veja as verificações em vermelho.',
                    variant: r.estado.pronta ? 'success' : 'warning'
                })
            );
        } catch (e) {
            this.erro = mensagemErro(e);
        } finally {
            this.reiniciando = false;
        }
    }

    abrirRenovacao() {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: this.estado.renovacaoId, actionName: 'view' }
        });
    }
}
