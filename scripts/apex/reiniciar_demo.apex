// Repõe o ponto de partida da demo (o mesmo que o botão "Reiniciar demo" da página Preparar demo).
// sf apex run -o recheio -f scripts/apex/reiniciar_demo.apex
RecheioReiniciarDemo.Resultado r = RecheioReiniciarDemo.reiniciar();
for (String p : r.passos) {
    System.debug('PASSO: ' + p);
}
for (RecheioReiniciarDemo.Verificacao v : r.estado.verificacoes) {
    System.debug('VERIFICA: ' + (v.ok ? 'OK ' : 'FALHA ') + v.rotulo + ' · ' + v.detalhe);
}
System.debug('PRONTA: ' + r.estado.pronta);
