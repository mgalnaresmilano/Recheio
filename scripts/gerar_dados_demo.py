#!/usr/bin/env python3
"""Gera o plano SFDMU v5 com os dados de demonstração Recheio (fictícios).

Contas (com o Grupo Económico Sabores do Tejo), contactos, vendas mensais de 12 meses
e oportunidades em várias etapas. O Cardex 2026 e as atividades vêm das sementes Apex.

Saída: data/sfdmu/recheio-demo-data/
Uso: python scripts/gerar_dados_demo.py
"""
from __future__ import annotations

import csv
import json
import os
import random
from datetime import date, timedelta

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SAIDA = os.path.join(RAIZ, "data", "sfdmu", "recheio-demo-data")
HOJE = date(2026, 11, 28)
PRICEBOOK_LOJA = "PVP Loja Alfragide · Novembro 2026"
GRUPO = "Grupo Sabores do Tejo, Lda."
CC, MC = "Cash & Carry", "Masterchef (entrega)"

FAM = {
    "MER": "Mercearia", "CON": "Congelados", "FRU": "Frutas e legumes", "LAT": "Laticínios e ovos",
    "TAL": "Talho e charcutaria", "PEI": "Peixaria", "BEB": "Bebidas", "GAR": "Garrafeira",
    "DET": "Detergentes e higiene", "DES": "Descartáveis",
}
MARKUP = {"MER": 21, "CON": 18, "FRU": 28, "LAT": 19, "TAL": 17, "PEI": 14, "BEB": 12, "GAR": 16, "DET": 42, "DES": 45}
SAZONAL = [1.08, 0.92, 0.88, 0.95, 1.0, 1.04, 1.12, 1.18, 1.1, 1.0, 0.97, 0.93]  # dez 2025 → nov 2026


def d(dias):
    return (HOJE + timedelta(days=dias)).isoformat()


def nif(semente):
    base = [5] + [int(c) for c in f"{semente:07d}"]
    soma = sum(v * (9 - i) for i, v in enumerate(base))
    controlo = 11 - soma % 11
    return "".join(map(str, base)) + str(0 if controlo >= 10 else controlo)


def conta(nome, segmento, canal, territorio, fat12, var, familias, contactos, **kw):
    c = dict(nome=nome, segmento=segmento, canal=canal, territorio=territorio, fat12=fat12, var=var,
             familias=familias, contactos=contactos)
    c.update(kw)
    return c


