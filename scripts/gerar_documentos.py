#!/usr/bin/env python3
"""Gera os documentos da proposta Recheio: os dois ODT (Extract e Transform) e as plantillas DOCX.

Saída:
  force-app/main/default/omniDataTransforms/RecheioPropostaExtract_1.rpt-meta.xml
  force-app/main/default/omniDataTransforms/RecheioPropostaTransform_1.rpt-meta.xml
  documentos/Proposta_Recheio.docx       insígnia Recheio Cash & Carry (verde)
  documentos/Proposta_Masterchef.docx    insígnia Masterchef, entrega food service (vermelho)
  documentos/MasterchefLogo.png
  force-app/main/default/documentTemplates/Proposta_{Recheio,Masterchef}_1.dt (+ .dt-meta.xml)

Os ODT e os DocumentTemplate desplegam-se como metadata (sf project deploy start).
Uso: python scripts/gerar_documentos.py
"""
from __future__ import annotations

import os
import shutil
import uuid
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ODT_DIR = os.path.join(RAIZ, "force-app", "main", "default", "omniDataTransforms")
DOC_DIR = os.path.join(RAIZ, "documentos")
DT_DIR = os.path.join(RAIZ, "force-app", "main", "default", "documentTemplates")
LOGO_RECHEIO = os.path.join(RAIZ, "force-app", "main", "default", "staticresources", "RecheioLogo.png")
LOGO_MASTERCHEF = os.path.join(DOC_DIR, "MasterchefLogo.png")
EXTRACT, TRANSFORM = "RecheioPropostaExtract", "RecheioPropostaTransform"

# objeto, campo do filtro, valor do filtro, caminho interno, sequência
CONSULTAS = [
    ("Quote", "Id", "Id", "Quote", 1),
    ("Account", "Id", "Quote:AccountId", "Account", 2),
    ("User", "Id", "Quote:CreatedById", "Utilizador", 3),
    ("QuoteLineItem", "QuoteId", "Quote:Id", "Quote:QuoteLineItem", 4),
]
DATA = "Date(dd/MM/yyyy)"
# origem, token, formato
CAMPOS = [
    ("Quote:Name", "PropostaNome", "String"),
    ("Quote:QuoteNumber", "Numero", "String"),
    ("Quote:CreatedDate", "Data", DATA),
    ("Quote:ExpirationDate", "Validade", DATA),
    ("Quote:Recheio_Vigencia_Inicio__c", "VigenciaInicio", DATA),
    ("Quote:Recheio_Vigencia_Fim__c", "VigenciaFim", DATA),
    ("Quote:Recheio_Canal__c", "Canal", "String"),
    ("Quote:Recheio_Loja__c", "Loja", "String"),
    ("Quote:Recheio_Versao__c", "Versao", "Integer"),
    ("Quote:TotalPrice", "TotalSemIVA", "Currency"),
    ("Account:Name", "Cliente", "String"),
    ("Account:Recheio_NIF__c", "NIF", "String"),
    ("Account:Recheio_Cartao__c", "Cartao", "String"),
    ("Account:BillingStreet", "Morada", "String"),
    ("Account:BillingPostalCode", "CodigoPostal", "String"),
    ("Account:BillingCity", "Cidade", "String"),
    ("Account:Recheio_Condicao_Pagamento__c", "Pagamento", "String"),
    ("Utilizador:Name", "Comercial", "String"),
    ("Utilizador:Email", "ComercialEmail", "String"),
    ("Quote:QuoteLineItem:Recheio_Codigo_SAP__c", "Linha:Codigo", "String"),
    ("Quote:QuoteLineItem:RLM_ProductName__c", "Linha:Artigo", "String"),
    ("Quote:QuoteLineItem:Recheio_Unidade__c", "Linha:Unidade", "String"),
    ("Quote:QuoteLineItem:Quantity", "Linha:Quantidade", "Integer"),
    ("Quote:QuoteLineItem:NetUnitPrice", "Linha:Preco", "Currency"),
    ("Quote:QuoteLineItem:NetTotalPrice", "Linha:Total", "Currency"),
]


