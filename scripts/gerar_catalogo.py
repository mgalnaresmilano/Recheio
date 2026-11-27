#!/usr/bin/env python3
"""Gera os planos SFDMU v5 do catálogo Recheio a partir de ``catalogo_dados.json``.

Saída:
  data/sfdmu/recheio-pcm/          atributos, classificações, artigos, catálogos e categorias
  data/sfdmu/recheio-pricing/      PVP EUR no Standard Price Book e custo no Standard Cost Book
  data/sfdmu/recheio-pricing-loja/ lista de preços da loja (corre depois do anterior)

Uso: python scripts/gerar_catalogo.py
"""
from __future__ import annotations

import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import catalogo as C  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PCM = os.path.join(RAIZ, "data", "sfdmu", "recheio-pcm")
PRICING = os.path.join(RAIZ, "data", "sfdmu", "recheio-pricing")
LOJA = os.path.join(RAIZ, "data", "sfdmu", "recheio-pricing-loja")

UNIDADES = ["Unidade", "Caixa", "Quilo", "Caixa de peso variável", "Pack", "Embalagem"]
SIM_NAO = ["Sim", "Não"]

# código, developer name, rótulo, valores, valor por omissão, descrição
ATRIBUTOS = [
    ("RCH-ATR-IVA", "RCH_Taxa_IVA", "Taxa de IVA", ["6 %", "13 %", "23 %"], "23 %", "Taxa de IVA aplicável ao artigo."),
    ("RCH-ATR-UN", "RCH_Unidade_Venda", "Unidade de venda", UNIDADES, "Unidade", "Unidade em que o artigo se vende (UMV SAP)."),
    ("RCH-ATR-UX", "RCH_Unidades_Caixa", "Unidades por caixa", None, "1", "Unidades por caixa de fornecedor."),
    ("RCH-ATR-CONS", "RCH_Conservacao", "Conservação", ["Ambiente", "Refrigerado", "Congelado"], "Ambiente", "Temperatura de conservação."),
    ("RCH-ATR-HALAL", "RCH_Halal", "Halal", SIM_NAO, "Não", "Certificação Halal."),
    ("RCH-ATR-VEGAN", "RCH_Vegan", "Vegan", SIM_NAO, "Não", "Adequado a dieta vegan."),
    ("RCH-ATR-SG", "RCH_Sem_Gluten", "Sem glúten", SIM_NAO, "Não", "Sem glúten."),
]
CATEGORIAS_ATR = [("RCH-AC-FISCAL", "Fiscal e logística"), ("RCH-AC-ALIM", "Características alimentares")]
ATR_CATEGORIA = {"RCH-ATR-IVA": "RCH-AC-FISCAL", "RCH-ATR-UN": "RCH-AC-FISCAL", "RCH-ATR-UX": "RCH-AC-FISCAL",
                 "RCH-ATR-CONS": "RCH-AC-ALIM", "RCH-ATR-HALAL": "RCH-AC-ALIM", "RCH-ATR-VEGAN": "RCH-AC-ALIM",
                 "RCH-ATR-SG": "RCH-AC-ALIM"}
CLASSIFICACOES = {
    "RCH-PC-ALIM": ("Recheio · Alimentar", ["RCH-ATR-IVA", "RCH-ATR-UN", "RCH-ATR-UX", "RCH-ATR-CONS", "RCH-ATR-HALAL", "RCH-ATR-VEGAN", "RCH-ATR-SG"]),
    "RCH-PC-NALIM": ("Recheio · Não alimentar", ["RCH-ATR-IVA", "RCH-ATR-UN", "RCH-ATR-UX"]),
}
NAO_ALIMENTAR = {"DET", "DES"}


