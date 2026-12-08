import { LightningElement, api } from 'lwc';

export default class RecheioAgenteTerritorio extends LightningElement {
    @api disposicao = 'lateral';
    @api nomeComercial;
}