# ---------------------------------------------------------------- ODT
def chave(*partes):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "recheio-docgen/" + "/".join(partes)))


def item(nome, campos):
    ordem = ["disabled", "filterGroup", "filterOperator", "filterValue", "globalKey", "inputFieldName",
             "inputObjectName", "inputObjectQuerySequence", "linkedObjectSequence", "name", "outputCreationSequence",
             "outputFieldFormat", "outputFieldName", "outputObjectName", "requiredForUpsert", "transformValuesMappings",
             "upsertKey"]
    base = dict(disabled="false", filterGroup="0.0", linkedObjectSequence="0.0", name=nome, outputObjectName="json",
                requiredForUpsert="false", upsertKey="false")
    base.update(campos)
    corpo = "".join(f"        <{k}>{escape(str(base[k]))}</{k}>\n" for k in ordem if base.get(k) is not None)
    return f"    <omniDataTransformItem>\n{corpo}    </omniDataTransformItem>\n"


def odt(nome, tipo, itens, extra=""):
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<OmniDataTransform xmlns="http://soap.sforce.com/2006/04/metadata">
    <active>true</active>
    <assignmentRulesUsed>false</assignmentRulesUsed>
    <deletedOnSuccess>false</deletedOnSuccess>
    <errorIgnored>false</errorIgnored>
    <fieldLevelSecurityEnabled>false</fieldLevelSecurityEnabled>
    <inputType>JSON</inputType>
    <isManagedUsingStdDesigner>false</isManagedUsingStdDesigner>
    <name>{nome}</name>
    <nullInputsIncludedInOutput>false</nullInputsIncludedInOutput>
{"".join(itens)}    <outputType>JSON</outputType>
    <processSuperBulk>false</processSuperBulk>
    <responseCacheTtlMinutes>0.0</responseCacheTtlMinutes>
    <rollbackOnError>false</rollbackOnError>
    <sourceObjectDefault>false</sourceObjectDefault>
    <synchronousProcessThreshold>0.0</synchronousProcessThreshold>
{extra}    <type>{tipo}</type>
    <uniqueName>{nome}_1</uniqueName>
    <versionNumber>1.0</versionNumber>
    <xmlDeclarationRemoved>false</xmlDeclarationRemoved>