# familias: códigos com o peso na faturação. contactos: (nome, apelido, cargo, telemóvel)
CONTAS = [
    conta(GRUPO, "Restaurante", CC, "Lisboa", 186400, -4, {}, [
        ("Marta", "Sousa", "Diretora de Compras", "912 345 678"),
        ("Pedro", "Sousa", "Sócio-gerente", "916 220 114"),
        ("Filipa", "Matos", "Responsável financeira", "213 470 220")],
        abc="A", estado="Ativo", loja="Alfragide", ultima=2, fim_cardex="2026-12-31", limite=40000, usado=27350,
        pagamento="30 dias", risco="Médio", concorrente="Makro", visita=-14, proxima=0, desde="2019-03-11",
        rua="Rua de São Paulo, 112", cp="1200-429", cidade="Lisboa", tel="213 470 200",
        pref="Grupo Económico com 3 restaurantes de cozinha portuguesa (Belém, Oeiras e Cascais). Compras centralizadas pela Marta Sousa, à terça e à sexta. Muito sensível ao preço do bacalhau e do azeite; pede sempre amostras antes de mudar de marca. Ainda não compra Detergentes Masterchef (usa um fornecedor de limpeza externo)."),
    conta("Sabores do Tejo · Belém", "Restaurante", CC, "Lisboa", 0, -2,
          {"PEI": 30, "MER": 24, "CON": 14, "LAT": 10, "FRU": 9, "TAL": 7, "BEB": 4, "GAR": 2},
          [("António", "Lopes", "Chefe de cozinha", "917 410 332")],
          pai=GRUPO, abc="A", estado="Ativo", loja="Alfragide", ultima=2, rua="Avenida da Índia, 34", cp="1400-038",
          cidade="Lisboa", tel="213 620 410", desde="2019-03-11", partilha=0.40),
    conta("Sabores do Tejo · Oeiras", "Restaurante", CC, "Oeiras", 0, -7,
          {"PEI": 26, "MER": 26, "CON": 16, "LAT": 10, "FRU": 10, "TAL": 8, "BEB": 4},
          [("Carla", "Nunes", "Chefe de cozinha", "918 552 017")],
          pai=GRUPO, abc="B", estado="Ativo", loja="Alfragide", ultima=3, rua="Rua Cândido dos Reis, 21", cp="2780-212",
          cidade="Oeiras", tel="214 410 875", desde="2020-06-02", partilha=0.33),
    conta("Sabores do Tejo · Cascais", "Restaurante", CC, "Cascais", 0, -3,
          {"PEI": 32, "MER": 22, "CON": 15, "LAT": 9, "FRU": 9, "TAL": 7, "BEB": 3, "GAR": 3},
          [("Duarte", "Pires", "Chefe de cozinha", "919 004 268")],
          pai=GRUPO, abc="B", estado="Ativo", loja="Alfragide", ultima=2, rua="Avenida Marginal, 8820", cp="2750-427",
          cidade="Cascais", tel="214 860 331", desde="2021-04-19", partilha=0.27),
    conta("Hotel Baía Azul Cascais", "Hotelaria", MC, "Cascais", 409600, 12,
          {"CON": 30, "LAT": 20, "MER": 18, "DET": 12, "PEI": 10, "BEB": 6, "DES": 4},
          [("João", "Pinto", "Diretor de F&B", "914 778 201"), ("Sara", "Vieira", "Economato", "214 830 660")],
          abc="A", estado="Ativo", loja="Cascais", ultima=1, limite=90000, usado=41200, pagamento="60 dias", risco="Baixo",
          concorrente="Aviludo", visita=-21, proxima=12, desde="2017-05-08", rua="Avenida Rei Humberto II de Itália, 7",
          cp="2750-800", cidade="Cascais", tel="214 830 600"),
    conta("Grupo Hotéis Atlântida", "Hotelaria", MC, "Lisboa", 684000, 3,
          {"CON": 32, "PEI": 18, "MER": 22, "LAT": 14, "DET": 8, "BEB": 6},
          [("Rita", "Almeida", "Diretora de Compras", "913 662 905"), ("Hugo", "Barros", "Chefe executivo", "916 115 470")],
          abc="A", estado="Ativo", loja="Alfragide", ultima=1, fim_cardex=d(21), limite=150000, usado=96400,
          pagamento="60 dias", risco="Médio", concorrente="Sogenave", visita=-9, proxima=5, desde="2015-02-16",
          rua="Avenida da Liberdade, 185", cp="1250-141", cidade="Lisboa", tel="213 504 100"),
    conta("Catering Atlântico", "Catering", MC, "Oeiras", 247200, -8,
          {"CON": 34, "MER": 30, "LAT": 12, "TAL": 10, "DES": 8, "DET": 6},
          [("Paulo", "Ferreira", "Gerente", "912 908 337")],
          abc="A", estado="Ativo", loja="Alfragide", ultima=4, fim_cardex=d(52), limite=50000, usado=31800,
          pagamento="30 dias", risco="Médio", concorrente="Aviludo", visita=-30, proxima=9, desde="2018-09-24",
          rua="Rua Quinta da Fonte, 3", cp="2770-192", cidade="Paço de Arcos", tel="214 260 980"),
    conta("Marisqueira Maré Alta", "Restaurante", CC, "Cascais", 41200, -27,
          {"PEI": 46, "GAR": 18, "MER": 14, "CON": 12, "BEB": 10},
          [("Carlos", "Mendes", "Proprietário", "917 220 641")],
          abc="B", estado="Em risco", loja="Alfragide", ultima=12, fim_cardex=d(9), limite=12000, usado=9800,
          pagamento="Pronto pagamento", risco="Alto", concorrente="Makro", visita=-40, proxima=2, desde="2016-07-01",
          rua="Largo da Praia da Ribeira, 2", cp="2750-642", cidade="Cascais", tel="214 868 112"),
    conta("Restaurante Flor de Sal", "Restaurante", CC, "Oeiras", 58000, -31,
          {"MER": 34, "LAT": 22, "CON": 18, "PEI": 14, "FRU": 12},
          [("Inês", "Carvalho", "Proprietária", "918 731 556")],
          abc="B", estado="Em risco", loja="Alfragide", ultima=19, fim_cardex=d(18), limite=10000, usado=4100,
          pagamento="30 dias", risco="Alto", concorrente="Garcias", visita=-55, proxima=6, desde="2020-01-13",
          rua="Rua Infante D. Henrique, 41", cp="2780-174", cidade="Oeiras", tel="214 426 090"),
    conta("Lar Residencial Bem-Estar", "Instituição", MC, "Sintra", 211600, -22,
          {"MER": 36, "LAT": 24, "DET": 14, "CON": 14, "FRU": 12},
          [("Teresa", "Lopes", "Diretora técnica", "915 330 248")],
          abc="A", estado="Em risco", loja="Sintra", ultima=6, fim_cardex=d(26), limite=30000, usado=18700,
          pagamento="60 dias", risco="Alto", concorrente="Sogenave", visita=-38, proxima=4, desde="2018-03-05",
          rua="Rua Dr. Alfredo Costa, 15", cp="2710-523", cidade="Sintra", tel="219 230 455"),
    conta("Café Estrela de Alfragide", "Café", CC, "Amadora", 14400, 5,
          {"BEB": 44, "LAT": 22, "MER": 18, "DES": 16},
          [("Luís", "Martins", "Proprietário", "916 871 033")],
          abc="C", estado="Ativo", loja="Alfragide", ultima=3, fim_cardex=d(27), limite=3000, usado=900,
          pagamento="Pronto pagamento", risco="Baixo", concorrente="Outro", visita=0, proxima=30, desde="2022-10-03",
          rua="Avenida dos Cavaleiros, 40", cp="2610-048", cidade="Alfragide", tel="214 715 220"),
    conta("Tasca do Zé Manel", "Restaurante", CC, "Lisboa", 38800, -12,
          {"MER": 32, "GAR": 24, "TAL": 18, "PEI": 14, "FRU": 12},
          [("José Manuel", "Costa", "Proprietário", "912 004 917")],
          abc="B", estado="Ativo", loja="Alfragide", ultima=5, limite=8000, usado=5200, pagamento="30 dias",
          risco="Médio", concorrente="Makro", visita=-11, proxima=1, desde="2014-11-20",
          rua="Rua dos Remédios, 92", cp="1100-449", cidade="Lisboa", tel="218 862 334"),
    conta("Pastelaria Doce Lisboa", "Pastelaria", CC, "Lisboa", 52400, 9,
          {"MER": 40, "LAT": 34, "CON": 14, "DES": 12},
          [("Sofia", "Ramos", "Gerente", "913 554 812")],
          abc="B", estado="Ativo", loja="Alfragide", ultima=1, fim_cardex=d(64), limite=9000, usado=3900,
          pagamento="30 dias", risco="Baixo", concorrente="Outro", visita=-16, proxima=20, desde="2017-08-14",
          rua="Rua Augusta, 215", cp="1100-057", cidade="Lisboa", tel="213 420 118"),
    conta("Churrasqueira Brasa Viva", "Restaurante", CC, "Sintra", 16400, -46,
          {"TAL": 48, "BEB": 26, "MER": 16, "FRU": 10},
          [("Ricardo", "Gomes", "Proprietário", "918 260 774")],
          abc="C", estado="Em risco", loja="Sintra", ultima=41, limite=5000, usado=2600, pagamento="Pronto pagamento",
          risco="Alto", concorrente="Makro", visita=-62, proxima=3, desde="2019-05-27",
          rua="Estrada de Chão de Meninos, 12", cp="2710-145", cidade="Sintra", tel="219 101 466"),
    conta("Pizzaria Forno de Lenha", "Restaurante", CC, "Oeiras", 33200, 1,
          {"LAT": 36, "MER": 32, "FRU": 14, "TAL": 10, "BEB": 8},
          [("Marco", "Oliveira", "Proprietário", "915 870 223")],
          abc="B", estado="Ativo", loja="Alfragide", ultima=4, limite=6000, usado=2100, pagamento="30 dias",
          risco="Baixo", concorrente="Garcias", visita=-8, proxima=15, desde="2021-02-08",
          rua="Avenida Salvador Allende, 66", cp="2780-163", cidade="Oeiras", tel="214 431 702"),
    conta("Hamburgueria Bairro Alto", "Restaurante", CC, "Lisboa", 47600, 4,
          {"TAL": 34, "LAT": 22, "MER": 20, "CON": 12, "BEB": 12},
          [("Tiago", "Correia", "Sócio-gerente", "914 112 806")],
          abc="B", estado="Ativo", loja="Alfragide", ultima=2, limite=8000, usado=3300, pagamento="30 dias",
          risco="Baixo", concorrente="Makro", visita=-19, proxima=10, desde="2020-09-15",
          rua="Rua da Atalaia, 45", cp="1200-041", cidade="Lisboa", tel="213 461 553"),
    conta("Mercearia Bairro Novo", "Retalho", CC, "Amadora", 24400, -29,
          {"MER": 52, "BEB": 30, "LAT": 18},
          [("Graça", "Nunes", "Proprietária", "917 605 331")],
          abc="C", estado="Em risco", loja="Amadora", ultima=15, limite=4000, usado=1800, pagamento="Pronto pagamento",
          risco="Alto", concorrente="Makro", visita=-25, proxima=None, desde="2016-04-11",
          rua="Rua Elias Garcia, 210", cp="2700-327", cidade="Amadora", tel="214 935 270"),
    conta("Snack-Bar Rossio Express", "Snack-bar", CC, "Lisboa", 18400, 15,
          {"TAL": 34, "BEB": 34, "MER": 18, "DES": 14},
          [("Bruno", "Silva", "Gerente", "912 773 590")],
          abc="C", estado="Ativo", loja="Alfragide", ultima=2, limite=3000, usado=700, pagamento="Pronto pagamento",
          risco="Baixo", concorrente="Outro", visita=-6, proxima=14, desde="2023-01-23",
          rua="Praça Dom Pedro IV, 18", cp="1100-200", cidade="Lisboa", tel="213 225 104"),
    conta("Cantinas Escolares Vale Verde", "Instituição", MC, "Sintra", 356000, -3,
          {"MER": 38, "CON": 26, "LAT": 16, "FRU": 12, "DET": 8},
          [("Helena", "Duarte", "Responsável de aprovisionamento", "915 448 120")],
          abc="A", estado="Ativo", loja="Sintra", ultima=2, limite=60000, usado=38900, pagamento="90 dias",
          risco="Médio", concorrente="Sogenave", visita=-27, proxima=8, desde="2016-09-01",
          rua="Rua Gago Coutinho, 9", cp="2725-336", cidade="Mem Martins", tel="219 205 640"),
    conta("Bistrô Jardim Novo", "Restaurante", CC, "Oeiras", 0, None, {},
          [("Diana", "Faria", "Sócia-gerente", "916 390 885")],
          abc="C", estado="Prospecto", loja="Alfragide", pagamento="Pronto pagamento", risco="Baixo",
          concorrente="Makro", proxima=0, rua="Rua Costa Pinto, 120", cp="2770-046", cidade="Paço de Arcos",
          tel="214 263 018",
          pref="Lead do portal B2B (formulário \"Torne-se cliente Recheio\"). Abre em janeiro de 2027: 60 lugares, cozinha de bistrô."),
    conta("Hotel Miradouro do Algarve", "Hotelaria", MC, "Algarve", 0, None, {},
          [("Gonçalo", "Neves", "Diretor geral", "289 588 400"), ("Beatriz", "Cunha", "Chefe executiva", "917 330 562")],
          abc="B", estado="Prospecto", loja="Albufeira", plataforma="Tavira", pagamento="30 dias", risco="Baixo",
          concorrente="Aviludo", proxima=7, rua="Estrada de Santa Eulália, 200", cp="8200-269", cidade="Albufeira",
          tel="289 588 400",
          pref="Prospecto do portal B2B: hotel de 120 quartos com reabertura em março de 2027. Pede proposta Masterchef com entrega."),
]

