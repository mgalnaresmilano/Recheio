"""Fonte única dos artigos da demo Recheio.

Custo (PC fatura) e PVP de novembro vêm do maestro do cliente
("Exemplo de configuração de preços.xlsx", folha Novembro) quando o artigo
existe; o preço Cardex 2026 vem da proposta real ("Exemplo de proposta a
enviar ao cliente.xlsx"). Os artigos sem dados no maestro levam valores
inventados, coerentes com a família.

O resultado materializado fica em ``scripts/catalogo_dados.json`` para que a
geração não dependa dos Excel (que não se versionam).
"""
from __future__ import annotations

import json
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
DADOS = os.path.join(AQUI, "catalogo_dados.json")
MAESTRO = os.path.expanduser("~/Desktop/Exemplo de configuração de preços.xlsx")

MOEDA = "EUR"
COST_BOOK = "Standard Cost Book"
STANDARD_PRICEBOOK = "Standard Price Book;true"
PRICEBOOK_LOJA = "PVP Loja Alfragide · Novembro 2026"
EFFECTIVE_FROM = "2026-01-01T00:00:00.000+0000"
PSM = ("One-Time", "OneTime")

CATALOGO_CC = ("RCH-CAT-CC", "Recheio · Cash & Carry",
               "Sortido profissional Recheio para Horeca, instituições e retalho tradicional, com PVP de loja, Cardex e custo.")
CATALOGO_MC = ("RCH-CAT-MC", "Recheio · Masterchef",
               "Marca própria Masterchef: qualidade profissional ao melhor preço, com entrega Masterchef.")

FAMILIAS = [
    ("MER", "Mercearia", "Arroz, azeites, especiarias, molhos, farinhas e conservas."),
    ("CON", "Congelados", "Legumes, refeições, salgados, gelados e padaria congelados."),
    ("FRU", "Frutas e legumes", "Fruta e legumes frescos RCH, com origem e calibre."),
    ("LAT", "Laticínios e ovos", "Leite, natas, queijos profissionais e ovos."),
    ("TAL", "Talho e charcutaria", "Carne de bovino e frango, fiambres, presuntos e enchidos."),
    ("PEI", "Peixaria", "Bacalhau, polvo, marisco e peixe fumado."),
    ("BEB", "Bebidas", "Águas, refrigerantes, cerveja e café para o canal Horeca."),
    ("GAR", "Garrafeira", "Vinhos portugueses para restauração."),
    ("DET", "Detergentes e higiene", "Limpeza profissional de cozinha, loiça e superfícies."),
    ("DES", "Descartáveis", "Embalagens, copos, formas de alumínio e consumíveis."),
]
NOME_FAMILIA = {c: n for c, n, _ in FAMILIAS}