</OmniDataTransform>
"""


def gerar_odts():
    itens = [item(EXTRACT, dict(filterOperator="=", filterValue=valor, globalKey=chave(EXTRACT, caminho),
                                inputFieldName=campo, inputObjectName=obj, inputObjectQuerySequence=f"{seq}.0",
                                outputCreationSequence="0.0", outputFieldName=caminho))
             for obj, campo, valor, caminho, seq in CONSULTAS]
    itens += [item(EXTRACT, dict(globalKey=chave(EXTRACT, token), inputFieldName=origem, inputObjectQuerySequence="0.0",
                                 outputCreationSequence="1.0", outputFieldFormat=fmt, outputFieldName=token,
                                 transformValuesMappings="{ }"))
              for origem, token, fmt in CAMPOS]
    trans = [item(TRANSFORM, dict(globalKey=chave(TRANSFORM, token), inputFieldName=token, inputObjectQuerySequence="0.0",
                                  outputCreationSequence="1.0", outputFieldName=token, transformValuesMappings="{ }"))
             for _, token, _ in CAMPOS]
    os.makedirs(ODT_DIR, exist_ok=True)
    with open(os.path.join(ODT_DIR, f"{EXTRACT}_1.rpt-meta.xml"), "w", encoding="utf-8") as f:
        f.write(odt(EXTRACT, "Extract", itens))
    with open(os.path.join(ODT_DIR, f"{TRANSFORM}_1.rpt-meta.xml"), "w", encoding="utf-8") as f:
        f.write(odt(TRANSFORM, "Transform", trans, "    <targetOutputFileName>Proposta</targetOutputFileName>\n"))


# ---------------------------------------------------------------- DOCX
INSIGNIAS = {
    "Recheio": dict(
        ficheiro="Proposta_Recheio.docx", logo=LOGO_RECHEIO, logo_cm=4.6, cor="00773D", cor_clara="ECF4F1",
        titulo="Proposta comercial", subtitulo="Recheio Cash & Carry",
        condicoes=[
            "Preços em euros, sem IVA; acresce IVA à taxa legal em vigor.",
            "Preços fixos durante a vigência indicada para os artigos desta proposta (Cardex).",
            "Levantamento na loja indicada com o cartão Recheio do cliente; as quantidades são de referência anual.",
            "Artigos descontinuados durante a vigência são substituídos por um equivalente com o mesmo preço, com o acordo do cliente.",
            "Promoções de loja e folheto acumulam com estes preços quando forem mais favoráveis ao cliente.",
        ],
        rodape="Recheio Cash & Carry · Loja de {{Loja}} · Proposta válida até {{Validade}}",
    ),
    "Masterchef": dict(
        ficheiro="Proposta_Masterchef.docx", logo=LOGO_MASTERCHEF, logo_cm=4.6, cor="A30000", cor_clara="FBEDED",
        titulo="Proposta food service", subtitulo="Masterchef · Distribuição para a restauração",
        condicoes=[
            "Preços em euros, sem IVA; acresce IVA à taxa legal em vigor.",
            "Preços fixos durante a vigência indicada para os artigos desta proposta (Cardex).",
            "Entrega nas instalações do cliente: encomenda até às 18h00 para entrega no dia útil seguinte; encomenda mínima de 150 € sem IVA.",
            "Congelados e refrigerados entregues em viatura com temperatura controlada, com registo de temperatura.",
            "Artigos descontinuados durante a vigência são substituídos por um equivalente com o mesmo preço, com o acordo do cliente.",
        ],
        rodape="Masterchef · Recheio Food Service · Proposta válida até {{Validade}}",
    ),
}
COLUNAS = [("Código SAP", 2.2), ("Artigo", 6.6), ("Unidade", 2.6), ("Qtd.", 1.5), ("Preço s/ IVA", 2.3), ("Total s/ IVA", 2.4)]
LINHA = ["{{#Linha}}{{Codigo}}", "{{Artigo}}", "{{Unidade}}", "{{Quantidade}}", "{{Preco}}", "{{Total}}{{/Linha}}"]


def logo_masterchef():
    img = Image.new("RGBA", (460, 130), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, 459, 129), radius=18, fill=(163, 0, 0, 255))
    fonte = "/System/Library/Fonts/Helvetica.ttc"
    grande = ImageFont.truetype(fonte, 64, index=1)
    pequena = ImageFont.truetype(fonte, 22, index=0)
    d.text((230, 52), "MASTERCHEF", font=grande, fill="white", anchor="mm")
    d.text((230, 104), "food service · Recheio", font=pequena, fill=(255, 225, 225), anchor="mm")
    img.save(LOGO_MASTERCHEF)


def sombrear(celula, cor):
    pr = celula._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), cor)
    pr.append(shd)


def sem_bordas(tabela):
    borders = OxmlElement("w:tblBorders")
    for lado in ("top", "left", "bottom", "right", "insideH", "insideV"):
        b = OxmlElement(f"w:{lado}")
        b.set(qn("w:val"), "nil")
        borders.append(b)
    tabela._tbl.tblPr.append(borders)


def bordas_finas(tabela, cor="D0D7D3"):
    borders = OxmlElement("w:tblBorders")
    for lado in ("top", "bottom", "insideH"):
        b = OxmlElement(f"w:{lado}")
        b.set(qn("w:val"), "single")
        b.set(qn("w:sz"), "4")
        b.set(qn("w:color"), cor)
        borders.append(b)
    for lado in ("left", "right", "insideV"):
        b = OxmlElement(f"w:{lado}")
        b.set(qn("w:val"), "nil")
        borders.append(b)
    tabela._tbl.tblPr.append(borders)


def texto(par, t, tamanho=9.5, negrito=False, cor=None):
    r = par.add_run(t)
    r.font.size = Pt(tamanho)
    r.bold = negrito
    if cor:
        r.font.color.rgb = RGBColor.from_string(cor)
    return r


def paragrafo(destino, t="", tamanho=9.5, negrito=False, cor=None, alinhar=None, depois=2):
    p = destino.add_paragraph()
    p.paragraph_format.space_after = Pt(depois)
    p.paragraph_format.space_before = Pt(0)
    if alinhar:
        p.alignment = alinhar
    if t:
        texto(p, t, tamanho, negrito, cor)
    return p


def gerar_docx(nome, cfg):
    doc = Document()
    sec = doc.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    sec.left_margin = sec.right_margin = Cm(1.6)
    sec.top_margin, sec.bottom_margin = Cm(1.4), Cm(1.4)
    estilo = doc.styles["Normal"]
    estilo.font.name = "Calibri"
    estilo.font.size = Pt(9.5)

    topo = doc.add_table(rows=1, cols=2)
    sem_bordas(topo)
    esq, dir_ = topo.rows[0].cells
    esq.width, dir_.width = Cm(8), Cm(9.8)
    esq.paragraphs[0].add_run().add_picture(cfg["logo"], width=Cm(cfg["logo_cm"]))
    p = dir_.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    texto(p, cfg["titulo"].upper(), 15, True, cfg["cor"])
    p2 = paragrafo(dir_, "{{PropostaNome}}", 10.5, True, alinhar=WD_ALIGN_PARAGRAPH.RIGHT)
    paragrafo(dir_, "N.º {{Numero}} · Versão {{Versao}} · {{Data}}", 9, cor="5A6B63", alinhar=WD_ALIGN_PARAGRAPH.RIGHT)
    p2.paragraph_format.space_before = Pt(2)

    faixa = paragrafo(doc, depois=6)
    pPr = faixa._p.get_or_add_pPr()
    bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "18")
    bottom.set(qn("w:color"), cfg["cor"])
    bdr.append(bottom)
    pPr.append(bdr)

    blocos = doc.add_table(rows=1, cols=2)
    sem_bordas(blocos)
    c1, c2 = blocos.rows[0].cells
    for c in (c1, c2):
        sombrear(c, cfg["cor_clara"])
    c1.paragraphs[0].paragraph_format.space_after = Pt(2)
    texto(c1.paragraphs[0], "CLIENTE", 8, True, cfg["cor"])
    paragrafo(c1, "{{Cliente}}", 11, True)
    paragrafo(c1, "NIF {{NIF}} · Cartão Recheio {{Cartao}}", 9)
    paragrafo(c1, "{{Morada}}", 9)
    paragrafo(c1, "{{CodigoPostal}} {{Cidade}}", 9, depois=4)
    texto(c2.paragraphs[0], "CONDIÇÕES DA PROPOSTA", 8, True, cfg["cor"])
    paragrafo(c2, "Vigência: {{VigenciaInicio}} a {{VigenciaFim}}", 9.5, True)
    paragrafo(c2, "Canal: {{Canal}} · Loja: {{Loja}}", 9)
    paragrafo(c2, "Pagamento: {{Pagamento}}", 9)
    paragrafo(c2, "Validade da proposta: {{Validade}}", 9, depois=4)

    paragrafo(doc, depois=4)
    paragrafo(doc, "Exmos. Senhores,", 9.5, depois=3)
    paragrafo(doc, "Temos o prazer de apresentar a nossa proposta de preços para o período de {{VigenciaInicio}} a "
                   "{{VigenciaFim}}. Os preços abaixo são fixos durante toda a vigência para os artigos indicados.",
              9.5, depois=8)

    tabela = doc.add_table(rows=2, cols=len(COLUNAS))
    tabela.alignment = WD_TABLE_ALIGNMENT.CENTER
    bordas_finas(tabela)
    for i, (titulo, largura) in enumerate(COLUNAS):
        cab, dado = tabela.rows[0].cells[i], tabela.rows[1].cells[i]
        cab.width = dado.width = Cm(largura)
        sombrear(cab, cfg["cor"])
        pc = cab.paragraphs[0]
        texto(pc, titulo, 8.5, True, "FFFFFF")
        pd = dado.paragraphs[0]
        texto(pd, LINHA[i], 8.5)
        if i >= 3:
            pc.alignment = pd.alignment = WD_ALIGN_PARAGRAPH.RIGHT

    paragrafo(doc, depois=2)
    total = paragrafo(doc, alinhar=WD_ALIGN_PARAGRAPH.RIGHT, depois=10)
    texto(total, "Total da proposta, sem IVA:  ", 10.5, True)
    texto(total, "{{TotalSemIVA}}", 12, True, cfg["cor"])

    paragrafo(doc, "CONDIÇÕES GERAIS", 8.5, True, cfg["cor"], depois=3)
    for c in cfg["condicoes"]:
        paragrafo(doc, "–  " + c, 8.5, cor="3A4A42", depois=1)

    paragrafo(doc, depois=12)
    ass = doc.add_table(rows=1, cols=2)
    sem_bordas(ass)
    a1, a2 = ass.rows[0].cells
    texto(a1.paragraphs[0], "Pelo " + nome, 8.5, True, cfg["cor"])
    paragrafo(a1, "{{Comercial}}", 9.5, True)
    paragrafo(a1, "{{ComercialEmail}}", 8.5, cor="5A6B63")
    texto(a2.paragraphs[0], "Aceitação do cliente", 8.5, True, cfg["cor"])
    paragrafo(a2, "Nome e assinatura: ______________________", 9, depois=6)
    paragrafo(a2, "Data: ____ / ____ / ________", 9)

    paragrafo(doc, depois=14)
    paragrafo(doc, cfg["rodape"], 7.5, cor="7A8A82", alinhar=WD_ALIGN_PARAGRAPH.CENTER)

    os.makedirs(DOC_DIR, exist_ok=True)
    doc.save(os.path.join(DOC_DIR, cfg["ficheiro"]))


# ---------------------------------------------------------------- DocumentTemplate (metadata)
def gerar_document_template(cfg):
    """Metadata DocumentTemplate: o binário .dt é o próprio DOCX e o tokenList é obrigatório para o DGP."""
    nome = cfg["ficheiro"].removesuffix(".docx")
    os.makedirs(DT_DIR, exist_ok=True)
    shutil.copyfile(os.path.join(DOC_DIR, cfg["ficheiro"]), os.path.join(DT_DIR, f"{nome}_1.dt"))
    tokens = ",".join(token for _, token, _ in CAMPOS)
    with open(os.path.join(DT_DIR, f"{nome}_1.dt-meta.xml"), "w", encoding="utf-8") as f:
        f.write(f"""<?xml version="1.0" encoding="UTF-8"?>
