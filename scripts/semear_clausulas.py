#!/usr/bin/env python3
"""Semeia na org a biblioteca de cláusulas do contrato Cardex (Salesforce Contracts).

Um DocumentClauseSet por categoria Recheio_* (scripts/gerar_contrato.py), com uma cláusula principal
e as restantes como alternativas, os tokens (merge e placeholder) e a ativação. Idempotente: só grava
o que mudou e faz upsert por External_Id__c.

Vai pela REST API e não por Apex anónimo: o DML de DocumentClauseContentToken em Apex grava, mas a
plataforma devolve UNKNOWN_EXCEPTION, e a ativação falha na mesma transação dos tokens.

Antes: deploy de force-app/main/default/clauseCatgConfigurations.
Uso: python scripts/semear_clausulas.py [alias]                     (por omissão: recheio)
     python scripts/semear_clausulas.py [alias] --ativar-modelos    ativa a última versão dos
     DocumentTemplate do contrato: o deploy cria sempre uma versão nova, inativa.
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import urllib.parse

from gerar_contrato import CATEGORIAS, CLAUSULAS, IDIOMA, MODELOS, PLACEHOLDERS, nome_set, tokens

API = "/services/data/v68.0"  # DocumentClauseContentToken só existe a partir da v68
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
ORG = ARGS[0] if ARGS else "recheio"


def rest(metodo, caminho, corpo=None):
    cmd = ["sf", "api", "request", "rest", API + caminho, "-o", ORG, "--method", metodo]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(corpo if corpo is not None else {}, f, ensure_ascii=False)
    if corpo is not None:
        cmd += ["--body", "@" + f.name]
    r = subprocess.run(cmd, capture_output=True, text=True)
    saida = r.stdout.strip()
    if r.returncode != 0:
        sys.exit(f"FALHA {metodo} {caminho}: {saida or r.stderr.strip()}")
    return json.loads(saida) if saida else None


def consulta(soql):
    return rest("GET", "/query?q=" + urllib.parse.quote(soql))["records"]


def lote(metodo, caminho, registos):
    """Sobject collections, até 200 por chamada; para no primeiro erro."""
    for i in range(0, len(registos), 200):
        corpo = {"allOrNone": True, "records": registos[i:i + 200]}
        for r in rest(metodo, caminho, corpo) or []:
            if not r.get("success"):
                sys.exit(f"FALHA {caminho}: {r.get('errors')}")


def apagar(ids):
    for i in range(0, len(ids), 200):
        rest("DELETE", "/composite/sobjects?allOrNone=true&ids=" + ",".join(ids[i:i + 200]))


def ativar_modelos():
    for nome, _ in MODELOS:
        versoes = consulta(f"SELECT Id, VersionNumber, IsActive FROM DocumentTemplate WHERE Name = '{nome}' "
                           "ORDER BY VersionNumber DESC LIMIT 1")
        if not versoes:
            sys.exit(f"FALHA sem o DocumentTemplate {nome}: faça deploy de documentTemplates")
        v = versoes[0]
        if not v["IsActive"]:
            rest("PATCH", f"/sobjects/DocumentTemplate/{v['Id']}", {"IsActive": True, "Status": "Active"})
        print(f"Modelo {nome} v{v['VersionNumber']} ativo")


def main():
    if "--ativar-modelos" in sys.argv:
        ativar_modelos()
        return
    categorias = {c["DeveloperName"]: c["Id"][:15] for c in consulta(
        "SELECT Id, DeveloperName FROM ClauseCatgConfiguration WHERE DeveloperName LIKE 'Recheio_%'")}
    em_falta = [c for c, _, _ in CATEGORIAS if c not in categorias]
    if em_falta:
        sys.exit(f"FALHA sem as categorias {em_falta}: faça deploy de clauseCatgConfigurations")

    lote("PATCH", "/composite/sobjects/DocumentClauseSet/External_Id__c", [
        {"attributes": {"type": "DocumentClauseSet"}, "External_Id__c": f"RCH-CLS-SET-{i + 1:02d}", "Name": s,
         "Category": categorias[c], "DefaultLanguage": IDIOMA}
        for i, (c, _, s) in enumerate(CATEGORIAS)])
    sets = {s["Name"]: s["Id"] for s in consulta(
        "SELECT Id, Name FROM DocumentClauseSet WHERE External_Id__c LIKE 'RCH-CLS-SET-%'")}

    existentes = {c["External_Id__c"]: c for c in consulta(
        "SELECT Id, Name, Content, Status, IsAlternateClause, DocumentClauseSetId, External_Id__c "
        "FROM DocumentClause WHERE External_Id__c LIKE 'RCH-CLS-%'")}
    desejadas, vistos = [], set()
    for i, (cat, nome, conteudo) in enumerate(CLAUSULAS):
        merge, marcadores = tokens(conteudo)
        desejadas.append(dict(
            chave=f"RCH-CLS-{i + 1:02d}", nome=nome, set=sets[nome_set(cat)], alternativa=cat in vistos,
            conteudo="<p>" + conteudo.replace("&", "&amp;") + "</p>",
            tokens={t: ("Merge", None) for t in merge} | {t: ("Placeholder", PLACEHOLDERS[t]) for t in marcadores}))
        vistos.add(cat)

    mudadas = []
    for d in desejadas:
        e = existentes.get(d["chave"])
        if e and (e["Content"], e["Name"], e["DocumentClauseSetId"][:15], e["IsAlternateClause"]) == (
                d["conteudo"], d["nome"], d["set"][:15], d["alternativa"]):
            continue
        mudadas.append(d)
    ativas = [existentes[d["chave"]]["Id"] for d in mudadas
              if d["chave"] in existentes and existentes[d["chave"]]["Status"] == "Active"]
    if ativas:
        lote("PATCH", "/composite/sobjects",
             [{"attributes": {"type": "DocumentClause"}, "id": i, "Status": "Draft"} for i in ativas])
    # A alternativa exige a principal já gravada: principais primeiro.
    for alternativas in (False, True):
        grupo = [d for d in mudadas if d["alternativa"] == alternativas]
        if grupo:
            lote("PATCH", "/composite/sobjects/DocumentClause/External_Id__c", [
                {"attributes": {"type": "DocumentClause"}, "External_Id__c": d["chave"], "Name": d["nome"],
                 "Content": d["conteudo"], "DocumentClauseSetId": d["set"], "IsAlternateClause": d["alternativa"],
                 "Language": IDIOMA, "Format": "Rich_Text", "Status": "Draft"} for d in grupo])

    ids = {c["External_Id__c"]: c["Id"] for c in consulta(
        "SELECT Id, External_Id__c FROM DocumentClause WHERE External_Id__c LIKE 'RCH-CLS-%'")}
    atuais = {}
    for t in consulta("SELECT Id, Name, TokenType, DefaultValue, DocumentClause.External_Id__c "
                      "FROM DocumentClauseContentToken WHERE DocumentClause.External_Id__c LIKE 'RCH-CLS-%'"):
        atuais.setdefault(t["DocumentClause"]["External_Id__c"], {})[t["Name"]] = t
    criar, atualizar, sobra = [], [], []
    for d in desejadas:
        daClausula = atuais.get(d["chave"], {})
        for nome, (tipo, valor) in d["tokens"].items():
            t = daClausula.get(nome)
            if t is None:
                criar.append({"attributes": {"type": "DocumentClauseContentToken"}, "DocumentClauseId": ids[d["chave"]],
                              "Name": nome, "TokenType": tipo, "ValueType": "String", "DefaultValue": valor})
            elif (t["TokenType"], t["DefaultValue"]) != (tipo, valor):
                atualizar.append({"attributes": {"type": "DocumentClauseContentToken"}, "id": t["Id"],
                                  "TokenType": tipo, "DefaultValue": valor})
        sobra += [t["Id"] for nome, t in daClausula.items() if nome not in d["tokens"]]
    if criar:
        lote("POST", "/composite/sobjects", criar)
    if atualizar:
        lote("PATCH", "/composite/sobjects", atualizar)
    if sobra:
        apagar(sobra)

    rascunhos = [c["Id"] for c in consulta(
        "SELECT Id FROM DocumentClause WHERE External_Id__c LIKE 'RCH-CLS-%' AND Status = 'Draft'")]
    if rascunhos:
        lote("PATCH", "/composite/sobjects",
             [{"attributes": {"type": "DocumentClause"}, "id": i, "Status": "Active"} for i in rascunhos])

    for c in consulta("SELECT Status, IsAlternateClause, LatestClauseTemplateIdentifier FROM DocumentClause "
                      "WHERE External_Id__c LIKE 'RCH-CLS-%' ORDER BY External_Id__c"):
        print(f"  {c['Status']:<7} {'alternativa' if c['IsAlternateClause'] else 'principal  '}  "
              f"{c['LatestClauseTemplateIdentifier']}")
    print(f"Cláusulas OK: {len(mudadas)} gravadas, {len(criar)} tokens novos, {len(atualizar)} atualizados, "
          f"{len(sobra)} apagados, {len(rascunhos)} ativadas")


if __name__ == "__main__":
    main()