# Campos: sap, nome, família, subfamília, marca, marca própria, conservação, formato,
#         preço Cardex 2026 (ou None), extras (pc/pv/iva/un/ux/estado/substituto/promo/bloqueio/disp).
ARTIGOS = [
    # --- Frutas e legumes (sem dados no maestro: PC e PVP inventados)
    (46551, "Abacate Hass maturado RCH", "FRU", "Fruta tropical", "RCH", True, "Refrigerado", "Caixa ±4 kg", 4.49, dict(pc=3.52, pv=4.89, iva=0.06, un="CXP", ux=1)),
    (277726, "Alface iceberg RCH", "FRU", "Saladas", "RCH", True, "Refrigerado", "Caixa 10 un", 2.99, dict(pc=2.31, pv=3.29, iva=0.06, un="CXP", ux=10)),
    (626563, "Tomate cherry RCH", "FRU", "Tomate", "RCH", True, "Refrigerado", "Granel kg", 6.29, dict(pc=4.95, pv=6.79, iva=0.06, un="KG", ux=1)),
    (278727, "Cebola calibre 50/70 RCH", "FRU", "Cebola e alho", "RCH", True, "Ambiente", "Saco 15 kg", 0.55, dict(pc=0.41, pv=0.62, iva=0.06, un="KG", ux=15)),
    (276809, "Limão calibre 3/4 RCH", "FRU", "Citrinos", "RCH", True, "Ambiente", "Caixa 15 kg", 1.85, dict(pc=1.39, pv=1.99, iva=0.06, un="KG", ux=15)),
    (746926, "Manjericão fresco RCH 100 g", "FRU", "Ervas aromáticas", "RCH", True, "Refrigerado", "Embalagem 100 g", 3.19, dict(pc=2.45, pv=3.49, iva=0.06, un="UN", ux=12)),
    # --- Mercearia
    (879894, "Açúcar branco Amanhecer 1 kg", "MER", "Açúcar", "Amanhecer", True, "Ambiente", "Pacote 1 kg", 0.80, {}),
    (847619, "Arroz basmati Atlantic 5 kg", "MER", "Arroz", "Atlantic", False, "Ambiente", "Saco 5 kg", 8.19, {}),
    (842630, "Azeite Fio Dourado 5 L", "MER", "Azeite", "Fio Dourado", False, "Ambiente", "Garrafão 5 L", 20.99, {}),
    (664614, "Azeitona preta oxidada Masterchef 1,56 kg", "MER", "Conservas vegetais", "Masterchef", True, "Ambiente", "Lata 1,56 kg", 7.40, {}),
    (868537, "Caril Carmencita 410 g", "MER", "Especiarias", "Carmencita", False, "Ambiente", "Frasco PET 410 g", 5.19, {}),
    (868540, "Noz-moscada moída Carmencita 460 g", "MER", "Especiarias", "Carmencita", False, "Ambiente", "Frasco PET 460 g", None, {}),
    (872488, "Pimentão doce fumado Carmencita 470 g", "MER", "Especiarias", "Carmencita", False, "Ambiente", "Frasco PET 470 g", 5.49, {}),
    (908789, "Ketchup Dona Sarah 4,75 kg", "MER", "Molhos", "Dona Sarah", False, "Ambiente", "Balde 4,75 kg", 9.99, dict(promo="Folheto Horeca novembro: −8 % até 30/11")),
    (908791, "Mostarda Dona Sarah 4,75 kg", "MER", "Molhos", "Dona Sarah", False, "Ambiente", "Balde 4,75 kg", 6.08, {}),
    (101528, "Maionese Hellmann's 5 L", "MER", "Molhos", "Hellmann's", False, "Ambiente", "Balde 5 L", 17.00, dict(pc=15.707, pv=17.40, iva=0.23, un="UN", ux=2)),
    (467788, "Farinha tipo 55 Masterchef 5 kg", "MER", "Farinhas", "Masterchef", True, "Ambiente", "Saco 5 kg", 3.07, {}),
    (574270, "Fermento em pó Masterchef 1 kg", "MER", "Doçaria", "Masterchef", True, "Ambiente", "Embalagem 1 kg", 4.35, {}),
    (542068, "Leite condensado cozido Nestlé 397 g", "MER", "Sobremesas", "Nestlé", False, "Ambiente", "Lata 397 g", 2.17, {}),
    (470048, "Leite condensado Masterchef 397 g", "MER", "Sobremesas", "Masterchef", True, "Ambiente", "Lata 397 g", None, {}),
    (757615, "Tomate seco Ponti 1,55 kg", "MER", "Conservas vegetais", "Ponti", False, "Ambiente", "Frasco 1,55 kg", 10.50, {}),
    (53376, "Cogumelos laminados Masterchef 780 g", "MER", "Conservas vegetais", "Masterchef", True, "Ambiente", "Lata 780 g", 1.79,
     dict(pc=1.21, pv=1.89, iva=0.23, un="UN", ux=12, estado="Descontinuado", substituto=1002649)),
    (1002649, "Cogumelos laminados Masterchef 780 g (novo código)", "MER", "Conservas vegetais", "Masterchef", True, "Ambiente", "Lata 780 g", None, dict(estado="Novidade")),
    (818502, "Cocktail de frutos secos Masterchef 1 kg", "MER", "Frutos secos", "Masterchef", True, "Ambiente", "Embalagem 1 kg", None, {}),
    # --- Congelados
    (953572, "Brócolos 40-60 congelados 2,5 kg", "CON", "Legumes congelados", "Recheio", False, "Congelado", "Saco 2,5 kg", 5.05, {}),
    (904879, "Mistura de pimentos tricolor em tiras 2,5 kg", "CON", "Legumes congelados", "J. Virto", False, "Congelado", "Saco 2,5 kg", 6.17, {}),
    (757619, "Gelado de baunilha Gourmês catering 4,5 L", "CON", "Gelados", "Gourmês", False, "Congelado", "Cuvete 4,5 L", 7.19, {}),
    (614891, "Gelo em cubos Masterchef 2 kg", "CON", "Gelo", "Masterchef", True, "Congelado", "Saco 2 kg", 0.98, {}),
    (990786, "Pão de hambúrguer brioche com sésamo 80 g", "CON", "Padaria congelada", "Atrian", False, "Congelado", "Unidade 80 g", 0.72, {}),
    (513801, "Pastéis de bacalhau Masterchef 40 un", "CON", "Salgados", "Masterchef", True, "Congelado", "Caixa 1,28 kg", None, dict(promo="Campanha Natal Horeca: 2.ª caixa −20 %")),
    (608160, "Bacalhau com natas Masterchef 2,5 kg", "CON", "Refeições prontas", "Masterchef", True, "Congelado", "Cuvete 2,5 kg", None, {}),
    # --- Laticínios e ovos
    (875215, "Leite UHT meio-gordo Amanhecer 200 ml", "LAT", "Leite", "Amanhecer", True, "Ambiente", "Pack 200 ml", 0.29, {}),
    (708978, "Nata para bater Reny Picot 35 % 1 L", "LAT", "Natas", "Reny Picot", False, "Refrigerado", "Embalagem 1 L", 4.65, dict(promo="Folheto Horeca novembro: −5 %")),
    (865246, "Queijo mozzarella em fios Arla Pro 2 kg", "LAT", "Queijos profissionais", "Arla Pro", False, "Refrigerado", "Saco 2 kg", 10.95, {}),
    (865306, "Queijo creme Arla Pro 1,5 kg", "LAT", "Queijos profissionais", "Arla Pro", False, "Refrigerado", "Embalagem 1,5 kg", 8.77, {}),
    (842060, "Queijo cheddar em fatias 1 kg", "LAT", "Queijos profissionais", "Villas", False, "Refrigerado", "Embalagem 1 kg", 7.10, {}),
    (732851, "Queijo Edam fatiado Masterchef 1 kg", "LAT", "Queijos profissionais", "Masterchef", True, "Refrigerado", "Embalagem 1 kg", 5.62, {}),
    (948225, "Queijo Parmigiano Reggiano inteiro", "LAT", "Queijos profissionais", "Ferrarini", False, "Refrigerado", "Peça (kg)", None, dict(estado="Novidade")),
    (851557, "Ovos classe L 15 dúzias", "LAT", "Ovos", "Nostrum", False, "Refrigerado", "Caixa 180 ovos", 34.60, {}),
    # --- Talho e charcutaria
    (461168, "Lombo de bovino 5+ Brasil congelado", "TAL", "Bovino", "Standard", False, "Congelado", "Peça (kg)", 31.90, dict(un="KG")),
    (920093, "Peito de frango Qualiko IQF 2,5 kg", "TAL", "Frango", "Qualiko", False, "Congelado", "Saco 2,5 kg", None, {}),
    (983280, "Fiambre Porminho sandwich fatiado 500 g", "TAL", "Fiambres", "Porminho", False, "Refrigerado", "Embalagem 500 g", 2.19, {}),
    (977761, "Linguiça Quintinha d'Aldeia", "TAL", "Enchidos", "Quintinha d'Aldeia", False, "Refrigerado", "Peça (kg)", 6.99, {}),
    (953487, "Presunto fatiado Masterchef 3×250 g", "TAL", "Presuntos", "Masterchef", True, "Refrigerado", "Pack 750 g", None, {}),
    (517213, "Chouriço de carne Masterchef", "TAL", "Enchidos", "Masterchef", True, "Refrigerado", "Peça (kg)", None, {}),
    # --- Peixaria
    (874060, "Bacalhau postas Masterchef congelado 3 kg", "PEI", "Bacalhau", "Masterchef", True, "Congelado", "Caixa 3 kg", 46.96, {}),
    (842489, "Salmão fumado pré-cortado Ubago +1,1 kg", "PEI", "Peixe fumado", "Ubago", False, "Congelado", "Peça +1,1 kg", 21.62, {}),
    (494399, "Polvo congelado Masterchef 1-2 kg", "PEI", "Polvo", "Masterchef", True, "Congelado", "Caixa 10 kg", None, {}),
    (489966, "Camarão 40/60 Moçambique Masterchef 2 kg", "PEI", "Marisco", "Masterchef", True, "Congelado", "Caixa 2 kg", None, {}),
    # --- Bebidas
    (749435, "Água mineral Caldas de Penacova 1,5 L", "BEB", "Águas", "Caldas de Penacova", False, "Ambiente", "Garrafa PET 1,5 L", 0.29, dict(pc=0.21, pv=0.32, iva=0.06, un="UN", ux=6)),
    (104361, "Café em grão Delta Expresso Bar 1 kg", "BEB", "Café", "Delta", False, "Ambiente", "Embalagem 1 kg", 12.10, {}),
    (605418, "Café em grão Delta Lote Chávena 1 kg", "BEB", "Café", "Delta", False, "Ambiente", "Embalagem 1 kg", None, dict(promo="Campanha Delta: −0,50 €/kg a partir de 6 kg")),
    (900101, "Sumol laranja lata 33 cl pack 24", "BEB", "Refrigerantes", "Sumol", False, "Ambiente", "Pack 24 × 33 cl", None, dict(pc=9.90, pv=12.49, iva=0.23, un="PK", ux=1)),
    (900102, "Cerveja Super Bock mini 20 cl pack 24", "BEB", "Cerveja", "Super Bock", False, "Ambiente", "Pack 24 × 20 cl", None,
     dict(pc=8.60, pv=9.99, iva=0.23, un="PK", ux=1, bloqueio=True)),
    # --- Garrafeira
    (900201, "Vinho tinto Monte Velho Alentejo 75 cl", "GAR", "Vinho tinto", "Esporão", False, "Ambiente", "Garrafa 75 cl", None, dict(pc=3.95, pv=5.29, iva=0.23, un="UN", ux=6)),
    (900202, "Vinho rosé Gazela 75 cl", "GAR", "Vinho rosé", "Gazela", False, "Ambiente", "Garrafa 75 cl", None, dict(pc=2.65, pv=3.59, iva=0.23, un="UN", ux=6)),
    (900203, "Vinho branco Casal Garcia 75 cl", "GAR", "Vinho branco", "Casal Garcia", False, "Ambiente", "Garrafa 75 cl", None, dict(pc=3.10, pv=4.19, iva=0.23, un="UN", ux=6)),
    # --- Detergentes e higiene (venda cruzada Masterchef)
    (915238, "Detergente loiça manual Masterchef 10 L", "DET", "Loiça manual", "Masterchef", True, "Ambiente", "Garrafão 10 L", None, {}),
    (928199, "Detergente máquina de loiça Masterchef 10 L", "DET", "Loiça máquina", "Masterchef", True, "Ambiente", "Garrafão 10 L", None, {}),
    (913391, "Lava-tudo amoniacal gel Masterchef 10 L", "DET", "Chão", "Masterchef", True, "Ambiente", "Garrafão 10 L", None, {}),
    (933524, "Desinfetante de superfícies Masterchef 5 L", "DET", "Superfícies", "Masterchef", True, "Ambiente", "Garrafão 5 L", None, {}),
    (921359, "Multiusos concentrado neutro Masterchef 5 L", "DET", "Superfícies", "Masterchef", True, "Ambiente", "Garrafão 5 L", None, {}),
    # --- Descartáveis
    (715447, "Saco de vácuo 20×30 pack 100", "DES", "Conservação", "Packfilm", False, "Ambiente", "Pack 100 un", 10.29, {}),
    (102893, "Palitos de cocktail Fapilor", "DES", "Madeira", "Fapilor", False, "Ambiente", "Caixa", 0.50, {}),
    (753871, "Forma de alumínio com tampa Masterchef 600 ml 25 un", "DES", "Alumínio", "Masterchef", True, "Ambiente", "Pack 25 un", None, {}),
    (937323, "Copo de café em cartão Masterchef 120 ml 50 un", "DES", "Copos", "Masterchef", True, "Ambiente", "Pack 50 un", None, {}),
    (937322, "Copo de cartão para sumo Masterchef 220 ml 50 un", "DES", "Copos", "Masterchef", True, "Ambiente", "Pack 50 un", None, {}),
]

