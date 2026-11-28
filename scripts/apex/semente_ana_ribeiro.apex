// Ana Ribeiro (A Comercial): utilizadora aprovadora, membro do grupo A_Comercial com o admin.
// Idempotente. O e-mail é o do admin para as notificações chegarem a quem faz a demo.
User admin = [SELECT Id, Email FROM User WHERE Id = :UserInfo.getUserId()];
String username = 'ana.ribeiro.' + String.valueOf(UserInfo.getOrganizationId()).left(15).toLowerCase() + '@recheio.demo';
List<User> existentes = [SELECT Id FROM User WHERE Username = :username];
User ana;
if (existentes.isEmpty()) {
    ana = new User(FirstName = 'Ana', LastName = 'Ribeiro', Alias = 'aribeiro', Username = username,
        Email = admin.Email, Title = 'Diretora Comercial', Department = 'A Comercial', CompanyName = 'Recheio',
        ProfileId = [SELECT Id FROM Profile WHERE Name = 'Standard User'].Id,
        TimeZoneSidKey = 'Europe/Lisbon', LocaleSidKey = 'pt_PT', LanguageLocaleKey = 'en_US',
        EmailEncodingKey = 'UTF-8', DefaultCurrencyIsoCode = 'EUR', CurrencyIsoCode = 'EUR');
    insert ana;
} else {
    ana = existentes[0];
}
Group g = [SELECT Id FROM Group WHERE DeveloperName = 'A_Comercial' AND Type = 'Regular'];
Set<Id> membros = new Set<Id>();
for (GroupMember m : [SELECT UserOrGroupId FROM GroupMember WHERE GroupId = :g.Id]) { membros.add(m.UserOrGroupId); }
List<GroupMember> novos = new List<GroupMember>();
for (Id u : new List<Id>{ ana.Id, admin.Id }) {
    if (!membros.contains(u)) { novos.add(new GroupMember(GroupId = g.Id, UserOrGroupId = u)); }
}
insert novos;
Set<Id> atribuidos = new Set<Id>();
for (PermissionSetAssignment a : [SELECT PermissionSetId FROM PermissionSetAssignment WHERE AssigneeId = :ana.Id]) { atribuidos.add(a.PermissionSetId); }
List<PermissionSetAssignment> psa = new List<PermissionSetAssignment>();
for (PermissionSet ps : [SELECT Id FROM PermissionSet WHERE Name IN ('Recheio_Aprovador', 'Recheio_Demo', 'RLM_Approvals')]) {
    if (!atribuidos.contains(ps.Id)) { psa.add(new PermissionSetAssignment(AssigneeId = ana.Id, PermissionSetId = ps.Id)); }
}
insert psa;
System.debug('ANA ' + ana.Id + ' membros+' + novos.size() + ' permissoes+' + psa.size());
