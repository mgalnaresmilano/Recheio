import { LightningElement, api } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { CloseActionScreenEvent } from 'lightning/actions';
import estadoProposta from '@salesforce/apex/RecheioContratoController.estadoProposta';
import criarContrato from '@salesforce/apex/RecheioContratoController.criarContrato';
import { euro, pct, numero, data, mensagemErro } from 'c/recheioFormato';

const PASSOS = [
    {
        id: 'contrato',
        icone: 'utility:contract',
        titulo: 'Contrato Cardex no CLM',
        texto: 'Record type Contract Lifecycle Management, com os preços líquidos de todos os artigos e os campos da proposta, da oportunidade e da aprovação.'
    },
    {
        id: 'clausulas',
        icone: 'utility:richtextbulletedlist',
        titulo: 'Cláusulas comerciais',
        texto: 'Cláusulas ativas da biblioteca Recheio, com os valores do contrato: vigência, pagamento, rappel e revisão de preços.'
    },
    {
        id: 'documento',
        icone: 'utility:page',
        titulo: 'Documento Word e PDF',
        texto: 'Modelo Microsoft 365 com a marca Recheio e o Anexo I do Cardex, pronto a enviar ao cliente por DocuSign.'
    }
];

export default class RecheioCriarContrato extends NavigationMixin(LightningElement) {
    estado;
    erro;
    aCriar = false;
    _recordId;

    @api
    get recordId() {
        return this._recordId;
    }

    set recordId(valor) {
        const mudou = valor && valor !== this._recordId;
        this._recordId = valor;
        if (mudou) {
            this.carregar();
        }
    }

    carregar() {
        this.erro = undefined;
        return estadoProposta({ quoteId: this._recordId })
            .then((e) => {
                this.estado = e;
            })
            .catch((e) => {
                this.erro = mensagemErro(e);
            });
    }

    get carregando() {
        return !this.estado && !this.erro;
    }

    get podeCriar() {
        return Boolean(this.estado && this.estado.podeCriar) && !this.aCriar;
    }

    get naoPodeCriar() {
        return !this.podeCriar;
    }

    get temContrato() {
        return Boolean(this.estado && this.estado.contratoId);
    }

    get bloqueado() {
        return Boolean(this.estado && !this.estado.podeCriar);
    }

    get textoContrato() {
        const e = this.estado || {};
        return [e.contratoNome, e.contratoNumero ? `n.º ${e.contratoNumero}` : null].filter(Boolean).join(' · ');
    }

    get aprovacaoClasse() {
        const a = (this.estado && this.estado.aprovacao) || '';
        if (a.startsWith('Aprovada') || a.startsWith('Dentro')) {
            return 'rch-chip rch-chip--verde';
        }
        return 'rch-chip rch-chip--amarelo';
    }

    get factos() {
        const e = this.estado;
        if (!e) {
            return [];
        }
        return [
            { id: 'total', rotulo: 'Valor anual', valor: euro(e.total), forte: true },
            { id: 'versao', rotulo: 'Versão da proposta', valor: e.versao ? `Versão ${numero(e.versao)}` : 'Versão 1' },
            { id: 'margem', rotulo: 'Margem · markup', valor: `${pct(e.margem)} · ${pct(e.markup)}` },
            { id: 'artigos', rotulo: 'Artigos do Cardex', valor: numero(e.artigos) },
            { id: 'vigencia', rotulo: 'Vigência', valor: e.inicio ? `${data(e.inicio)} a ${data(e.fim)}` : 'A partir de hoje, 12 meses' },
            { id: 'decisor', rotulo: 'Assina pelo cliente', valor: e.decisor || 'Primeiro contacto da conta' },
            { id: 'clausulas', rotulo: 'Cláusulas da biblioteca', valor: `${numero(e.clausulas)} ativas` }
        ].map((f) => ({ ...f, classe: f.forte ? 'facto facto--forte' : 'facto' }));
    }

    get passos() {
        return PASSOS;
    }

    get rotuloCriar() {
        return this.aCriar ? 'A criar…' : 'Criar contrato';
    }

    criar() {
        if (!this.podeCriar) {
            return Promise.resolve();
        }
        this.aCriar = true;
        return criarContrato({ quoteId: this._recordId })
            .then((c) => {
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Contrato criado',
                        message: `${c.nome} (n.º ${c.numero}). O documento fica pronto dentro de segundos.`,
                        variant: 'success'
                    })
                );
                this.fechar();
                this.navegar(c.id);
            })
            .catch((e) => {
                this.aCriar = false;
                this.dispatchEvent(new ShowToastEvent({ title: 'Não foi possível criar o contrato', message: mensagemErro(e), variant: 'error' }));
                return this.carregar();
            });
    }

    abrirContrato() {
        this.fechar();
        this.navegar(this.estado.contratoId);
    }

    navegar(id) {
        this[NavigationMixin.Navigate]({ type: 'standard__recordPage', attributes: { recordId: id, actionName: 'view' } });
    }

    fechar() {
        this.dispatchEvent(new CloseActionScreenEvent());
    }
}
