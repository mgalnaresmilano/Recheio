#!/usr/bin/env python3
"""Gera a semente Apex das atividades de demonstração (visitas, chamadas, tarefas e e-mails).

Coerente com scripts/gerar_dados_demo.py: a última visita e a próxima visita de cada conta
saem dos campos visita/proxima; a agenda de hoje tem a visita ao Café Estrela, a reunião
de renovação com a Marta Sousa e a primeira visita ao Bistrô Jardim Novo.

Saída: scripts/apex/semente_atividades.apex (apaga e recria as atividades das contas demo)
Uso: python scripts/gerar_atividades.py
"""
from __future__ import annotations

import json
import os
import sys
from datetime import timedelta

sys.path.insert(0, os.path.dirname(__file__))
import gerar_dados_demo as D  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SAIDA = os.path.join(RAIZ, "scripts", "apex", "semente_atividades.apex")
RUI = ("Rui Carvalho", "rui.carvalho@recheio.pt")
HORAS_HOJE = {"Café Estrela de Alfragide": "09:00", D.GRUPO: "11:00", "Bistrô Jardim Novo": "16:00"}
HORAS = ["09:30", "11:00", "14:30", "16:00"]


def dia(n):
    return (D.HOJE + timedelta(days=n)).isoformat()


def contacto(c, i=0):
    nome, apelido = c["contactos"][i][:2]
    return D.email(nome, apelido, c["nome"])


def morada(c):
    return f"{c['rua']}, {c['cp']} {c['cidade']}"


def evento(conta, quem, assunto, n, hora, minutos, desc, local=None):
    return dict(t="E", conta=conta, quem=quem, assunto=assunto, dia=dia(n), hora=hora, min=minutos, desc=desc,
                local=local)


def tarefa(conta, quem, assunto, n, feita, desc, chamada=False, alta=False, oportunidade=None):
    return dict(t="T", conta=conta, quem=quem, assunto=assunto, dia=dia(n), feita=feita, desc=desc,
                chamada=chamada, alta=alta, op=oportunidade)


def email(conta, quem, assunto, n, hora, entrada, corpo, oportunidade=None):
    return dict(t="M", conta=conta, quem=quem, assunto=assunto, dia=dia(n), hora=hora, entrada=entrada,
                corpo=corpo, op=oportunidade)


MOTIVO_VISITA = {
    "Restaurante": "Revisão do sortido e das quebras da semana; apresentação das novidades Masterchef.",
    "Hotelaria": "Reunião com o F&B: consumos do trimestre, ocupação prevista e encomendas de época.",
    "Catering": "Planeamento dos eventos do mês e das necessidades de congelados.",
    "Instituição": "Revisão do caderno de encargos e das ementas do trimestre.",
    "Café": "Reposição de cafés e pastelaria; demonstração de produtos de marca própria.",
    "Pastelaria": "Farinhas, manteigas e chocolate de cobertura para a época de Natal.",
    "Retalho": "Revisão do linear e dos preços de revenda.",
    "Snack-bar": "Revisão do sortido de bebidas e salgados.",
}


def genericas(c, idx):
    out = []
    quem = contacto(c)
    nome_contacto = " ".join(c["contactos"][0][:2])
    if c.get("visita") is not None and c["nome"] not in HORAS_HOJE:
        out.append(evento(c["nome"], quem, f"Visita comercial · {c['nome']}", c["visita"], HORAS[idx % 4], 60,
                          MOTIVO_VISITA.get(c["segmento"], "Visita de acompanhamento."), morada(c)))
    if c.get("visita") is not None:
        out.append(tarefa(c["nome"], quem, f"Chamada de acompanhamento · {nome_contacto}", c["visita"] - 24, True,
                          "Confirmou as encomendas da semana e pediu a tabela de promoções do mês.", chamada=True))
    if c.get("proxima") not in (None, 0):
        out.append(evento(c["nome"], quem, f"Visita comercial · {c['nome']}", c["proxima"], HORAS[(idx + 1) % 4], 60,
                          MOTIVO_VISITA.get(c["segmento"], "Visita de acompanhamento."), morada(c)))
    if c.get("estado") == "Em risco":
        out.append(tarefa(c["nome"], quem, f"Recuperar cliente · ligar a {nome_contacto}", 1, False,
                          f"Sem compras há {c['ultima']} dias e faturação a cair {abs(c['var'])} % face ao trimestre "
                          f"anterior. Concorrente provável: {c['concorrente']}.", chamada=True, alta=True))
    return out


