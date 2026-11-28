// Apaga os dados das provas (oportunidades e contas cujo nome começa por TESTE; as propostas vão em cascata).
delete [SELECT Id FROM Opportunity WHERE Name LIKE 'TESTE%'];
delete [SELECT Id FROM Account WHERE Name LIKE 'TESTE%'];
System.debug('LIMPO');