DOMINIOS = {GRUPO: "saboresdotejo.pt"}


def dominio(nome):
    if nome in DOMINIOS:
        return DOMINIOS[nome]
    if nome.startswith("Sabores do Tejo"):
        return DOMINIOS[GRUPO]
    limpo = "".join(ch for ch in nome.lower().replace(" ", "") if ch.isalnum())
    tr = str.maketrans("áàâãéêíóôõúç", "aaaaeeiooouc")
    return limpo.translate(tr)[:24] + ".pt"


def email(nome, apelido, conta_nome):
    tr = str.maketrans("áàâãéêíóôõúç ", "aaaaeeiooouc.")
    return f"{nome.lower().translate(tr)}.{apelido.lower().translate(tr)}@{dominio(conta_nome)}"


def meses():
    out = []
    a, m = 2025, 12
    for _ in range(12):
        out.append(date(a, m, 1))
        m += 1
        if m == 13:
            a, m = a + 1, 1
    return out


def vendas(contas):
    rnd = random.Random(2026)
    grupo = next(c for c in contas if c["nome"] == GRUPO)
    linhas, totais = [], {}
    for c in contas:
        if not c["familias"]:
            continue
        fat12 = grupo["fat12"] * c["partilha"] if c.get("pai") == GRUPO else c["fat12"]
        mc = 0 if c["canal"] == CC else 2
        peso_total = sum(c["familias"].values())
        var = (c["var"] or 0) / 100
        fatores = [SAZONAL[i] * (1 + var if i >= 9 else 1) for i in range(12)]
        escala = 12 / sum(fatores)
        for i, mes in enumerate(meses()):
            for cod, peso in c["familias"].items():
                fat = fat12 / 12 * fatores[i] * escala * peso / peso_total * rnd.uniform(0.93, 1.07)
                mk = (MARKUP[cod] - mc + rnd.uniform(-1.5, 1.5)) / 100
                custo = fat / (1 + mk)
                linhas.append([c["nome"], mes.isoformat(), FAM[cod], round(fat, 2), round(custo, 2),
                               f"VM-{chave_estavel(c['nome'])}-{mes:%Y%m}-{cod}", "EUR"])
                t = totais.setdefault(c["nome"], [0.0, 0.0, 0.0, 0.0])
                t[0] += fat
                t[1] += custo
                if i >= 9:
                    t[2] += fat
                elif i >= 6:
                    t[3] += fat
    return linhas, totais