def sabores_do_tejo(contas):
    g = contas[D.GRUPO]
    marta, pedro = contacto(g, 0), contacto(g, 1)
    belem = contas["Sabores do Tejo · Belém"]
    renov = "Renovação Cardex 2027 · Grupo Sabores do Tejo"
    c26 = "Cardex 2026 · Grupo Sabores do Tejo"
    sede = morada(g)
    return [
        evento(D.GRUPO, marta, "Negociação do Cardex 2026 com a Marta Sousa", -358, "10:00", 90,
               "Revisão das 41 linhas propostas. A Marta pediu melhor preço no bacalhau e no azeite; acordado 4,9 % de desconto médio.",
               sede),
        email(D.GRUPO, marta, "Cardex 2026 · proposta final", -352, "17:40", False,
              "Bom dia Marta,\n\nSegue em anexo a proposta final do Cardex 2026 para os três restaurantes, com as condições que "
              "acordámos na reunião: 41 artigos, preços fixos de 1 de janeiro a 31 de dezembro de 2026.\n\n"
              "Fico a aguardar a vossa confirmação.\n\nCom os melhores cumprimentos,\nRui Carvalho\nComercial HoReCa · Recheio Alfragide",
              c26),
        email(D.GRUPO, marta, "RE: Cardex 2026 · proposta final", -351, "09:12", True,
              "Olá Rui,\n\nAprovado. Podem avançar com o Cardex 2026 nestas condições.\n\nObrigada,\nMarta Sousa\n"
              "Diretora de Compras · Grupo Sabores do Tejo", c26),
        evento(D.GRUPO, marta, "Visita trimestral · Grupo Sabores do Tejo", -265, "10:30", 60,
               "Balanço do 1.º trimestre: consumo dentro do previsto; Oeiras com mais quebras em frescos.", sede),
        tarefa(D.GRUPO, pedro, "Chamada · reclamação de entrega em Oeiras (resolvida)", -196, True,
               "Faltaram 2 caixas de bacalhau na encomenda de Oeiras. Repostas no dia seguinte, sem custos.", chamada=True),
        evento(D.GRUPO, marta, "Visita trimestral · Grupo Sabores do Tejo", -170, "10:30", 60,
               "Época alta: reforço de peixe e bebidas para as esplanadas de Belém e Cascais.", sede),
        evento(D.GRUPO, contacto(belem), "Prova de produtos · Sabores do Tejo Belém", -82, "15:00", 60,
               "Prova do novo bacalhau Masterchef e do azeite Fio Dourado com o Chef António Lopes. Feedback positivo.",
               morada(belem)),
        email(D.GRUPO, pedro, "Detergentes Masterchef · proposta para os três restaurantes", -40, "12:05", False,
              "Olá Pedro,\n\nComo falámos, o Grupo ainda compra a limpeza a um fornecedor externo. A gama de Detergentes "
              "Masterchef cobre a loiça, o chão e a higiene da cozinha e pode entrar no Cardex 2027 com preço fixo.\n\n"
              "Se quiserem, deixo amostras na próxima visita.\n\nCumprimentos,\nRui Carvalho", None),
        evento(D.GRUPO, marta, "Visita trimestral · Grupo Sabores do Tejo", -14, "10:30", 60,
               "Antecipado o tema da renovação do Cardex. A Marta referiu que a Makro lhe apresentou condições em alguns artigos.",
               sede),
        email(D.GRUPO, marta, "Renovação do Cardex 2027 · pedido de revisão de preços", -6, "08:47", True,
              "Bom dia Rui,\n\nEstamos a preparar a renovação do Cardex para 2027. A Makro apresentou-nos condições melhores "
              "em três artigos e gostaríamos que a Recheio revisse estes preços:\n\n"
              "- Bacalhau postas Masterchef congelado 3 kg\n- Azeite Fio Dourado 5 L\n- Café em grão Delta Expresso Bar 1 kg\n\n"
              "Para o resto do Cardex, mantemos os mesmos artigos. Precisamos de fechar a proposta até 15 de dezembro.\n\n"
              "Obrigada,\nMarta Sousa\nDiretora de Compras · Grupo Sabores do Tejo\n213 470 200", renov),
        tarefa(D.GRUPO, marta, "Responder à Marta: bacalhau, azeite e café", 1, False,
               "Pedido de revisão de preços recebido a 22/11. Ver margem possível antes de responder.", alta=True,
               oportunidade=renov),
        tarefa(D.GRUPO, marta, "Preparar a proposta de renovação do Cardex 2027", 5, False,
               "Partir do Cardex 2026 (41 artigos). Incluir Detergentes Masterchef como venda cruzada.", alta=True,
               oportunidade=renov),
        evento(D.GRUPO, marta, "Reunião de renovação do Cardex 2027 · Marta Sousa", 0, HORAS_HOJE[D.GRUPO], 60,
               "Apresentar a primeira versão da proposta de renovação e responder ao pedido de revisão de preços.", sede),
    ]