UNIDADES = {"UN": "Unidade", "CX": "Caixa", "KG": "Quilo", "CXP": "Caixa de peso variável", "PK": "Pack", "R01": "Embalagem"}


def _do_maestro():
    """Lê do maestro PC, PV, IVA, UMV, unidades por caixa, sortido e atributos."""
    import openpyxl  # só necessário para refrescar catalogo_dados.json
    saps = {a[0] for a in ARTIGOS}
    wb = openpyxl.load_workbook(MAESTRO, data_only=True, read_only=True)
    out = {}
    for i, r in enumerate(wb["Novembro"].iter_rows(values_only=True)):
        if i == 0 or r[8] is None or int(r[8]) not in saps:
            continue
        out[int(r[8])] = dict(pc=r[10], pv=r[11], sp=r[12], bp=r[13], st=r[14], bt=r[15], sl=r[16], bl=r[17],
                              iva=r[18], un=r[19], ux=r[20], halal=r[25], vegan=r[26], sg=r[27])
    return out


def _sim(v):
    return str(v or "").strip().lower() in ("sim", "s", "yes", "y")


def materializar():
    m = _do_maestro()
    artigos = []
    for (sap, nome, fam, sub, marca, mp, cons, formato, cardex, extra) in ARTIGOS:
        x = dict(m.get(sap, {}))
        x.update({k: v for k, v in extra.items() if k in ("pc", "pv", "iva", "un", "ux")})
        if x.get("pc") is None or x.get("pv") is None:
            raise SystemExit(f"Falta PC/PV para {sap} {nome}")
        sortido = lambda s, b: not (str(s or "").upper() == "N" or str(b or "").upper().startswith("Y"))
        artigos.append(dict(
            sap=sap, sku=f"RCH-{sap}", nome=nome, familia=NOME_FAMILIA[fam], fam=fam, subfamilia=sub, marca=marca,
            marca_propria=mp, conservacao=cons, formato=formato,
            custo=round(float(x["pc"]), 3), pvp=round(float(x["pv"]), 2),
            cardex=cardex, iva=f"{round(float(x.get('iva') or 0.23) * 100)} %",
            unidade=UNIDADES.get(str(x.get("un") or "UN"), "Unidade"), ux=int(float(x.get("ux") or 1)),
            halal=_sim(x.get("halal")), vegan=_sim(x.get("vegan")), sem_gluten=_sim(x.get("sg")),
            lisboa=sortido(x.get("sl"), x.get("bl")) if sap in m else True,
            porto=sortido(x.get("sp"), x.get("bp")) if sap in m else True,
            tavira=sortido(x.get("st"), x.get("bt")) if sap in m else True,
            estado=extra.get("estado", "Ativo"), substituto=extra.get("substituto"),
            promo=extra.get("promo"), bloqueio=bool(extra.get("bloqueio")),
        ))
    # Ajustes de demo: os artigos das provas e do Cardex têm de estar disponíveis em Lisboa.
    for a in artigos:
        if a["cardex"] is not None or a["sap"] in (1002649,):
            a["lisboa"] = True
    so_porto = next(a for a in artigos if a["sap"] == 937322)
    so_porto.update(lisboa=False, porto=True, tavira=False)
    with open(DADOS, "w", encoding="utf-8") as fh:
        json.dump(artigos, fh, ensure_ascii=False, indent=1)
    return artigos


def carregar():
    with open(DADOS, encoding="utf-8") as fh:
        return json.load(fh)


if __name__ == "__main__":
    arts = materializar()
    print(f"{len(arts)} artigos · {sum(1 for a in arts if a['cardex'] is not None)} no Cardex 2026 → {DADOS}")
    for a in arts:
        mk = (a["cardex"] / a["custo"] - 1) * 100 if a["cardex"] else None
        print(f"{a['sap']:>8} {a['nome'][:44]:44} {a['familia'][:12]:12} PC {a['custo']:>7} PVP {a['pvp']:>7} "
              f"Cardex {a['cardex'] or '':>6} {('%.1f%%' % mk) if mk is not None else '':>7} L{int(a['lisboa'])}P{int(a['porto'])}T{int(a['tavira'])} {a['iva']} {a['unidade']} x{a['ux']}")
