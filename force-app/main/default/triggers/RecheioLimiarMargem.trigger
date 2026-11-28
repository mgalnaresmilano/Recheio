trigger RecheioLimiarMargem on Recheio_Limiar_Margem__c (after insert, after update, after delete) {
    Set<String> familias = new Set<String>();
    for (Recheio_Limiar_Margem__c r : Trigger.isDelete ? Trigger.old : Trigger.new) {
        familias.add(r.Familia__c);
    }
    RecheioMargemService.recalcularPropostasAbertas(familias);
}