def chave_estavel(nome):
    ascii_ = nome.upper().translate(str.maketrans("ÁÀÂÃÉÊÍÓÔÕÚÇ", "AAAAEEIOOOUC"))
    return "".join(ch for ch in ascii_ if ch.isascii() and ch.isalnum())[:20]


OPORTUNIDADES = [
    # nome, conta, etapa, fecho (dias), valor, tipo, origem, canal, artigos, markup, desconto, abaixo, aprovacao, extra
    ("Renovação Cardex 2027 · Grupo Sabores do Tejo", GRUPO, "Identificação", 22, 186400, "Renovação de Cardex",
     "Alerta de renovação", CC, 41, None, None, None, "Não requerida",
     dict(vig=("2027-01-01", "2027-12-31"), desc="Renovação do Cardex 2026 (41 artigos, 3 restaurantes). Criada pela alerta de renovação a 30 dias do fim do contrato.",
          prox="Preparar a proposta de renovação a partir do Cardex vigente")),
    ("Cardex 2026 · Grupo Sabores do Tejo", GRUPO, "Adjudicada", -350, 179800, "Renovação de Cardex",
     "Alerta de renovação", CC, 41, 18.6, 4.9, 0, "Aprovada",
     dict(vig=("2026-01-01", "2026-12-31"), desc="Cardex 2026 adjudicado em dezembro de 2025.")),
    ("Renovação Cardex 2027 · Grupo Hotéis Atlântida", "Grupo Hotéis Atlântida", "Em aprovação", 15, 690500,
     "Renovação de Cardex", "Alerta de renovação", MC, 518, 15.2, 8.4, 46, "Em aprovação",
     dict(vig=("2027-01-01", "2027-12-31"), desc="PRO-2026-0138 v3. Congelados abaixo do limiar de 17 %.")),
    ("Renovação Cardex 2027 · Marisqueira Maré Alta", "Marisqueira Maré Alta", "Em negociação", 8, 41300,
     "Renovação de Cardex", "Alerta de renovação", CC, 37, 17.1, 6.9, 2, "Aprovada",
     dict(vig=("2026-12-07", "2027-12-06"), desc="PRO-2026-0134 v2. O cliente pediu melhor preço em 3 linhas de peixe.",
          prox="Responder ao pedido de revisão de preços")),
    ("Renovação Cardex 2027 · Catering Atlântico", "Catering Atlântico", "Proposta enviada", 30, 248300,
     "Renovação de Cardex", "Alerta de renovação", MC, 276, 17.4, 6.0, 0, "Não requerida",
     dict(vig=("2027-01-20", "2028-01-19"), desc="PRO-2026-0131 enviada a 20/11.")),
    ("Venda cruzada Detergentes · Hotel Baía Azul Cascais", "Hotel Baía Azul Cascais", "Proposta enviada", 12, 412800,
     "Venda cruzada", "Visita", MC, 342, 19.4, 5.2, 0, "Não requerida",
     dict(vig=("2026-12-01", "2027-11-30"), desc="PRO-2026-0141 com modelo Masterchef. Inclui a gama de Detergentes Masterchef.")),
    ("Pedido pontual · Tasca do Zé Manel", "Tasca do Zé Manel", "Em aprovação", 5, 38900, "Pedido pontual",
     "Pedido do cliente", CC, 48, 13.7, 9.8, 5, "Em aprovação",
     dict(vig=("2026-12-01", "2027-05-31"), desc="PRO-2026-0139. Margem abaixo de 14 %: aguarda a Comercial.")),
    ("Renovação Cardex 2027 · Pastelaria Doce Lisboa", "Pastelaria Doce Lisboa", "Proposta enviada", 40, 52300,
     "Renovação de Cardex", "Alerta de renovação", CC, 64, 20.4, 4.1, 0, "Não requerida",
     dict(vig=("2027-02-01", "2028-01-31"), desc="PRO-2026-0133 enviada a 22/11.")),
    ("Pedido pontual · Pizzaria Forno de Lenha", "Pizzaria Forno de Lenha", "Em aprovação", 6, 33100, "Pedido pontual",
     "Visita", CC, 41, 16.6, 7.8, 1, "Aprovada",
     dict(vig=("2026-12-01", "2027-11-30"), desc="PRO-2026-0136 v2 aprovada por Ana Ribeiro: \"Volume compensa\". Pronta a enviar.")),
    ("Renovação Cardex 2027 · Café Estrela de Alfragide", "Café Estrela de Alfragide", "Proposta enviada", 25, 14200,
     "Renovação de Cardex", "Alerta de renovação", CC, 22, 24.1, 1.8, 0, "Não requerida",
     dict(vig=("2026-12-25", "2027-12-24"), desc="PRO-2026-0130. Amostras Masterchef entregues na visita de hoje.")),
    ("Venda cruzada · Hamburgueria Bairro Alto", "Hamburgueria Bairro Alto", "Proposta enviada", 20, 47800,
     "Venda cruzada", "Visita", CC, 55, 18.8, 4.9, 0, "Não requerida",
     dict(vig=("2026-12-01", "2027-11-30"), desc="PRO-2026-0135: queijo cheddar, molhos e pão brioche.")),
    ("Pedido pontual · Snack-Bar Rossio Express", "Snack-Bar Rossio Express", "Preparação da proposta", 14, 18400,
     "Pedido pontual", "Pedido do cliente", CC, 26, None, None, None, "Não requerida",
     dict(vig=("2026-12-15", "2027-06-14"), desc="PRO-2026-0149 em rascunho.")),
    ("Recuperação · Mercearia Bairro Novo", "Mercearia Bairro Novo", "Perdida", -14, 96500, "Renovação de Cardex",
     "Alerta de renovação", CC, 130, 12.6, 10.9, 9, "Rejeitada",
     dict(vig=("2026-12-01", "2027-11-30"), desc="PRO-2026-0123 perdida para a Makro.", perda="Preço", conc="Makro")),
    ("Novo cliente · Bistrô Jardim Novo", "Bistrô Jardim Novo", "Identificação", 35, 28000, "Novo cliente",
     "Portal B2B", CC, None, None, None, None, "Não requerida",
     dict(desc="Lead do portal \"Torne-se cliente Recheio\". Primeira visita marcada para hoje às 16:00.")),
    ("Novo cliente · Hotel Miradouro do Algarve", "Hotel Miradouro do Algarve", "Identificação", 60, 220000,
     "Novo cliente", "Portal B2B", MC, None, None, None, None, "Não requerida",
     dict(desc="Prospecto do portal B2B: 120 quartos, reabertura em março de 2027. Validar NIF e crédito antes do Cardex.")),
]


