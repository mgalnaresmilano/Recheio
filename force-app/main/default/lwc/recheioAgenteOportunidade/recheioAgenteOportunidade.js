import { LightningElement, api } from 'lwc';

export default class RecheioAgenteOportunidade extends LightningElement {
    @api recordId;
    @api disposicao = 'lateral';
}
