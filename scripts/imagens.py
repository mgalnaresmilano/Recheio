#!/usr/bin/env python3
"""Descarrega as imagens dos artigos do portal público recheio.pt (API de pesquisa
de convidado do B2B Commerce) e cria um static resource por artigo
(``Recheio_img_<sap>``), redimensionado a 600 px.

Uso: python scripts/imagens.py
"""
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
import catalogo as C  # noqa: E402

API = "https://www.recheio.pt/portal/webruntime/api/services/data/v62.0/commerce/webstores/0ZE68000000XdG5GAK/search/products"
DESTINO = os.path.join(os.path.dirname(__file__), "..", "force-app", "main", "default", "staticresources")
CACHE = "/tmp/rch_img"
# Termos de pesquisa para artigos inventados ou fora do portal.
PESQUISA_POR_NOME = {
    53376: "1002649",
    749435: "penacova pet 1,5l",
    900101: "sumol laranja lata 33",
    900102: "super bock mini",
    900201: "monte velho tinto",
    900202: "gazela vinho verde",
    900203: "casal garcia branco",
}
META = """<?xml version="1.0" encoding="UTF-8"?>
<StaticResource xmlns="http://soap.sforce.com/2006/04/metadata">
    <cacheControl>Public</cacheControl>
    <contentType>image/jpeg</contentType>
    <description>{desc}</description>
</StaticResource>
"""


def pesquisar(termo):
    url = f"{API}?{urllib.parse.urlencode({'searchTerm': termo, 'pageSize': 10, 'fields': 'ProductCode,Name'})}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)["productsPage"]["products"]


def main():
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(DESTINO, exist_ok=True)
    falta = []
    for a in C.carregar():
        sap = a["sap"]
        termo = PESQUISA_POR_NOME.get(sap, str(sap))
        try:
            prods = pesquisar(termo)
        except Exception as e:  # noqa: BLE001
            falta.append((sap, a["nome"], f"erro {e}"))
            continue
        alvo = str(sap) if sap not in PESQUISA_POR_NOME or termo.isdigit() else None
        if termo.isdigit():
            alvo = termo
        escolhido = next((p for p in prods if alvo and p["fields"].get("ProductCode", {}).get("value") == alvo), None)
        if escolhido is None and not alvo:
            escolhido = next((p for p in prods if (p.get("defaultImage") or {}).get("url")), None)
        url = ((escolhido or {}).get("defaultImage") or {}).get("url")
        if not url or "default" in url.lower():
            falta.append((sap, a["nome"], "sem imagem"))
            continue
        bruto = os.path.join(CACHE, f"{sap}_raw")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as r, open(bruto, "wb") as fh:
            fh.write(r.read())
        final = os.path.join(DESTINO, f"Recheio_img_{sap}.resource")
        subprocess.run(["sips", "-s", "format", "jpeg", "-Z", "600", bruto, "--out", final],
                       check=True, capture_output=True)
        with open(os.path.join(DESTINO, f"Recheio_img_{sap}.resource-meta.xml"), "w", encoding="utf-8") as fh:
            fh.write(META.format(desc=f"Imagem do artigo {sap} · {escolhido['name']}"[:250].replace("&", "e")))
        print(f"ok {sap:>8} {a['nome'][:40]:40} ← {escolhido['name']}")
    print(f"\n{len(falta)} sem imagem:")
    for f in falta:
        print("  ", *f)


if __name__ == "__main__":
    main()
