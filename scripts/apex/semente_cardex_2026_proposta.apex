// Cardex 2026 do Grupo Sabores do Tejo: proposta adjudicada criada com Place Sales Transaction.
// Idempotente: não cria nada se a oportunidade já tiver proposta. Gerado por scripts/gerar_sementes.py.
Opportunity o = [SELECT Id, AccountId FROM Opportunity WHERE Name = 'Cardex 2026 · Grupo Sabores do Tejo' LIMIT 1];
if ([SELECT COUNT() FROM Quote WHERE OpportunityId = :o.Id] > 0) {
    System.debug('JA EXISTE');
    return;
}
Id quoteId = RecheioPropostaService.criar(o.Id, 'PRO-2025-0412 · Cardex 2026', new List<RecheioPropostaService.Linha>{
    new RecheioPropostaService.Linha('RCH-46551', 942, 4.49),
    new RecheioPropostaService.Linha('RCH-277726', 1398, 2.99),
    new RecheioPropostaService.Linha('RCH-626563', 678, 6.29),
    new RecheioPropostaService.Linha('RCH-278727', 7410, 0.55),
    new RecheioPropostaService.Linha('RCH-276809', 2310, 1.85),
    new RecheioPropostaService.Linha('RCH-746926', 1314, 3.19),
    new RecheioPropostaService.Linha('RCH-879894', 5742, 0.80),
    new RecheioPropostaService.Linha('RCH-847619', 564, 8.19),
    new RecheioPropostaService.Linha('RCH-842630', 216, 20.99),
    new RecheioPropostaService.Linha('RCH-664614', 594, 7.40),
    new RecheioPropostaService.Linha('RCH-868537', 768, 5.19),
    new RecheioPropostaService.Linha('RCH-872488', 660, 5.49),
    new RecheioPropostaService.Linha('RCH-908789', 462, 9.99),
    new RecheioPropostaService.Linha('RCH-908791', 576, 6.08),
    new RecheioPropostaService.Linha('RCH-101528', 264, 17.00),
    new RecheioPropostaService.Linha('RCH-467788', 1494, 3.07),
    new RecheioPropostaService.Linha('RCH-574270', 1056, 4.35),
    new RecheioPropostaService.Linha('RCH-542068', 2118, 2.17),
    new RecheioPropostaService.Linha('RCH-757615', 402, 10.50),
    new RecheioPropostaService.Linha('RCH-53376', 2430, 1.79),
    new RecheioPropostaService.Linha('RCH-953572', 912, 5.05),
    new RecheioPropostaService.Linha('RCH-904879', 744, 6.17),
    new RecheioPropostaService.Linha('RCH-757619', 642, 7.19),
    new RecheioPropostaService.Linha('RCH-614891', 4686, 0.98),
    new RecheioPropostaService.Linha('RCH-990786', 6210, 0.72),
    new RecheioPropostaService.Linha('RCH-875215', 15846, 0.29),
    new RecheioPropostaService.Linha('RCH-708978', 990, 4.65),
    new RecheioPropostaService.Linha('RCH-865246', 408, 10.95),
    new RecheioPropostaService.Linha('RCH-865306', 522, 8.77),
    new RecheioPropostaService.Linha('RCH-842060', 618, 7.10),
    new RecheioPropostaService.Linha('RCH-732851', 786, 5.62),
    new RecheioPropostaService.Linha('RCH-851557', 126, 34.60),
    new RecheioPropostaService.Linha('RCH-461168', 138, 31.90),
    new RecheioPropostaService.Linha('RCH-983280', 2100, 2.19),
    new RecheioPropostaService.Linha('RCH-977761', 636, 6.99),
    new RecheioPropostaService.Linha('RCH-874060', 84, 46.96),
    new RecheioPropostaService.Linha('RCH-842489', 210, 21.62),
    new RecheioPropostaService.Linha('RCH-749435', 14358, 0.29),
    new RecheioPropostaService.Linha('RCH-104361', 372, 12.10),
    new RecheioPropostaService.Linha('RCH-715447', 420, 10.29),
    new RecheioPropostaService.Linha('RCH-102893', 9192, 0.50)
});
System.debug('QUOTE ' + quoteId);