<DocumentTemplate xmlns="http://soap.sforce.com/2006/04/metadata">
    <documentGenerationMechanism>ServerSide</documentGenerationMechanism>
    <extractOmniDataTransformName>{EXTRACT}</extractOmniDataTransformName>
    <fileExtension>docx</fileExtension>
    <hasBatchableSection>false</hasBatchableSection>
    <isActive>true</isActive>
    <isSectionProcessed>false</isSectionProcessed>
    <mapperOmniDataTransformName>{TRANSFORM}</mapperOmniDataTransformName>
    <name>{nome}</name>
    <shouldDisplayUnmappedToken>false</shouldDisplayUnmappedToken>
    <shouldExtractEmbeddedTmplToken>false</shouldExtractEmbeddedTmplToken>
    <status>Active</status>
    <tokenList>{tokens}</tokenList>
    <tokenMappingMethodType>OmniDataTransform</tokenMappingMethodType>
    <tokenMappingType>JSON</tokenMappingType>
    <type>MicrosoftWord</type>
    <uniqueName>{nome}_1</uniqueName>
    <usageType>Revenue_Lifecycle_Management</usageType>
    <versionNumber>1</versionNumber>
</DocumentTemplate>
""")


def main():
    gerar_odts()
    os.makedirs(DOC_DIR, exist_ok=True)
    logo_masterchef()
    for nome, cfg in INSIGNIAS.items():
        gerar_docx(nome, cfg)
        gerar_document_template(cfg)
    print(f"ODT: {EXTRACT}, {TRANSFORM} ({len(CAMPOS)} campos) · DOCX em {DOC_DIR} · DocumentTemplate em {DT_DIR}")


if __name__ == "__main__":
    main()
