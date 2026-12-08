import { LightningElement, api } from 'lwc';

export default class RecheioAgenteProposta extends LightningElement {
    @api recordId;
    @api disposicao = 'lateral';
}
