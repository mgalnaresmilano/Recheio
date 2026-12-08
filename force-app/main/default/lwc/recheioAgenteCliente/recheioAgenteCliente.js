import { LightningElement, api } from 'lwc';

export default class RecheioAgenteCliente extends LightningElement {
    @api recordId;
    @api disposicao = 'lateral';
}
