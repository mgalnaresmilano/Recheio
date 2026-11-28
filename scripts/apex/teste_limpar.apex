// Apaga os dados das provas: oportunidades e contas cujo nome começa por TESTE (as propostas vão em
// cascata), as renovações criadas a partir dos seus contratos e os contratos em Draft.
// Um contrato ativado não se apaga, não muda de estado nem de conta, e prende a conta: fica arquivado
// (sem insígnia, para a alerta de renovação o ignorar) e a conta sai do record type Recheio.
List<Contract> contratos = [SELECT Id, Name, AccountId, StatusCode FROM Contract WHERE Account.Name LIKE 'TESTE%'];
delete [SELECT Id FROM Opportunity WHERE Name LIKE 'TESTE%' OR Recheio_Cardex_Anterior__c IN :contratos];
List<Contract> rascunhos = new List<Contract>();
List<Contract> arquivados = new List<Contract>();
Set<Id> contasPresas = new Set<Id>();
for (Contract c : contratos) {
    if (c.StatusCode == 'Activated') {
        arquivados.add(new Contract(Id = c.Id, Name = ('Arquivo · ' + c.Name.removeStart('Arquivo · ')).left(80),
            Recheio_Insignia__c = null, Recheio_Renovacao__c = null));
        contasPresas.add(c.AccountId);
    } else {
        rascunhos.add(c);
    }
}
update arquivados;
delete rascunhos;
Id rtEmpresa = Schema.SObjectType.Account.getRecordTypeInfosByDeveloperName().get('Business_Account').getRecordTypeId();
List<Account> contasArquivo = new List<Account>();
for (Account a : [SELECT Id, Name FROM Account WHERE Id IN :contasPresas]) {
    contasArquivo.add(new Account(Id = a.Id, Name = ('Arquivo · ' + a.Name.removeStart('TESTE ')).left(255),
        RecordTypeId = rtEmpresa, Recheio_Cardex_Vigente__c = null, Recheio_Fim_Cardex__c = null));
}
update contasArquivo;
delete [SELECT Id FROM Account WHERE Name LIKE 'TESTE%' AND Id NOT IN :contasPresas];
System.debug('LIMPO: ' + rascunhos.size() + ' contratos apagados, ' + arquivados.size() + ' arquivados');
