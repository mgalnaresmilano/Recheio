#!/usr/bin/env python3
"""Gera o plano SFDMU v5 da política de margem Recheio (Recheio_Limiar_Margem__c).

Saída: data/sfdmu/recheio-politica/
Uso: python scripts/gerar_politica.py
"""
from __future__ import annotations

import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import catalogo as C  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SAIDA = os.path.join(RAIZ, "data", "sfdmu", "recheio-politica")

CANAIS = {"Cash & Carry": "CC", "Masterchef (entrega)": "MC"}
# verde a partir de, vermelho abaixo de, desconto máximo s/ PVP (%)
PADRAO = {"Cash & Carry": (17, 14, 10), "Masterchef (entrega)": (19, 15, 8)}
POR_FAMILIA = {
    ("Cash & Carry", "BEB"): (10, 6, 8),
    ("Cash & Carry", "GAR"): (12, 8, 8),
    ("Masterchef (entrega)", "BEB"): (12, 8, 6),
    ("Masterchef (entrega)", "GAR"): (14, 10, 6),
}
# Subfamílias com linha própria para a Direção Comercial as poder ajustar na demo.
SUBFAMILIAS = [("MER", "Azeite")]

CAMPOS = ["Name", "Canal__c", "Familia__c", "Subfamilia__c", "Verde__c", "Vermelho__c",
          "Desconto_Maximo__c", "Ativo__c", "Chave__c"]


def linhas():
    out = []
    for canal, sigla in CANAIS.items():
        for cod, nome, _ in C.FAMILIAS:
            verde, vermelho, desc = POR_FAMILIA.get((canal, cod), PADRAO[canal])
            out.append([f"{sigla} · {nome}", canal, nome, "", verde, vermelho, desc, "true",
                        f"RCH-LIM-{sigla}-{cod}"])
        for cod, sub in SUBFAMILIAS:
            verde, vermelho, desc = POR_FAMILIA.get((canal, cod), PADRAO[canal])
            out.append([f"{sigla} · {C.NOME_FAMILIA[cod]} · {sub}", canal, C.NOME_FAMILIA[cod], sub,
                        verde, vermelho, desc, "true", f"RCH-LIM-{sigla}-{cod}-{sub.upper()}"])
    return out


def main():
    os.makedirs(SAIDA, exist_ok=True)
    with open(os.path.join(SAIDA, "Recheio_Limiar_Margem__c.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(CAMPOS)
        w.writerows(linhas())
    plano = {
        "objects": [{
            "query": f"SELECT {', '.join(CAMPOS)} FROM Recheio_Limiar_Margem__c "
                     "WHERE Chave__c LIKE 'RCH-LIM-%' ORDER BY Chave__c ASC",
            "operation": "Upsert",
            "externalId": "Chave__c",
        }],
        "apiVersion": "68.0",
        "excludeIdsFromCSVFiles": "true",
        "orgs": [],
    }
    with open(os.path.join(SAIDA, "export.json"), "w", encoding="utf-8") as f:
        json.dump(plano, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"{len(linhas())} limiares em {SAIDA}")


if __name__ == "__main__":
    main()
