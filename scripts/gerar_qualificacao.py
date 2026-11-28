#!/usr/bin/env python3
"""Gera o plano SFDMU v5 das desqualificações Recheio (ProductDisqualification).

Desqualifica os artigos não disponíveis na plataforma de Lisboa e os que têm bloqueio
negocial, para não aparecerem no Browse Catalogs das lojas da zona de Lisboa.

Saída: data/sfdmu/recheio-qualificacao/
Uso: python scripts/gerar_qualificacao.py
"""
from __future__ import annotations

import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import catalogo as C  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SAIDA = os.path.join(RAIZ, "data", "sfdmu", "recheio-qualificacao")
INICIO, FIM = "2026-01-01", "2030-12-31"


def motivo(a):
    if a["bloqueio"]:
        return "Bloqueio negocial com o fornecedor: venda suspensa."
    so = [p for p in ("porto", "tavira") if a[p]]
    onde = " e ".join(p.capitalize() for p in so) if so else "nenhuma plataforma"
    return f"Não disponível na plataforma de Lisboa (só {onde})."


def main():
    arts = [a for a in C.carregar() if a["bloqueio"] or not a["lisboa"]]
    os.makedirs(SAIDA, exist_ok=True)
    with open(os.path.join(SAIDA, "Product2.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["StockKeepingUnit"])
        w.writerows([[a["sku"]] for a in arts])
    with open(os.path.join(SAIDA, "ProductDisqualification.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Product.StockKeepingUnit", "EffectiveFromDate", "EffectiveToDate", "Reason"])
        w.writerows([[a["sku"], INICIO, FIM, motivo(a)] for a in arts])
    plano = {
        "objects": [
            {
                "query": "SELECT StockKeepingUnit FROM Product2 WHERE StockKeepingUnit LIKE 'RCH-%' ORDER BY StockKeepingUnit ASC",
                "operation": "Readonly",
                "externalId": "StockKeepingUnit",
            },
            {
                "query": "SELECT ProductId, EffectiveFromDate, EffectiveToDate, Reason FROM ProductDisqualification "
                         "WHERE Product.StockKeepingUnit LIKE 'RCH-%' ORDER BY Product.StockKeepingUnit ASC",
                "operation": "Upsert",
                "externalId": "Product.StockKeepingUnit",
            },
        ],
        "apiVersion": "68.0",
        "excludeIdsFromCSVFiles": "true",
        "orgs": [],
    }
    with open(os.path.join(SAIDA, "export.json"), "w", encoding="utf-8") as f:
        json.dump(plano, f, indent=2, ensure_ascii=False)
        f.write("\n")
    for a in arts:
        print(a["sku"], "·", motivo(a))


if __name__ == "__main__":
    main()
