trigger RecheioVersaoDocumento on ContractDocumentVersion (after insert) {
    try {
        RecheioClausulasContrato.associar(Trigger.newMap.keySet());
    } catch (Exception e) {
        // A versão do documento CLM não pode falhar por causa das cláusulas associadas.
        System.debug(LoggingLevel.ERROR, 'Cláusulas associadas: ' + e.getMessage());
    }
}