def csv_out(pasta, nome, cab, linhas):
    os.makedirs(pasta, exist_ok=True)
    with open(os.path.join(pasta, f"{nome}.csv"), "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(cab)
        for r in linhas:
            w.writerow(["" if v is None else v for v in r])


def export(pasta, objetos):
    for o in objetos:
        sel, resto = o["query"].split(" FROM ", 1)
        campos = [f.strip() for f in sel[len("SELECT "):].split(",")]
        falta = [p for p in o["externalId"].split(";") if p not in campos]
        if falta:
            o["query"] = f"SELECT {', '.join(campos + falta)} FROM {resto}"
    with open(os.path.join(pasta, "export.json"), "w", encoding="utf-8") as fh:
        json.dump({"objects": objetos, "apiVersion": "68.0", "excludeIdsFromCSVFiles": "true", "orgs": []},
                  fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def b(v):
    return "true" if v else "false"


def money(v):
    return f"{v:.4f}".rstrip("0").rstrip(".") if v is not None else ""


def classificacao(a):
    return "RCH-PC-NALIM" if a["fam"] in NAO_ALIMENTAR else "RCH-PC-ALIM"


def valores_artigo(a):
    return {"RCH-ATR-IVA": a["iva"], "RCH-ATR-UN": a["unidade"], "RCH-ATR-UX": str(a["ux"]),
            "RCH-ATR-CONS": a["conservacao"], "RCH-ATR-HALAL": "Sim" if a["halal"] else "Não",
            "RCH-ATR-VEGAN": "Sim" if a["vegan"] else "Não", "RCH-ATR-SG": "Sim" if a["sem_gluten"] else "Não"}


def descricao(a):
    partes = [f"{a['nome']}. {a['formato']}, {a['conservacao'].lower()}."]
    partes.append(f"Marca {a['marca']}{' (marca própria Recheio)' if a['marca_propria'] else ''}.")
    partes.append(f"Código SAP {a['sap']} · {a['unidade'].lower()} · {a['ux']} por caixa · IVA {a['iva']}.")
    if a["estado"] == "Descontinuado":
        partes.append("Artigo descontinuado: usar o código substituto.")
    if a["promo"]:
        partes.append(f"Promoção: {a['promo']}.")
    return " ".join(partes)


def gerar_pcm(arts):
    ux_valores = sorted({str(a["ux"]) for a in arts} | {"1"}, key=int)
    atr = []
    for code, dev, label, vals, default, desc in ATRIBUTOS:
        atr.append((code, dev, label, vals or ux_valores, default, desc))
    pl = lambda c: f"{c} Picklist"
    csv_out(PCM, "AttributePicklist", ["Code", "DataType", "Description", "Name", "Status"],
            [(pl(c), "Text", d, pl(c), "Active") for c, _dv, _l, _v, _df, d in atr])
    plv = []
    for c, _dv, _l, vals, df, _d in atr:
        for i, v in enumerate(vals, 1):
            plv.append((f"{c}-V{i:02d}", v, b(v == df), v, pl(c), i, "Active", v))
    csv_out(PCM, "AttributePicklistValue", ["Code", "DisplayValue", "IsDefault", "Name", "Picklist.Name", "Sequence", "Status", "Value"], plv)
    csv_out(PCM, "AttributeDefinition",
            ["Code", "DataType", "DefaultValue", "Description", "DeveloperName", "IsActive", "IsRequired", "Label", "Name", "Picklist.Name"],
            [(c, "Picklist", df, d, dv, "true", "false", l, l, pl(c)) for c, dv, l, _v, df, d in atr])
    csv_out(PCM, "AttributeCategory", ["Code", "Description", "Name"], [(c, "", n) for c, n in CATEGORIAS_ATR])
    csv_out(PCM, "AttributeCategoryAttribute", ["$$AttributeCategory.Code$AttributeDefinition.Code", "AttributeCategory.Code", "AttributeDefinition.Code"],
            [(f"{cat};{a_}", cat, a_) for a_, cat in sorted(ATR_CATEGORIA.items())])
    csv_out(PCM, "ProductClassification", ["Code", "Name", "Status"], [(c, n, "Active") for c, (n, _a) in CLASSIFICACOES.items()])
    rot = {c: l for c, _dv, l, _v, _df, _d in atr}
    dflt = {c: df for c, _dv, _l, _v, df, _d in atr}
    desc_atr = {c: d for c, _dv, _l, _v, _df, d in atr}
    pca = []
    for pc, (_n, codes) in CLASSIFICACOES.items():
        for seq, c in enumerate(codes, 1):
            pca.append((ATR_CATEGORIA[c], c, rot[c], dflt[c], desc_atr[c], "ComboBox", "false", "false", "true", "false", f"{pc} · {c}", pc, seq, "Active"))
    csv_out(PCM, "ProductClassificationAttr",
            ["AttributeCategory.Code", "AttributeDefinition.Code", "AttributeNameOverride", "DefaultValue", "Description", "DisplayType", "IsHidden",
             "IsPriceImpacting", "IsReadOnly", "IsRequired", "Name", "ProductClassification.Code", "Sequence", "Status"], pca)

    csv_out(PCM, "Product2",
            ["BasedOn.Code", "CanRamp", "ConfigureDuringSale", "CurrencyIsoCode", "Description", "DisplayUrl", "IsActive", "IsAssetizable",
             "IsSoldOnlyWithOtherProds", "Name", "ProductCode", "StockKeepingUnit", "QuantityUnitOfMeasure",
             "Recheio_Marca__c", "Recheio_Marca_Propria__c", "Recheio_Familia__c", "Recheio_Subfamilia__c", "Recheio_Estado_Artigo__c",
             "Recheio_Disponivel_Lisboa__c", "Recheio_Disponivel_Porto__c", "Recheio_Disponivel_Tavira__c", "Recheio_Bloqueio_Negocial__c",
             "Recheio_Promocao__c", "Recheio_Unidade_Venda__c", "Recheio_Formato__c", "Recheio_Chave__c"],
            [(classificacao(a), "false", "NotAllowed", C.MOEDA, descricao(a), f"/resource/Recheio_img_{a['sap']}", "true",
              "false", "false", a["nome"], str(a["sap"]), a["sku"], "Each",
              a["marca"], b(a["marca_propria"]), a["familia"], a["subfamilia"], a["estado"],
              b(a["lisboa"]), b(a["porto"]), b(a["tavira"]), b(a["bloqueio"]), a["promo"], a["unidade"], a["formato"], a["sku"])
             for a in arts])

    pad = []
    for a in arts:
        pc = classificacao(a)
        vals = valores_artigo(a)
        for seq, c in enumerate(CLASSIFICACOES[pc][1], 1):
            if vals[c] == dflt[c]:
                continue
            pad.append((f"{c};{a['sku']}", ATR_CATEGORIA[c], c, rot[c], vals[c], "ComboBox", "false", "false", "true", "false",
                        rot[c], a["sku"], f"{pc} · {c}", seq, "Active"))
    csv_out(PCM, "ProductAttributeDefinition",
            ["$$AttributeDefinition.Code$Product2.StockKeepingUnit", "AttributeCategory.Code", "AttributeDefinition.Code", "AttributeNameOverride",
             "DefaultValue", "DisplayType", "IsHidden", "IsPriceImpacting", "IsReadOnly", "IsRequired", "Name", "Product2.StockKeepingUnit",
             "ProductClassificationAttribute.Name", "Sequence", "Status"], pad)

    psm = f"{C.PSM[0]};{C.PSM[1]}"
    csv_out(PCM, "ProductSellingModel", ["$$Name$SellingModelType", "Name", "SellingModelType"], [(psm, C.PSM[0], C.PSM[1])])
    csv_out(PCM, "ProrationPolicy", ["Name"], [("Default Proration Policy",)])
    csv_out(PCM, "ProductSellingModelOption",
            ["$$Product2.StockKeepingUnit$ProductSellingModel.Name$ProductSellingModel.SellingModelType", "IsDefault", "Product2.StockKeepingUnit",
             "ProductSellingModel.$$Name$SellingModelType", "ProrationPolicy.Name"],
            [(f"{a['sku']};{C.PSM[0]};{C.PSM[1]}", "true", a["sku"], psm, "") for a in arts])

    cc, mc = C.CATALOGO_CC, C.CATALOGO_MC
    csv_out(PCM, "ProductCatalog", ["CatalogType", "Code", "Description", "Name"], [("Sales", cc[0], cc[2], cc[1]), ("Sales", mc[0], mc[2], mc[1])])
    fam_mc = [f for f in C.FAMILIAS if any(a["fam"] == f[0] and a["marca"] == "Masterchef" for a in arts)]
    cats = [(cc[0], f"RCH-CC-{c}", d, "true", n, i) for i, (c, n, d) in enumerate(C.FAMILIAS, 1)]
    cats += [(mc[0], f"RCH-MC-{c}", f"{n} da marca Masterchef.", "true", f"{n} Masterchef", i) for i, (c, n, _d) in enumerate(fam_mc, 1)]
    csv_out(PCM, "ProductCategory", ["Catalog.Code", "Code", "Description", "IsNavigational", "Name", "SortOrder"], cats)
    pcp = [(f"RCH-CC-{a['fam']};{a['sku']}", cc[0], "true", a["sku"], f"RCH-CC-{a['fam']}") for a in arts]
    pcp += [(f"RCH-MC-{a['fam']};{a['sku']}", mc[0], "false", a["sku"], f"RCH-MC-{a['fam']}") for a in arts if a["marca"] == "Masterchef"]
    csv_out(PCM, "ProductCategoryProduct",
            ["$$ProductCategory.Code$Product.StockKeepingUnit", "Catalog.Code", "IsPrimaryCategory", "Product.StockKeepingUnit", "ProductCategory.Code"], pcp)

    export(PCM, [
        {"query": "SELECT Code, DataType, Description, Name, Status FROM AttributePicklist WHERE Name LIKE 'RCH-%' ORDER BY Name ASC", "operation": "Upsert", "externalId": "Name"},
        {"query": "SELECT Code, DisplayValue, IsDefault, Name, PicklistId, Sequence, Status, Value FROM AttributePicklistValue WHERE Code LIKE 'RCH-%' ORDER BY Code ASC", "operation": "Upsert", "externalId": "Code"},
        {"query": "SELECT Code, DataType, DefaultValue, Description, DeveloperName, IsActive, IsRequired, Label, Name, PicklistId FROM AttributeDefinition WHERE Code LIKE 'RCH-%' ORDER BY Code ASC", "operation": "Upsert", "externalId": "Code"},
        {"query": "SELECT Code, Description, Name FROM AttributeCategory WHERE Code LIKE 'RCH-%' ORDER BY Code ASC", "operation": "Upsert", "externalId": "Code"},
        {"query": "SELECT AttributeCategoryId, AttributeDefinitionId FROM AttributeCategoryAttribute WHERE AttributeCategory.Code LIKE 'RCH-%' ORDER BY AttributeCategory.Code ASC, AttributeDefinition.Code ASC", "operation": "Upsert", "externalId": "AttributeCategory.Code;AttributeDefinition.Code"},
        {"query": "SELECT Code, Name, Status FROM ProductClassification WHERE Code LIKE 'RCH-%' ORDER BY Code ASC", "operation": "Upsert", "externalId": "Code"},
        {"query": "SELECT AttributeCategoryId, AttributeDefinitionId, AttributeNameOverride, DefaultValue, Description, DisplayType, IsHidden, IsPriceImpacting, IsReadOnly, IsRequired, Name, ProductClassificationId, Sequence, Status FROM ProductClassificationAttr WHERE Name LIKE 'RCH-%' ORDER BY Name ASC", "operation": "Upsert", "externalId": "Name"},
        {"query": "SELECT BasedOnId, CanRamp, ConfigureDuringSale, CurrencyIsoCode, Description, DisplayUrl, IsActive, IsAssetizable, IsSoldOnlyWithOtherProds, Name, ProductCode, StockKeepingUnit, QuantityUnitOfMeasure, Recheio_Marca__c, Recheio_Marca_Propria__c, Recheio_Familia__c, Recheio_Subfamilia__c, Recheio_Estado_Artigo__c, Recheio_Disponivel_Lisboa__c, Recheio_Disponivel_Porto__c, Recheio_Disponivel_Tavira__c, Recheio_Bloqueio_Negocial__c, Recheio_Promocao__c, Recheio_Unidade_Venda__c, Recheio_Formato__c, Recheio_Chave__c FROM Product2 WHERE StockKeepingUnit LIKE 'RCH-%' ORDER BY StockKeepingUnit ASC", "operation": "Upsert", "externalId": "StockKeepingUnit"},
        {"query": "SELECT AttributeCategoryId, AttributeDefinitionId, AttributeNameOverride, DefaultValue, DisplayType, IsHidden, IsPriceImpacting, IsReadOnly, IsRequired, Name, Product2Id, ProductClassificationAttributeId, Sequence, Status FROM ProductAttributeDefinition WHERE Product2.StockKeepingUnit LIKE 'RCH-%' ORDER BY Product2.StockKeepingUnit ASC, AttributeDefinition.Code ASC", "operation": "Upsert", "externalId": "AttributeDefinition.Code;Product2.StockKeepingUnit"},
        {"query": "SELECT Name, SellingModelType FROM ProductSellingModel ORDER BY Name ASC, SellingModelType ASC", "operation": "Readonly", "externalId": "Name;SellingModelType"},
        {"query": "SELECT Name FROM ProrationPolicy", "operation": "Readonly", "externalId": "Name"},
        {"query": "SELECT IsDefault, Product2Id, ProductSellingModelId, ProrationPolicyId FROM ProductSellingModelOption WHERE Product2.StockKeepingUnit LIKE 'RCH-%' ORDER BY Product2.StockKeepingUnit ASC, ProductSellingModel.Name ASC", "operation": "Upsert", "externalId": "Product2.StockKeepingUnit;ProductSellingModel.Name;ProductSellingModel.SellingModelType"},
        {"query": "SELECT CatalogType, Code, Description, Name FROM ProductCatalog WHERE Code LIKE 'RCH-%' ORDER BY Code ASC", "operation": "Upsert", "externalId": "Code"},
        {"query": "SELECT CatalogId, Code, Description, IsNavigational, Name, SortOrder FROM ProductCategory WHERE Code LIKE 'RCH-%' ORDER BY Code ASC", "operation": "Upsert", "externalId": "Code"},
        {"query": "SELECT CatalogId, IsPrimaryCategory, ProductCategoryId, ProductId FROM ProductCategoryProduct WHERE ProductCategory.Code LIKE 'RCH-%' ORDER BY ProductCategory.Code ASC, Product.StockKeepingUnit ASC", "operation": "Upsert", "externalId": "ProductCategory.Code;Product.StockKeepingUnit"},
    ])


def gerar_pricing(arts):
    cur = C.MOEDA
    psm = f"{C.PSM[0]};{C.PSM[1]}"
    for pasta, pb, pb_nome, std in ((PRICING, C.STANDARD_PRICEBOOK, "Standard Price Book", True),
                                    (LOJA, f"{C.PRICEBOOK_LOJA};false", C.PRICEBOOK_LOJA, False)):
        csv_out(pasta, "Pricebook2", ["$$Name$IsStandard", "Description", "IsActive", "IsStandard", "Name"],
                [(pb, "" if std else "PVP da loja Recheio Alfragide em vigor em novembro de 2026 (sem IVA).", "true", b(std), pb_nome)])
        csv_out(pasta, "ProductSellingModel", ["$$Name$SellingModelType", "Name", "SellingModelType"], [(psm, C.PSM[0], C.PSM[1])])
        csv_out(pasta, "Product2", ["StockKeepingUnit"], [(a["sku"],) for a in arts])
        csv_out(pasta, "PricebookEntry",
                ["$$Pricebook2.Name$Product2.StockKeepingUnit$ProductSellingModel.Name$CurrencyIsoCode", "CurrencyIsoCode", "IsActive", "IsDerived",
                 "Pricebook2.$$Name$IsStandard", "Product2.StockKeepingUnit", "ProductSellingModel.$$Name$SellingModelType", "UnitPrice"],
                [(f"{pb_nome};{a['sku']};{C.PSM[0]};{cur}", cur, "true", "false", pb, a["sku"], psm, money(a["pvp"])) for a in arts])
        objs = [
            {"query": f"SELECT Name, IsStandard, IsActive, Description FROM Pricebook2 WHERE Name = '{pb_nome}'",
             "operation": "Readonly" if std else "Upsert", "externalId": "Name;IsStandard"},
            {"query": "SELECT Name, SellingModelType FROM ProductSellingModel ORDER BY Name ASC, SellingModelType ASC", "operation": "Readonly", "externalId": "Name;SellingModelType"},
            {"query": "SELECT StockKeepingUnit FROM Product2 WHERE StockKeepingUnit LIKE 'RCH-%' ORDER BY StockKeepingUnit ASC", "operation": "Readonly", "externalId": "StockKeepingUnit"},
            {"query": f"SELECT CurrencyIsoCode, IsActive, IsDerived, Pricebook2Id, Product2Id, ProductSellingModelId, UnitPrice FROM PricebookEntry WHERE Product2.StockKeepingUnit LIKE 'RCH-%' AND Pricebook2.Name = '{pb_nome}' ORDER BY Product2.StockKeepingUnit ASC",
             "operation": "Upsert", "externalId": "Pricebook2.Name;Product2.StockKeepingUnit;ProductSellingModel.Name;CurrencyIsoCode"},
        ]
        if std:
            csv_out(pasta, "CostBook", ["Name"], [(C.COST_BOOK,)])
            csv_out(pasta, "CostBookEntry",
                    ["$$CostBook.Name$Product.StockKeepingUnit$CurrencyIsoCode", "Cost", "CostBook.Name", "CurrencyIsoCode", "EffectiveFrom", "Product.StockKeepingUnit"],
                    [(f"{C.COST_BOOK};{a['sku']};{cur}", money(a["custo"]), C.COST_BOOK, cur, C.EFFECTIVE_FROM, a["sku"]) for a in arts])
            objs.insert(3, {"query": "SELECT Name FROM CostBook", "operation": "Readonly", "externalId": "Name"})
            objs.append({"query": "SELECT Cost, CostBookId, CurrencyIsoCode, EffectiveFrom, ProductId FROM CostBookEntry WHERE Product.StockKeepingUnit LIKE 'RCH-%' ORDER BY Product.StockKeepingUnit ASC",
                         "operation": "Upsert", "externalId": "CostBook.Name;Product.StockKeepingUnit;CurrencyIsoCode"})
        export(pasta, objs)


if __name__ == "__main__":
    artigos = C.carregar()
    gerar_pcm(artigos)
    gerar_pricing(artigos)
    print(f"{len(artigos)} artigos → {os.path.relpath(PCM, RAIZ)}, {os.path.relpath(PRICING, RAIZ)}, {os.path.relpath(LOJA, RAIZ)}")
