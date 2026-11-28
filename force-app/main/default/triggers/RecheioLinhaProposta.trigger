trigger RecheioLinhaProposta on QuoteLineItem (before insert, before update) {
    RecheioMargemService.calcular(Trigger.new);
}