def outras(contas):
    out = []
    cafe = contas["Café Estrela de Alfragide"]
    out.append(evento(cafe["nome"], contacto(cafe), "Visita comercial · Café Estrela de Alfragide", 0,
                      HORAS_HOJE[cafe["nome"]], 45, "Entrega de amostras Masterchef (café e pastelaria congelada).",
                      morada(cafe)))
    bistro = contas["Bistrô Jardim Novo"]
    out.append(evento(bistro["nome"], contacto(bistro), "Primeira visita · Bistrô Jardim Novo", 0,
                      HORAS_HOJE[bistro["nome"]], 60,
                      "Lead do portal B2B. Conhecer o projeto (60 lugares, abertura em janeiro) e o cartão Recheio.",
                      morada(bistro)))
    mare = contas["Marisqueira Maré Alta"]
    out.append(email(mare["nome"], contacto(mare), "Cardex 2027 · preços do peixe", -3, "19:20", True,
                     "Boa tarde Rui,\n\nRecebi a proposta. Nas gambas, no polvo e na pescada estou a pagar menos noutro "
                     "fornecedor. Consegue melhorar estas três linhas?\n\nCarlos Mendes\nMarisqueira Maré Alta",
                     "Renovação Cardex 2027 · Marisqueira Maré Alta"))
    hotel = contas["Hotel Baía Azul Cascais"]
    out.append(email(hotel["nome"], contacto(hotel), "Proposta Masterchef · gama de Detergentes", -6, "11:30", False,
                     "Caro João,\n\nSegue a proposta PRO-2026-0141 com a gama de Detergentes Masterchef e entrega "
                     "semanal no hotel.\n\nCumprimentos,\nRui Carvalho", "Venda cruzada Detergentes · Hotel Baía Azul Cascais"))
    for nome_op, conta_nome, etapa, *_ in D.OPORTUNIDADES:
        if etapa == "Proposta enviada":
            c = contas[conta_nome]
            out.append(tarefa(conta_nome, contacto(c), "Seguimento da proposta enviada", 3, False,
                              "Ligar a confirmar a receção e esclarecer dúvidas.", chamada=True, oportunidade=nome_op))
    return out