def escrever(nome, cabecalho, linhas):
    with open(os.path.join(SAIDA, nome), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cabecalho)
        w.writerows(linhas)


def main():
    os.makedirs(SAIDA, exist_ok=True)
    venda_linhas, totais = vendas(CONTAS)
    # o Grupo agrega os seus restaurantes
    g = [0.0, 0.0, 0.0, 0.0]
    for c in CONTAS:
        if c.get("pai") == GRUPO:
            for i in range(4):
                g[i] += totais[c["nome"]][i]
    totais[GRUPO] = g

    escrever("RecordType.csv", ["$$DeveloperName$SobjectType", "DeveloperName", "SobjectType"],
             [["Recheio_Cliente;Account", "Recheio_Cliente", "Account"],
              ["Recheio_Proposta_Comercial;Opportunity", "Recheio_Proposta_Comercial", "Opportunity"]])
    escrever("Pricebook2.csv", ["Name"], [[PRICEBOOK_LOJA]])

    cab_conta = ["Name", "RecordType.$$DeveloperName$SobjectType", "Parent.Name", "CurrencyIsoCode", "Phone",
                 "BillingStreet", "BillingPostalCode", "BillingCity", "BillingCountry", "ShippingStreet",
                 "ShippingPostalCode", "ShippingCity", "ShippingCountry", "Description",
                 "Recheio_NIF__c", "Recheio_Cartao__c", "Recheio_Canal__c", "Recheio_Segmento__c", "Recheio_Loja__c",
                 "Recheio_Plataforma__c", "Recheio_Territorio__c", "Recheio_Classificacao_ABC__c",
                 "Recheio_Estado_Cliente__c", "Recheio_Modo_Abastecimento__c", "Recheio_Faturacao_12M__c",
                 "Recheio_Objetivo_Anual__c", "Recheio_Variacao_YoY__c", "Recheio_Markup_Medio__c",
                 "Recheio_Ultima_Compra__c", "Recheio_Fim_Cardex__c", "Recheio_Limite_Credito__c",
                 "Recheio_Credito_Utilizado__c", "Recheio_Condicao_Pagamento__c", "Recheio_Risco_Perda__c",
                 "Recheio_Concorrente_Principal__c", "Recheio_Ultima_Visita__c", "Recheio_Proxima_Visita__c",
                 "Recheio_Cliente_Desde__c", "Recheio_Preferencias__c"]
    linhas_conta = []
    for n, c in enumerate(CONTAS, start=1):
        t = totais.get(c["nome"])
        fat12 = round(t[0], 2) if t else 0
        markup = round((t[0] / t[1] - 1) * 100, 1) if t and t[1] else None
        objetivo = round(fat12 * (1.08 if (c["var"] or 0) >= 0 else 1.15), -2) if fat12 else None
        segm = c["segmento"]
        linhas_conta.append([
            c["nome"], f"Recheio_Cliente;Account", c.get("pai", ""), "EUR", c.get("tel", ""),
            c.get("rua", ""), c.get("cp", ""), c.get("cidade", ""), "Portugal",
            c.get("rua", ""), c.get("cp", ""), c.get("cidade", ""), "Portugal",
            {"Restaurante": "Restauração", "Hotelaria": "Hotelaria"}.get(segm, segm) + f" · {c['territorio']}",
            nif(2610000 + n * 7919 % 999983), f"2350{n:09d}", c["canal"], segm, c.get("loja", "Alfragide"),
            c.get("plataforma", "Lisboa"), c["territorio"], c.get("abc", "C"), c.get("estado", "Ativo"),
            "Entrega Masterchef" if c["canal"] == MC else "Cash & Carry",
            fat12 or "", objetivo or "", c["var"] if c["var"] is not None else "", markup if markup is not None else "",
            d(-c["ultima"]) if c.get("ultima") is not None else "", c.get("fim_cardex", ""),
            c.get("limite", ""), c.get("usado", ""), c.get("pagamento", ""), c.get("risco", ""),
            c.get("concorrente", ""), d(c["visita"]) if c.get("visita") is not None else "",
            d(c["proxima"]) if c.get("proxima") is not None else "", c.get("desde", ""), c.get("pref", ""),
        ])
    escrever("Account.csv", cab_conta, linhas_conta)

    linhas_contacto = []
    for c in CONTAS:
        for nome, apelido, cargo, tel in c["contactos"]:
            movel = tel if tel.startswith("9") else ""
            fixo = c.get("tel", "") if movel else tel
            linhas_contacto.append([nome, apelido, email(nome, apelido, c["nome"]), cargo, fixo, movel, c["nome"], "EUR"])
    escrever("Contact.csv", ["FirstName", "LastName", "Email", "Title", "Phone", "MobilePhone", "Account.Name",
                             "CurrencyIsoCode"], linhas_contacto)

    escrever("Recheio_Venda_Mensal__c.csv", ["Conta__r.Name", "Mes__c", "Familia__c", "Faturacao__c", "Custo__c",
                                             "Chave__c", "CurrencyIsoCode"], venda_linhas)

    linhas_op = []
    for (nome, conta_nome, etapa, fecho, valor, tipo, origem, canal, artigos, mk, desc, abaixo, aprov, x) in OPORTUNIDADES:
        vig = x.get("vig", ("", ""))
        linhas_op.append([nome, conta_nome, "Recheio_Proposta_Comercial;Opportunity", etapa, d(fecho), valor,
                          PRICEBOOK_LOJA, "EUR", x.get("desc", ""), x.get("prox", ""), tipo, origem, canal, "Alfragide",
                          vig[0], vig[1], artigos or "", mk if mk is not None else "",
                          desc if desc is not None else "", abaixo if abaixo is not None else "", aprov,
                          x.get("perda", ""), x.get("conc", "")])
    escrever("Opportunity.csv", ["Name", "Account.Name", "RecordType.$$DeveloperName$SobjectType", "StageName",
                                 "CloseDate", "Amount", "Pricebook2.Name", "CurrencyIsoCode", "Description",
                                 "NextStep", "Recheio_Tipo__c", "Recheio_Origem__c", "Recheio_Canal__c",
                                 "Recheio_Loja__c", "Recheio_Vigencia_Inicio__c", "Recheio_Vigencia_Fim__c",
                                 "Recheio_N_Artigos__c", "Recheio_Markup_Previsto__c", "Recheio_Desconto_Medio__c",
                                 "Recheio_Linhas_Abaixo_Limiar__c", "Recheio_Estado_Aprovacao__c",
                                 "Recheio_Motivo_Perda__c", "Recheio_Concorrente__c"], linhas_op)

    campos_conta = ", ".join(x for x in cab_conta if "." not in x) + ", RecordTypeId, ParentId"
    plano = {
        "objects": [
            {"query": "SELECT DeveloperName, SobjectType FROM RecordType WHERE DeveloperName IN ('Recheio_Cliente', 'Recheio_Proposta_Comercial')",
             "operation": "Readonly", "externalId": "DeveloperName;SobjectType"},
            {"query": f"SELECT Name FROM Pricebook2 WHERE Name = '{PRICEBOOK_LOJA}'",
             "operation": "Readonly", "externalId": "Name"},
            {"query": f"SELECT {campos_conta} FROM Account WHERE RecordType.DeveloperName = 'Recheio_Cliente' ORDER BY Name ASC",
             "operation": "Upsert", "externalId": "Name"},
            {"query": "SELECT FirstName, LastName, Email, Title, Phone, MobilePhone, AccountId, CurrencyIsoCode FROM Contact "
                      "WHERE Account.RecordType.DeveloperName = 'Recheio_Cliente' ORDER BY Email ASC",
             "operation": "Upsert", "externalId": "Email"},
            {"query": "SELECT Conta__c, Mes__c, Familia__c, Faturacao__c, Custo__c, Chave__c, CurrencyIsoCode "
                      "FROM Recheio_Venda_Mensal__c ORDER BY Chave__c ASC",
             "operation": "Upsert", "externalId": "Chave__c"},
            {"query": "SELECT Name, AccountId, RecordTypeId, StageName, CloseDate, Amount, Pricebook2Id, CurrencyIsoCode, "
                      "Description, NextStep, Recheio_Tipo__c, Recheio_Origem__c, Recheio_Canal__c, Recheio_Loja__c, "
                      "Recheio_Vigencia_Inicio__c, Recheio_Vigencia_Fim__c, Recheio_N_Artigos__c, Recheio_Markup_Previsto__c, "
                      "Recheio_Desconto_Medio__c, Recheio_Linhas_Abaixo_Limiar__c, Recheio_Estado_Aprovacao__c, "
                      "Recheio_Motivo_Perda__c, Recheio_Concorrente__c FROM Opportunity "
                      "WHERE RecordType.DeveloperName = 'Recheio_Proposta_Comercial' ORDER BY Name ASC",
             "operation": "Upsert", "externalId": "Name"},
        ],
        "apiVersion": "68.0",
        "excludeIdsFromCSVFiles": "true",
        "orgs": [],
    }
    with open(os.path.join(SAIDA, "export.json"), "w", encoding="utf-8") as f:
        json.dump(plano, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"{len(linhas_conta)} contas, {len(linhas_contacto)} contactos, {len(venda_linhas)} vendas mensais, "
          f"{len(linhas_op)} oportunidades")


if __name__ == "__main__":
    main()
