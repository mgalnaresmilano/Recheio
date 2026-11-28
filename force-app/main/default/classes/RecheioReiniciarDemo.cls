/**
 * @description Devolve a org ao ponto de partida da demo: a renovação do Grupo Sabores do Tejo em
 *              Identificação, sem propostas nem aprovações, o Grupo no Cardex 2026, o limiar do
 *              azeite da política de origem, sem registos criados pelos agentes e com a reunião com
 *              a Marta no dia de hoje.
 */
public with sharing class RecheioReiniciarDemo {
    @TestVisible
    private static final String GRUPO = 'Grupo Sabores do Tejo, Lda.';
    @TestVisible
    private static final String CARDEX_BASE = 'Cardex 2026 · Grupo Sabores do Tejo';
    @TestVisible
    private static final String RENOVACAO = 'Renovação Cardex 2027 · Grupo Sabores do Tejo';
    @TestVisible
    private static final String REUNIAO = 'Reunião de renovação do Cardex 2027 · Marta Sousa';
    @TestVisible
    private static final String CHAVE_AZEITE = 'RCH-LIM-CC-MER-AZEITE';
    private static final Decimal AZEITE_VERDE = 17;
    private static final Decimal AZEITE_VERMELHO = 14;
    private static final Decimal AZEITE_DESCONTO = 10;
    private static final String ETAPA_INICIAL = 'Identificação';
    private static final String SEM_APROVACAO = 'Não requerida';
    private static final Decimal VALOR_RENOVACAO = 186400;
    private static final Integer DIAS_FECHO = 22;
    private static final String PROXIMO_PASSO = 'Preparar a proposta de renovação a partir do Cardex vigente';
    private static final String ARQUIVO = 'Arquivo · ';
    private static final String RT_CLIENTE = 'Recheio_Cliente';

    /** @description Erro funcional mostrado no LWC. */
    public class RecheioReiniciarException extends Exception {}

    /** @description Uma verificação do ponto de partida. */
    public class Verificacao {
        @AuraEnabled public String id;
        @AuraEnabled public String rotulo;
        @AuraEnabled public Boolean ok;
        @AuraEnabled public String detalhe;

        Verificacao(String id, String rotulo, Boolean ok, String detalhe) {
            this.id = id;
            this.rotulo = rotulo;
            this.ok = ok;
            this.detalhe = detalhe;
        }
    }

    /** @description Estado da demo face ao ponto de partida. */
    public class Estado {
        @AuraEnabled public Boolean pronta = true;
        @AuraEnabled public List<Verificacao> verificacoes = new List<Verificacao>();
        @AuraEnabled public Id renovacaoId;

        void add(String id, String rotulo, Boolean ok, String detalhe) {
            verificacoes.add(new Verificacao(id, rotulo, ok, detalhe));
            pronta = pronta && ok;
        }
    }

    /** @description Resultado do reinício: o que foi feito e o estado final. */
    public class Resultado {
        @AuraEnabled public List<String> passos = new List<String>();
        @AuraEnabled public Estado estado;
    }

    private class Base {
        Account grupo;
        Contract cardex;
        Opportunity renovacao;
    }

    /**
     * @description Verifica se a org está no ponto de partida da demo.
     * @return estado com uma linha por verificação
     */
    @AuraEnabled
    public static Estado estado() {
        try {
            return verificar(base());
        } catch (RecheioReiniciarException e) {
            throw erro(e.getMessage());
        }
    }

    /**
     * @description Reinicia a demo.
     * @return passos executados e estado final
     */
    @AuraEnabled
    public static Resultado reiniciar() {
        Base b;
        try {
            b = base();
        } catch (RecheioReiniciarException e) {
            throw erro(e.getMessage());
        }
        Resultado r = new Resultado();
        List<Opportunity> doAgente = renovacoesDoAgente();
        Set<Id> oportunidades = new Set<Id>{ b.renovacao.Id };
        for (Opportunity o : doAgente) {
            oportunidades.add(o.Id);
        }
        Map<Id, Quote> propostas = new Map<Id, Quote>([SELECT Id FROM Quote WHERE OpportunityId IN :oportunidades]);

        Integer canceladas = cancelarAprovacoes(propostas.keySet());
        if (canceladas > 0) {
            r.passos.add(contagem(canceladas, 'aprovação pendente cancelada', 'aprovações pendentes canceladas'));
        }
        Integer arquivados = arquivarCardexDeEnsaio(b, propostas.keySet());
        if (arquivados > 0) {
            r.passos.add(contagem(arquivados, 'Cardex de ensaio arquivado', 'Cardex de ensaio arquivados'));
        }
        Integer documentos = apagarDocumentos(propostas.keySet());
        if (documentos > 0) {
            r.passos.add(contagem(documentos, 'documento gerado apagado', 'documentos gerados apagados'));
        }
        if (!propostas.isEmpty()) {
            delete propostas.values();
            r.passos.add(contagem(propostas.size(), 'proposta apagada', 'propostas apagadas'));
        }
        List<Task> tarefas = tarefasDoAgente();
        if (!tarefas.isEmpty()) {
            delete tarefas;
            r.passos.add(contagem(tarefas.size(), 'tarefa do agente apagada', 'tarefas do agente apagadas'));
        }
        if (!doAgente.isEmpty()) {
            delete doAgente;
            r.passos.add(contagem(doAgente.size(), 'renovação aberta pelo agente apagada', 'renovações abertas pelo agente apagadas'));
        }

        update new Opportunity(
            Id = b.renovacao.Id,
            StageName = ETAPA_INICIAL,
            Amount = VALOR_RENOVACAO,
            CloseDate = Date.today().addDays(DIAS_FECHO),
            NextStep = PROXIMO_PASSO,
            Recheio_Estado_Aprovacao__c = SEM_APROVACAO,
            Recheio_Resumo_Agente__c = null,
            Recheio_Markup_Previsto__c = null,
            Recheio_Desconto_Medio__c = null,
            Recheio_Linhas_Abaixo_Limiar__c = null
        );
        r.passos.add('Renovação de volta a ' + ETAPA_INICIAL + ', sem aprovação nem resumo');

        List<Account> contas = new List<Account>();
        for (Account a : [SELECT Id FROM Account WHERE Id = :b.grupo.Id OR ParentId = :b.grupo.Id]) {
            contas.add(new Account(Id = a.Id, Recheio_Cardex_Vigente__c = b.cardex.Id, Recheio_Fim_Cardex__c = b.cardex.EndDate));
        }
        update contas;
        update new Contract(Id = b.cardex.Id, Recheio_Renovacao__c = b.renovacao.Id);
        r.passos.add('Grupo e restaurantes ligados ao ' + CARDEX_BASE);

        if (reporAzeite()) {
            r.passos.add('Limiar do azeite reposto em ' + AZEITE_VERDE + ' % / ' + AZEITE_VERMELHO + ' %');
        }
        Integer dias = reprogramarAgenda(b.grupo.Id);
        if (dias != 0) {
            r.passos.add('Agenda reprogramada ' + (dias > 0 ? '+' : '') + dias + ' dias: a reunião com a Marta é hoje');
        }
        r.estado = verificar(base());
        return r;
    }

    // --- Passos ------------------------------------------------------------------------------

    private static Base base() {
        Base b = new Base();
        List<Account> grupos = [SELECT Id FROM Account WHERE Name = :GRUPO LIMIT 1];
        if (grupos.isEmpty()) {
            throw new RecheioReiniciarException('Não encontrei a conta ' + GRUPO + '. Carregue os dados da demo.');
        }
        b.grupo = grupos[0];
        List<Contract> cardex = [
            SELECT Id, EndDate FROM Contract WHERE AccountId = :b.grupo.Id AND Name = :CARDEX_BASE LIMIT 1
        ];
        if (cardex.isEmpty()) {
            throw new RecheioReiniciarException('Não encontrei o ' + CARDEX_BASE + '.');
        }
        b.cardex = cardex[0];
        List<Opportunity> renovacoes = [
            SELECT Id, StageName, Recheio_Estado_Aprovacao__c, Recheio_Resumo_Agente__c
            FROM Opportunity WHERE AccountId = :b.grupo.Id AND Name = :RENOVACAO
            ORDER BY CreatedDate ASC LIMIT 1
        ];
        if (renovacoes.isEmpty()) {
            throw new RecheioReiniciarException('Não encontrei a oportunidade ' + RENOVACAO + '.');
        }
        b.renovacao = renovacoes[0];
        return b;
    }

    // Os registos criados pelos agentes trazem o marcador na descrição, que o SOQL não filtra.
    private static List<Task> tarefasDoAgente() {
        List<Task> out = new List<Task>();
        for (Task t : [SELECT Id, Description FROM Task WHERE CreatedDate = LAST_N_DAYS:90 LIMIT 2000]) {
            if (doAgente(t.Description)) {
                out.add(t);
            }
        }
        return out;
    }

    private static List<Opportunity> renovacoesDoAgente() {
        List<Opportunity> out = new List<Opportunity>();
        for (Opportunity o : [SELECT Id, Description FROM Opportunity WHERE CreatedDate = LAST_N_DAYS:90 AND Name LIKE 'Renovação%' LIMIT 2000]) {
            if (doAgente(o.Description)) {
                out.add(o);
            }
        }
        return out;
    }

    private static Boolean doAgente(String descricao) {
        return descricao != null && descricao.startsWith(RecheioAgenteContexto.MARCADOR);
    }

    private static Integer cancelarAprovacoes(Set<Id> propostas) {
        if (propostas.isEmpty()) {
            return 0;
        }
        List<ApprovalSubmission> pendentes = [
            SELECT Id FROM ApprovalSubmission WHERE RelatedRecordId IN :propostas AND Status = 'InProgress'
        ];
        for (ApprovalSubmission s : pendentes) {
            cancelar(s.Id);
        }
        return pendentes.size();
    }

    @TestVisible
    private static void cancelar(Id submissaoId) {
        if (Test.isRunningTest()) {
            return;
        }
        Invocable.Action a = Invocable.Action.createStandardAction('cancelApprovalSubmission');
        a.setInvocationParameter('approvalSubmissionId', String.valueOf(submissaoId));
        a.setInvocationParameter('comments', 'Reinício da demo');
        Invocable.Action.Result res = a.invoke()[0];
        if (!res.isSuccess()) {
            throw erro('Não consegui cancelar a aprovação ' + submissaoId + ': ' + res.getErrors());
        }
    }

    /**
     * Um contrato ativado não se apaga, não muda de estado nem de conta, e os seus preços também não
     * se apagam: o Cardex do ensaio fica arquivado e sem insígnia. Os preços deixam de contar porque
     * as propostas só os usam através do PricingContractId, que vem do Cardex vigente da conta.
     */
    private static Integer arquivarCardexDeEnsaio(Base b, Set<Id> propostas) {
        List<Contract> ensaio = [
            SELECT Id, Name, Status FROM Contract
            WHERE AccountId = :b.grupo.Id AND Id != :b.cardex.Id AND (NOT Name LIKE 'Arquivo%')
              AND (SourceQuoteId IN :propostas OR SourceOpportunityId = :b.renovacao.Id OR Name LIKE 'Cardex 2027%')
        ];
        if (ensaio.isEmpty()) {
            return 0;
        }
        List<Contract> rascunhos = new List<Contract>();
        List<Contract> arquivados = new List<Contract>();
        for (Contract c : ensaio) {
            if (c.Status != 'Activated') {
                rascunhos.add(c);
                continue;
            }
            arquivados.add(new Contract(
                Id = c.Id,
                Name = (ARQUIVO + c.Name).left(80),
                Recheio_Insignia__c = null,
                Recheio_Renovacao__c = null,
                Recheio_N_Artigos__c = 0,
                Recheio_Valor_Anual__c = 0
            ));
        }
        update arquivados;
        // A ligação à proposta de ensaio pode estar bloqueada num contrato ativado; não impede apagar a proposta.
        List<Contract> semOrigem = new List<Contract>();
        for (Contract c : arquivados) {
            semOrigem.add(new Contract(Id = c.Id, SourceQuoteId = null));
        }
        Database.update(semOrigem, false);
        delete rascunhos;
        return ensaio.size();
    }

    private static Integer apagarDocumentos(Set<Id> propostas) {
        if (propostas.isEmpty()) {
            return 0;
        }
        Set<Id> docs = new Set<Id>();
        for (ContentDocumentLink l : [SELECT ContentDocumentId FROM ContentDocumentLink WHERE LinkedEntityId IN :propostas]) {
            docs.add(l.ContentDocumentId);
        }
        if (docs.isEmpty()) {
            return 0;
        }
        delete [SELECT Id FROM ContentDocument WHERE Id IN :docs];
        return docs.size();
    }

    private static Boolean reporAzeite() {
        List<Recheio_Limiar_Margem__c> ls = [
            SELECT Id, Verde__c, Vermelho__c, Desconto_Maximo__c, Ativo__c FROM Recheio_Limiar_Margem__c
            WHERE Chave__c = :CHAVE_AZEITE LIMIT 1
        ];
        if (ls.isEmpty()) {
            return false;
        }
        Recheio_Limiar_Margem__c l = ls[0];
        if (l.Verde__c == AZEITE_VERDE && l.Vermelho__c == AZEITE_VERMELHO && l.Desconto_Maximo__c == AZEITE_DESCONTO && l.Ativo__c) {
            return false;
        }
        update new Recheio_Limiar_Margem__c(
            Id = l.Id, Verde__c = AZEITE_VERDE, Vermelho__c = AZEITE_VERMELHO, Desconto_Maximo__c = AZEITE_DESCONTO, Ativo__c = true
        );
        return true;
    }

    /**
     * Desloca as atividades e as datas comerciais das contas da demo para que a reunião com a
     * Marta caia hoje; o resto da agenda mantém a distância a essa reunião.
     */
    @TestVisible
    private static Integer reprogramarAgenda(Id grupoId) {
        Integer dias = diasDesfasamento(grupoId);
        if (dias == null || dias == 0) {
            return 0;
        }
        List<Event> eventos = new List<Event>();
        for (Event e : [
            SELECT Id, StartDateTime, EndDateTime, IsAllDayEvent, ActivityDate
            FROM Event WHERE Account.RecordType.DeveloperName = :RT_CLIENTE
        ]) {
            eventos.add(e.IsAllDayEvent
                ? new Event(Id = e.Id, ActivityDate = e.ActivityDate.addDays(dias))
                : new Event(Id = e.Id, StartDateTime = e.StartDateTime.addDays(dias), EndDateTime = e.EndDateTime.addDays(dias)));
        }
        update eventos;
        List<Task> tarefas = new List<Task>();
        for (Task t : [
            SELECT Id, ActivityDate FROM Task WHERE Account.RecordType.DeveloperName = :RT_CLIENTE AND ActivityDate != null
        ]) {
            tarefas.add(new Task(Id = t.Id, ActivityDate = t.ActivityDate.addDays(dias)));
        }
        update tarefas;
        List<Account> contas = new List<Account>();
        for (Account a : [
            SELECT Id, Recheio_Ultima_Compra__c, Recheio_Ultima_Visita__c, Recheio_Proxima_Visita__c
            FROM Account WHERE RecordType.DeveloperName = :RT_CLIENTE
        ]) {
            contas.add(new Account(
                Id = a.Id,
                Recheio_Ultima_Compra__c = a.Recheio_Ultima_Compra__c?.addDays(dias),
                Recheio_Ultima_Visita__c = a.Recheio_Ultima_Visita__c?.addDays(dias),
                Recheio_Proxima_Visita__c = a.Recheio_Proxima_Visita__c?.addDays(dias)
            ));
        }
        update contas;
        List<Opportunity> abertas = new List<Opportunity>();
        for (Opportunity o : [
            SELECT Id, CloseDate FROM Opportunity
            WHERE Account.RecordType.DeveloperName = :RT_CLIENTE AND IsClosed = false AND Name != :RENOVACAO
        ]) {
            abertas.add(new Opportunity(Id = o.Id, CloseDate = o.CloseDate.addDays(dias)));
        }
        update abertas;
        return dias;
    }

    private static Integer diasDesfasamento(Id grupoId) {
        List<Event> reunioes = [
            SELECT StartDateTime FROM Event WHERE AccountId = :grupoId AND Subject = :REUNIAO ORDER BY CreatedDate ASC LIMIT 1
        ];
        if (reunioes.isEmpty()) {
            return null;
        }
        return reunioes[0].StartDateTime.date().daysBetween(Date.today());
    }

    // --- Verificação -------------------------------------------------------------------------

    private static Estado verificar(Base b) {
        Estado e = new Estado();
        e.renovacaoId = b.renovacao.Id;
        Integer nPropostas = [SELECT COUNT() FROM Quote WHERE OpportunityId = :b.renovacao.Id];
        e.add('renovacao', 'Renovação em ' + ETAPA_INICIAL + ', sem propostas',
            b.renovacao.StageName == ETAPA_INICIAL && nPropostas == 0,
            b.renovacao.StageName + ' · ' + contagem(nPropostas, 'proposta', 'propostas'));
        e.add('aprovacao', 'Sem aprovação nem resumo do agente',
            b.renovacao.Recheio_Estado_Aprovacao__c == SEM_APROVACAO && String.isBlank(b.renovacao.Recheio_Resumo_Agente__c),
            String.valueOf(b.renovacao.Recheio_Estado_Aprovacao__c));
        Account g = [SELECT Recheio_Cardex_Vigente__c, Recheio_Cardex_Vigente__r.Name FROM Account WHERE Id = :b.grupo.Id];
        e.add('cardex', 'Grupo no ' + CARDEX_BASE, g.Recheio_Cardex_Vigente__c == b.cardex.Id,
            g.Recheio_Cardex_Vigente__r != null ? g.Recheio_Cardex_Vigente__r.Name : 'sem Cardex');
        List<Recheio_Limiar_Margem__c> az = [
            SELECT Verde__c, Vermelho__c FROM Recheio_Limiar_Margem__c WHERE Chave__c = :CHAVE_AZEITE LIMIT 1
        ];
        Boolean azeiteOk = !az.isEmpty() && az[0].Verde__c == AZEITE_VERDE && az[0].Vermelho__c == AZEITE_VERMELHO;
        e.add('azeite', 'Limiar do azeite em ' + AZEITE_VERDE + ' % / ' + AZEITE_VERMELHO + ' %', azeiteOk,
            az.isEmpty() ? 'sem limiar' : numero(az[0].Verde__c) + ' % / ' + numero(az[0].Vermelho__c) + ' %');
        Integer nAgente = tarefasDoAgente().size() + renovacoesDoAgente().size();
        e.add('agente', 'Sem registos criados pelos agentes', nAgente == 0, contagem(nAgente, 'registo', 'registos'));
        Integer dias = diasDesfasamento(b.grupo.Id);
        e.add('agenda', 'Reunião com a Marta hoje', dias == 0,
            dias == null ? 'sem reunião' : (dias == 0 ? 'hoje' : 'há ' + Math.abs(dias) + ' dias de desfasamento'));
        return e;
    }

    private static String numero(Decimal d) {
        return d == null ? '—' : d.stripTrailingZeros().toPlainString().replace('.', ',');
    }

    private static String contagem(Integer n, String um, String varios) {
        return n + ' ' + (n == 1 ? um : varios);
    }

    private static AuraHandledException erro(String mensagem) {
        AuraHandledException e = new AuraHandledException(mensagem);
        e.setMessage(mensagem);
        return e;
    }
}