APEX = r"""// Atividades de demonstração Recheio. Apaga e recria as tarefas, eventos e e-mails das contas demo.
// Gerado por scripts/gerar_atividades.py: não editar à mão.
String dados = '__DADOS__';
Map<String, Object> raiz = (Map<String, Object>) JSON.deserializeUntyped(dados);
Set<String> nomesContas = new Set<String>();
for (Object o : (List<Object>) raiz.get('contas')) { nomesContas.add((String) o); }
Map<String, Id> contas = new Map<String, Id>();
for (Account a : [SELECT Id, Name FROM Account WHERE Name IN :nomesContas]) { contas.put(a.Name, a.Id); }
Map<String, Id> ops = new Map<String, Id>();
for (Opportunity o : [SELECT Id, Name FROM Opportunity WHERE AccountId IN :contas.values()]) { ops.put(o.Name, o.Id); }
Map<String, Contact> pessoas = new Map<String, Contact>();
for (Contact c : [SELECT Id, Email, Name FROM Contact WHERE AccountId IN :contas.values()]) { pessoas.put(c.Email, c); }
Set<Id> alvos = new Set<Id>(contas.values());
alvos.addAll(ops.values());
delete [SELECT Id FROM EmailMessage WHERE RelatedToId IN :alvos];
delete [SELECT Id FROM Task WHERE WhatId IN :alvos OR WhoId IN :pessoas.values()];
delete [SELECT Id FROM Event WHERE WhatId IN :alvos OR WhoId IN :pessoas.values()];
List<Task> tarefas = new List<Task>();
List<Event> eventos = new List<Event>();
List<EmailMessage> emails = new List<EmailMessage>();
List<Id> remetentes = new List<Id>();
String rui = (String) raiz.get('rui_nome');
String ruiEmail = (String) raiz.get('rui_email');
for (Object o : (List<Object>) raiz.get('atividades')) {
    Map<String, Object> a = (Map<String, Object>) o;
    String tipo = (String) a.get('t');
    Id quem = pessoas.containsKey((String) a.get('quem')) ? pessoas.get((String) a.get('quem')).Id : null;
    Id sobre = a.get('op') != null && ops.containsKey((String) a.get('op')) ? ops.get((String) a.get('op')) : contas.get((String) a.get('conta'));
    Date d = Date.valueOf((String) a.get('dia'));
    if (tipo == 'E') {
        List<String> hm = ((String) a.get('hora')).split(':');
        Datetime inicio = Datetime.newInstance(d, Time.newInstance(Integer.valueOf(hm[0]), Integer.valueOf(hm[1]), 0, 0));
        eventos.add(new Event(Subject = (String) a.get('assunto'), StartDateTime = inicio,
            DurationInMinutes = (Integer) a.get('min'), Location = (String) a.get('local'),
            Description = (String) a.get('desc'), WhatId = sobre, WhoId = quem));
    } else if (tipo == 'T') {
        Boolean feita = (Boolean) a.get('feita');
        tarefas.add(new Task(Subject = (String) a.get('assunto'), ActivityDate = d,
            Status = feita ? 'Completed' : 'Not Started', Priority = (Boolean) a.get('alta') ? 'High' : 'Normal',
            TaskSubtype = (Boolean) a.get('chamada') ? 'Call' : 'Task', Description = (String) a.get('desc'),
            WhatId = sobre, WhoId = quem));
    } else {
        List<String> hm = ((String) a.get('hora')).split(':');
        Datetime quando = Datetime.newInstance(d, Time.newInstance(Integer.valueOf(hm[0]), Integer.valueOf(hm[1]), 0, 0));
        Boolean entrada = (Boolean) a.get('entrada');
        Contact c = pessoas.get((String) a.get('quem'));
        emails.add(new EmailMessage(Subject = (String) a.get('assunto'), TextBody = (String) a.get('corpo'),
            HtmlBody = '<p>' + ((String) a.get('corpo')).escapeHtml4().replace('\n', '<br/>') + '</p>',
            Incoming = entrada, Status = entrada ? '1' : '3', MessageDate = quando, RelatedToId = sobre,
            FromName = entrada ? c.Name : rui, FromAddress = entrada ? c.Email : ruiEmail,
            ToAddress = entrada ? ruiEmail : c.Email));
        remetentes.add(c.Id);
    }
}
insert eventos;
insert tarefas;
insert emails;
List<EmailMessageRelation> relacoes = new List<EmailMessageRelation>();
for (Integer i = 0; i < emails.size(); i++) {
    relacoes.add(new EmailMessageRelation(EmailMessageId = emails[i].Id, RelationId = remetentes[i],
        RelationType = emails[i].Incoming ? 'FromAddress' : 'ToAddress'));
}
insert relacoes;
System.debug('ATIVIDADES eventos=' + eventos.size() + ' tarefas=' + tarefas.size() + ' emails=' + emails.size());
"""


def main():
    contas = {c["nome"]: c for c in D.CONTAS}
    atividades = sabores_do_tejo(contas) + outras(contas)
    for i, c in enumerate(D.CONTAS):
        if c["nome"] != D.GRUPO and not c.get("pai"):
            atividades += genericas(c, i)
    dados = json.dumps(dict(contas=list(contas), rui_nome=RUI[0], rui_email=RUI[1], atividades=atividades),
                       ensure_ascii=False, separators=(",", ":"))
    literal = dados.replace("\\", "\\\\").replace("'", "\\'")
    with open(SAIDA, "w", encoding="utf-8") as f:
        f.write(APEX.replace("__DADOS__", literal))
    tipos = {t: sum(1 for a in atividades if a["t"] == t) for t in "ETM"}
    print(f"eventos={tipos['E']} tarefas={tipos['T']} emails={tipos['M']} · {len(literal):,} caracteres de dados")


if __name__ == "__main__":
    main()
