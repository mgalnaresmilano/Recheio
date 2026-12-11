#!/usr/bin/env python3
"""Gera o contrato Cardex no Salesforce Contracts (CLM): biblioteca de cláusulas, Data Mappers e
os modelos Microsoft Word.

Saída:
  force-app/main/default/clauseCatgConfigurations/Recheio_*.clauseCatgConfiguration-meta.xml
  force-app/main/default/omniDataTransforms/RecheioContratoExtract_1 / RecheioContratoTransform_1
  documentos/Contrato_Cardex_Recheio.docx          documento do cliente (CLM, assinatura DocuSign)
  documentos/Contrato_Cardex_Interno.docx          revisão interna com custos e margens (DocGen)
  documentos/ContratoFaixa.png                     faixa de marca com artigos do catálogo
  force-app/main/default/documentTemplates/Contrato_Cardex_{Recheio,Interno}_1.dt (+ .dt-meta.xml)

O documento do cliente não mostra custos nem markup: a margem interna fica na versão interna e no
painel do contrato. As cláusulas vêm da biblioteca do CLM: RecheioClausulasContrato junta as
cláusulas ativas das categorias Recheio, resolve os tokens com os valores do contrato e guarda o
texto em Contract.Recheio_Clausulas__c, que o modelo imprime com {{RTB_Clausulas}}. A geração no
servidor com Data Mapper deixa vazios os tokens de cláusula {{CL_...}}.

Ordem: deploy das categorias, `python scripts/semear_clausulas.py` (sets, cláusulas e tokens na org),
deploy dos ODT e dos DocumentTemplate, e ativação dos modelos (semear_clausulas.py --ativar-modelos).
Uso: python scripts/gerar_contrato.py
"""
from __future__ import annotations

import os
import re
import shutil

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont

from gerar_documentos import bordas_finas, chave, item, odt, paragrafo, sem_bordas, sombrear, texto

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT = os.path.join(RAIZ, "force-app", "main", "default")
ODT_DIR = os.path.join(DEFAULT, "omniDataTransforms")
DT_DIR = os.path.join(DEFAULT, "documentTemplates")
CAT_DIR = os.path.join(DEFAULT, "clauseCatgConfigurations")
DOC_DIR = os.path.join(RAIZ, "documentos")
RECURSOS = os.path.join(DEFAULT, "staticresources")
LOGO = os.path.join(RECURSOS, "RecheioLogo.png")
FAIXA = os.path.join(DOC_DIR, "ContratoFaixa.png")
EXTRACT, TRANSFORM = "RecheioContratoExtract", "RecheioContratoTransform"
IDIOMA = "pt_BR"  # a biblioteca de cláusulas não tem pt_PT
VERDE, VERDE_ESCURO, VERDE_CLARO, CINZA = "00773D", "005B32", "ECF4F1", "5A6B63"
FONTE = "/System/Library/Fonts/Helvetica.ttc"

# ---------------------------------------------------------------- biblioteca de cláusulas
# Merge tokens {{X}}: valores do contrato, vindos do Transform. Placeholders <<X>>: valor por omissão
# que o comercial pode mudar no Word (Microsoft 365) antes de enviar.
CATEGORIAS = [
    ("Recheio_Cardex_Precos", "Recheio · Cardex e preços", "Recheio Cardex e preços"),
    ("Recheio_Pagamento", "Recheio · Pagamento e rappel", "Recheio Pagamento e rappel"),
    ("Recheio_Abastecimento", "Recheio · Abastecimento", "Recheio Abastecimento"),
    ("Recheio_Vigencia_Juridico", "Recheio · Vigência e jurídico", "Recheio Vigência e jurídico"),
]
PLACEHOLDERS = {
    "Prazo de resposta": "5 dias úteis",
    "Encomenda mínima": "150 €",
    "Prazo de confidencialidade": "dois anos",
    "Foro competente": "comarca de Lisboa",
}
CLAUSULAS = [
    ("Recheio_Cardex_Precos", "Objeto e âmbito do Cardex",
     "O presente contrato fixa as condições comerciais do {{CardexNome}} entre a Recheio Cash & Carry, S.A. e "
     "{{Cliente}}, NIF {{NIF}}, para os {{NumeroArtigos}} artigos do Anexo I (Cardex). Aplica-se às compras feitas "
     "com o cartão Recheio do Cliente e dos seus {{Restaurantes}} estabelecimentos."),
    ("Recheio_Cardex_Precos", "Preços contratuais",
     "De {{VigenciaInicio}} a {{VigenciaFim}}, a Recheio garante ao Cliente os preços líquidos do Anexo I, sem IVA. "
     "Os preços aplicam-se automaticamente no POS da loja de {{Loja}} e nas encomendas do canal {{Canal}}. As "
     "promoções de loja e de folheto acumulam com o Cardex sempre que forem mais favoráveis ao Cliente."),
    ("Recheio_Cardex_Precos", "Revisão de preços",
     "Os preços podem ser revistos uma única vez durante a vigência, só por subida comprovada do custo de aquisição "
     "superior a 5 %, com um aumento máximo de {{TetoRevisao}} % por artigo e pré-aviso escrito de {{PreAvisoRevisao}} "
     "dias. O Cliente pode recusar a revisão e retirar o artigo do Cardex sem qualquer penalização."),
    ("Recheio_Cardex_Precos", "Alinhamento competitivo",
     "Se o Cliente apresentar uma proposta escrita de um concorrente para um artigo equivalente, em condições "
     "comparáveis de volume e serviço, a Recheio responde no prazo de <<Prazo de resposta>> e pode alinhar o preço "
     "ou propor um artigo equivalente de marca própria (Masterchef, Gourmês) a preço igual ou inferior."),
    ("Recheio_Pagamento", "Condições de pagamento",
     "As faturas são pagas a {{CondicaoPagamento}}, por débito direto ou transferência bancária, dentro do limite de "
     "crédito atribuído ao Cliente. Um atraso superior a 15 dias suspende os preços do Cardex até à regularização e "
     "vence juros de mora à taxa legal aplicável às transações comerciais."),
    ("Recheio_Pagamento", "Rappel por volume",
     "Se as compras anuais dos artigos do Cardex atingirem {{VolumeRappel}}, sem IVA, a Recheio concede ao Cliente "
     "um rappel de {{Rappel}} % sobre o total faturado nesses artigos, pago por nota de crédito até 31 de janeiro do "
     "ano seguinte."),
    ("Recheio_Pagamento", "Volume de referência",
     "O valor anual previsto do Cardex é de {{ValorAnual}}, sem IVA, calculado com as quantidades de referência do "
     "Anexo I. As quantidades são indicativas: não constituem obrigação de compra mínima, mas servem de base à "
     "revisão das condições na renovação."),
    ("Recheio_Abastecimento", "Abastecimento e serviço",
     "O Cliente abastece-se na loja Recheio de {{Loja}} com o cartão Recheio. As encomendas com entrega Masterchef "
     "fazem-se até às 18h00 para entrega no dia útil seguinte, com encomenda mínima de <<Encomenda mínima>> sem IVA, "
     "em viatura com temperatura controlada e registo de temperatura."),
    ("Recheio_Abastecimento", "Artigos descontinuados e substituições",
     "Se um artigo do Cardex for descontinuado pelo fornecedor, a Recheio propõe um substituto equivalente, de "
     "qualidade igual ou superior, ao mesmo preço líquido até ao fim da vigência. A substituição só produz efeitos "
     "com o acordo do Cliente."),
    ("Recheio_Vigencia_Juridico", "Vigência e renovação",
     "O contrato vigora de {{VigenciaInicio}} a {{VigenciaFim}}. A Recheio apresenta a proposta de renovação até "
     "{{PreAvisoRenovacao}} dias antes do fim da vigência; até à assinatura do novo Cardex, mantêm-se os preços em "
     "vigor por um período máximo de 30 dias."),
    ("Recheio_Vigencia_Juridico", "Confidencialidade e proteção de dados",
     "As partes mantêm confidenciais os preços e as condições deste contrato durante a vigência e nos "
     "<<Prazo de confidencialidade>> seguintes. Os dados pessoais dos representantes do Cliente são tratados pela "
     "Recheio nos termos do RGPD, apenas para a gestão desta relação comercial."),
    ("Recheio_Vigencia_Juridico", "Lei aplicável e foro",
     "O contrato rege-se pela lei portuguesa. Para qualquer litígio, as partes elegem o foro da "
     "<<Foro competente>>, com renúncia a qualquer outro."),
]


def nome_set(cat):
    return next(s for c, _, s in CATEGORIAS if c == cat)


def tokens(conteudo):
    merge = list(dict.fromkeys(re.findall(r"\{\{(\w+)\}\}", conteudo)))
    marcadores = list(dict.fromkeys(re.findall(r"<<([^>]+)>>", conteudo)))
    return merge, marcadores


def gerar_categorias():
    os.makedirs(CAT_DIR, exist_ok=True)
    for nome, rotulo, _ in CATEGORIAS:
        with open(os.path.join(CAT_DIR, f"{nome}.clauseCatgConfiguration-meta.xml"), "w", encoding="utf-8") as f:
            f.write(f"""<?xml version="1.0" encoding="UTF-8"?>
<ClauseCatgConfiguration xmlns="http://soap.sforce.com/2006/04/metadata">
    <masterLabel>{rotulo.replace('&', '&amp;')}</masterLabel>
    <usageType>ContractClauseCategory</usageType>
</ClauseCatgConfiguration>
""")


# ---------------------------------------------------------------- ODT
# objeto, campo do filtro, valor do filtro, caminho interno, sequência
CONSULTAS = [
    ("Contract", "Id", "Id", "Contrato", 1),
    ("Quote", "Id", "Contrato:SourceQuoteId", "Proposta", 2),
    ("Account", "Id", "Contrato:AccountId", "Conta", 3),
    ("Contact", "Id", "Contrato:Recheio_Decisor__c", "Decisor", 4),
    ("User", "Id", "Contrato:OwnerId", "Comercial", 5),
    ("User", "Id", "Contrato:Recheio_Signatario__c", "Signatario", 6),
    ("QuoteLineItem", "QuoteId", "Proposta:Id", "Proposta:QuoteLineItem", 7),
]
DATA = "Date(dd/MM/yyyy)"
PCT = "Number(1)"
# origem, token, formato
CAMPOS = [
    ("Contrato:Name", "CardexNome", "String"),
    ("Contrato:ContractNumber", "NumeroContrato", "String"),
    ("Contrato:StartDate", "VigenciaInicio", DATA),
    ("Contrato:EndDate", "VigenciaFim", DATA),
    ("Contrato:Recheio_Insignia__c", "Insignia", "String"),
    ("Contrato:Recheio_Canal__c", "Canal", "String"),
    ("Contrato:Recheio_Loja__c", "Loja", "String"),
    ("Contrato:Recheio_Restaurantes__c", "Restaurantes", "Integer"),
    ("Contrato:Recheio_Proposta_Versao__c", "Versao", "Integer"),
    ("Contrato:Recheio_N_Artigos__c", "NumeroArtigos", "Integer"),
    ("Contrato:Recheio_Valor_Anual__c", "ValorAnual", "Currency"),
    ("Contrato:Recheio_Valor_PVP__c", "ValorPVP", "Currency"),
    ("Contrato:Recheio_Poupanca_Cliente__c", "PoupancaPVP", "Currency"),
    ("Contrato:Recheio_Desconto_Medio__c", "DescontoMedio", PCT),
    ("Contrato:Recheio_Condicao_Pagamento__c", "CondicaoPagamento", "String"),
    ("Contrato:Recheio_Teto_Revisao__c", "TetoRevisao", PCT),
    ("Contrato:Recheio_Pre_Aviso_Revisao__c", "PreAvisoRevisao", "Integer"),
    ("Contrato:Recheio_Pre_Aviso_Renovacao__c", "PreAvisoRenovacao", "Integer"),
    ("Contrato:Recheio_Rappel__c", "Rappel", PCT),
    ("Contrato:Recheio_Volume_Rappel__c", "VolumeRappel", "Currency"),
    ("Contrato:Recheio_Custo_Total__c", "CustoTotal", "Currency"),
    ("Contrato:Recheio_Margem_Valor__c", "MargemValor", "Currency"),
    ("Contrato:Recheio_Margem__c", "Margem", PCT),
    ("Contrato:Recheio_Markup__c", "Markup", PCT),
    ("Contrato:Recheio_Linhas_Vermelho__c", "LinhasVermelho", "Integer"),
    ("Contrato:Recheio_Aprovado_Por__c", "AprovadoPor", "String"),
    ("Contrato:Recheio_Data_Aprovacao__c", "DataAprovacao", DATA),
    ("Contrato:Recheio_Justificacao_Margem__c", "Justificacao", "String"),
    ("Contrato:Recheio_Concorrente__c", "Concorrente", "String"),
    ("Contrato:Recheio_Clausulas__c", "RTB_Clausulas", "String"),
    ("Proposta:QuoteNumber", "PropostaNumero", "String"),
    ("Proposta:Name", "PropostaNome", "String"),
    ("Conta:Name", "Cliente", "String"),
    ("Conta:Recheio_NIF__c", "NIF", "String"),
    ("Conta:Recheio_Cartao__c", "Cartao", "String"),
    ("Conta:BillingStreet", "Morada", "String"),
    ("Conta:BillingPostalCode", "CodigoPostal", "String"),
    ("Conta:BillingCity", "Cidade", "String"),
    ("Decisor:Name", "Decisor", "String"),
    ("Decisor:Title", "DecisorCargo", "String"),
    ("Decisor:Email", "DecisorEmail", "String"),
    ("Comercial:Name", "Comercial", "String"),
    ("Comercial:Email", "ComercialEmail", "String"),
    ("Signatario:Name", "SignatarioRecheio", "String"),
    ("Signatario:Title", "SignatarioCargo", "String"),
    ("Proposta:QuoteLineItem:Recheio_Codigo_SAP__c", "Linha:Codigo", "String"),
    ("Proposta:QuoteLineItem:RLM_ProductName__c", "Linha:Artigo", "String"),
    ("Proposta:QuoteLineItem:Recheio_Familia__c", "Linha:Familia", "String"),
    ("Proposta:QuoteLineItem:Recheio_Unidade__c", "Linha:Unidade", "String"),
    ("Proposta:QuoteLineItem:Quantity", "Linha:Quantidade", "Integer"),
    ("Proposta:QuoteLineItem:Recheio_PVP__c", "Linha:PVP", "Currency"),
    ("Proposta:QuoteLineItem:NetUnitPrice", "Linha:Preco", "Currency"),
    ("Proposta:QuoteLineItem:Recheio_Desconto_PVP__c", "Linha:Desconto", PCT),
    ("Proposta:QuoteLineItem:NetTotalPrice", "Linha:Total", "Currency"),
    ("Proposta:QuoteLineItem:UnitCost", "Linha:Custo", "Currency"),
    ("Proposta:QuoteLineItem:Recheio_Markup__c", "Linha:Markup", PCT),
    ("Proposta:QuoteLineItem:Recheio_Semaforo__c", "Linha:Semaforo", "String"),
]


def gerar_odts():
    itens = [item(EXTRACT, dict(filterOperator="=", filterValue=valor, globalKey=chave(EXTRACT, "consulta", caminho),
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
        f.write(odt(TRANSFORM, "Transform", trans, "    <targetOutputFileName>Contrato</targetOutputFileName>\n"))


# ---------------------------------------------------------------- faixa de marca
ARTIGOS_FAIXA = ["104361", "842630", "494399", "865246", "626563", "900201"]


def gerar_faixa():
    """Faixa de 18 cm: bloco verde com a mensagem e seis artigos do catálogo Recheio."""
    largura, altura = 2400, 520
    img = Image.new("RGB", (largura, altura), "white")
    d = ImageDraw.Draw(img)
    bloco = 900
    for x in range(bloco):
        t = x / bloco
        cor = tuple(int(a + (b - a) * t) for a, b in zip((0, 91, 50), (0, 119, 61)))
        d.line([(x, 0), (x, altura)], fill=cor)
    d.polygon([(bloco, 0), (bloco + 90, 0), (bloco, altura)], fill=(0, 119, 61))
    pequena = ImageFont.truetype(FONTE, 34, index=1)
    grande = ImageFont.truetype(FONTE, 66, index=1)
    media = ImageFont.truetype(FONTE, 34, index=0)
    d.text((70, 120), "CARDEX RECHEIO", font=pequena, fill=(190, 230, 208))
    d.text((70, 180), "Os preços do seu", font=grande, fill="white")
    d.text((70, 258), "negócio, garantidos.", font=grande, fill="white")
    d.text((70, 360), "Condições comerciais contratadas para todo o ano", font=media, fill=(214, 238, 225))
    x0, margem = bloco + 130, 50
    passo = (largura - x0 - margem) // len(ARTIGOS_FAIXA)
    cartao = passo - 26
    for i, sku in enumerate(ARTIGOS_FAIXA):
        x = x0 + i * passo + 13
        y = (altura - cartao) // 2 + (22 if i % 2 else -22)
        d.rounded_rectangle([(x + 4, y + 6), (x + cartao + 4, y + cartao + 6)], 22, fill=(226, 236, 231))
        d.rounded_rectangle([(x, y), (x + cartao, y + cartao)], 22, fill="white", outline=(214, 228, 221), width=3)
        foto = Image.open(os.path.join(RECURSOS, f"Recheio_img_{sku}.resource")).convert("RGB")
        foto.thumbnail((cartao - 44, cartao - 44), Image.LANCZOS)
        img.paste(foto, (x + (cartao - foto.width) // 2, y + (cartao - foto.height) // 2))
    d.rectangle([(0, altura - 10), (largura, altura)], fill=(0, 91, 50))
    os.makedirs(DOC_DIR, exist_ok=True)
    img.save(FAIXA, optimize=True)


# ---------------------------------------------------------------- DOCX
def linha_inferior(par, cor=VERDE, espessura="12"):
    pPr = par._p.get_or_add_pPr()
    bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), espessura)
    bottom.set(qn("w:color"), cor)
    bottom.set(qn("w:space"), "2")
    bdr.append(bottom)
    pPr.append(bdr)


def margens_celula(celula, cima=80, baixo=80, esq=120, dir_=120):
    tcPr = celula._tc.get_or_add_tcPr()
    mar = OxmlElement("w:tcMar")
    for lado, v in (("top", cima), ("bottom", baixo), ("start", esq), ("end", dir_)):
        e = OxmlElement(f"w:{lado}")
        e.set(qn("w:w"), str(v))
        e.set(qn("w:type"), "dxa")
        mar.append(e)
    tcPr.append(mar)


def borda_superior(celula, cor=VERDE, espessura="24"):
    tcPr = celula._tc.get_or_add_tcPr()
    b = OxmlElement("w:tcBorders")
    top = OxmlElement("w:top")
    top.set(qn("w:val"), "single")
    top.set(qn("w:sz"), espessura)
    top.set(qn("w:color"), cor)
    b.append(top)
    tcPr.append(b)


def repetir_cabecalho(linha):
    trPr = linha._tr.get_or_add_trPr()
    h = OxmlElement("w:tblHeader")
    h.set(qn("w:val"), "true")
    trPr.append(h)


def invisivel(par, t):
    """Âncoras do DocuSign (\\sfSignHere1\\…): texto branco e pequeno, lido pelo DocuSign mas não visível."""
    r = par.add_run(t)
    r.font.size = Pt(6)
    r.font.color.rgb = RGBColor.from_string("FFFFFF")
    return r


def campo_pagina(par):
    for tipo, val in (("begin", None), (None, "PAGE"), ("end", None)):
        r = par.add_run()
        r.font.size = Pt(7.5)
        r.font.color.rgb = RGBColor.from_string("7A8A82")
        if tipo:
            f = OxmlElement("w:fldChar")
            f.set(qn("w:fldCharType"), tipo)
            r._r.append(f)
        else:
            it = OxmlElement("w:instrText")
            it.set(qn("xml:space"), "preserve")
            it.text = val
            r._r.append(it)


def novo_documento(rodape):
    doc = Document()
    sec = doc.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    sec.left_margin = sec.right_margin = Cm(1.6)
    sec.top_margin, sec.bottom_margin = Cm(1.3), Cm(1.5)
    sec.footer_distance = Cm(0.7)
    estilo = doc.styles["Normal"]
    estilo.font.name = "Calibri"
    estilo.font.size = Pt(9.5)
    p = sec.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    texto(p, rodape + "  ·  Página ", 7.5, cor="7A8A82")
    campo_pagina(p)
    return doc


def cabecalho(doc, titulo, cor_titulo=VERDE, selo=None):
    topo = doc.add_table(rows=1, cols=2)
    sem_bordas(topo)
    esq, dir_ = topo.rows[0].cells
    esq.width, dir_.width = Cm(6.6), Cm(11.2)
    esq.paragraphs[0].add_run().add_picture(LOGO, width=Cm(4.6))
    p = dir_.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    texto(p, titulo, 13.5, True, cor_titulo)
    paragrafo(dir_, "{{CardexNome}}", 11, True, alinhar=WD_ALIGN_PARAGRAPH.RIGHT)
    paragrafo(dir_, "Contrato n.º {{NumeroContrato}} · Proposta {{PropostaNumero}}, versão {{Versao}}", 8.5,
              cor=CINZA, alinhar=WD_ALIGN_PARAGRAPH.RIGHT, depois=0)
    if selo:
        s = paragrafo(dir_, alinhar=WD_ALIGN_PARAGRAPH.RIGHT, depois=0)
        r = texto(s, f"  {selo}  ", 8, True, "FFFFFF")
        sh = OxmlElement("w:shd")
        sh.set(qn("w:val"), "clear")
        sh.set(qn("w:fill"), "B42318")
        r._r.get_or_add_rPr().append(sh)
    linha_inferior(paragrafo(doc, depois=6), cor_titulo, "18")


def faixa_kpi(doc, kpis, cor=VERDE):
    t = doc.add_table(rows=1, cols=len(kpis))
    sem_bordas(t)
    largura = 17.8 / len(kpis)
    for c, (rotulo, valor, detalhe) in zip(t.rows[0].cells, kpis):
        c.width = Cm(largura)
        sombrear(c, VERDE_CLARO)
        borda_superior(c, cor)
        margens_celula(c, 110, 110, 140, 100)
        texto(c.paragraphs[0], rotulo, 7.5, True, cor)
        paragrafo(c, valor, 13, True, depois=0)
        if detalhe:
            paragrafo(c, detalhe, 8, cor=CINZA, depois=0)
    paragrafo(doc, depois=4)


def titulo_seccao(doc, t, cor=VERDE, antes=8):
    p = paragrafo(doc, t, 9, True, cor, depois=4)
    p.paragraph_format.space_before = Pt(antes)
    linha_inferior(p, cor, "6")
    return p


def tabela_linhas(doc, colunas, linha, cor=VERDE, numericas_desde=3):
    tabela = doc.add_table(rows=2, cols=len(colunas))
    tabela.alignment = WD_TABLE_ALIGNMENT.CENTER
    bordas_finas(tabela)
    repetir_cabecalho(tabela.rows[0])
    for i, (titulo, largura) in enumerate(colunas):
        cab, dado = tabela.rows[0].cells[i], tabela.rows[1].cells[i]
        cab.width = dado.width = Cm(largura)
        sombrear(cab, cor)
        margens_celula(cab, 60, 60, 70, 70)
        margens_celula(dado, 40, 40, 70, 70)
        pc = cab.paragraphs[0]
        texto(pc, titulo, 7.5, True, "FFFFFF")
        pd = dado.paragraphs[0]
        texto(pd, linha[i], 8)
        if i >= numericas_desde:
            pc.alignment = pd.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    return tabela


def totais(doc, linhas, cor=VERDE):
    t = doc.add_table(rows=len(linhas), cols=2)
    sem_bordas(t)
    t.alignment = WD_TABLE_ALIGNMENT.RIGHT
    for (rotulo, valor, forte), row in zip(linhas, t.rows):
        a, b = row.cells
        a.width, b.width = Cm(6.2), Cm(3.6)
        pa, pb = a.paragraphs[0], b.paragraphs[0]
        pa.alignment = pb.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        # Os totais não se separam entre páginas.
        if row is not t.rows[-1]:
            pa.paragraph_format.keep_with_next = pb.paragraph_format.keep_with_next = True
        texto(pa, rotulo, 10 if forte else 9, forte, None if forte else CINZA)
        texto(pb, valor, 11.5 if forte else 9.5, True, cor if forte else None)
        if forte:
            sombrear(a, VERDE_CLARO)
            sombrear(b, VERDE_CLARO)


def partes(doc):
    blocos = doc.add_table(rows=1, cols=2)
    sem_bordas(blocos)
    c1, c2 = blocos.rows[0].cells
    for c in (c1, c2):
        sombrear(c, VERDE_CLARO)
        margens_celula(c, 110, 110, 160, 120)
    texto(c1.paragraphs[0], "RECHEIO", 7.5, True, VERDE)
    paragrafo(c1, "Recheio Cash & Carry, S.A.", 11, True)
    paragrafo(c1, "{{Insignia}} · Loja de {{Loja}}", 9)
    paragrafo(c1, "Gestor de cliente: {{Comercial}}", 9)
    paragrafo(c1, "{{ComercialEmail}}", 8.5, cor=CINZA, depois=0)
    texto(c2.paragraphs[0], "CLIENTE", 7.5, True, VERDE)
    paragrafo(c2, "{{Cliente}}", 11, True)
    paragrafo(c2, "NIF {{NIF}} · Cartão Recheio {{Cartao}}", 9)
    paragrafo(c2, "{{Morada}}, {{CodigoPostal}} {{Cidade}}", 9)
    paragrafo(c2, "Representado por {{Decisor}}, {{DecisorCargo}}", 8.5, cor=CINZA, depois=0)
    paragrafo(doc, depois=6)


def gerar_docx_cliente():
    doc = novo_documento("Recheio Cash & Carry, S.A. · Contrato de condições comerciais (Cardex) · Confidencial")
    cabecalho(doc, "CONTRATO DE CONDIÇÕES COMERCIAIS")
    doc.add_paragraph().add_run().add_picture(FAIXA, width=Cm(17.8))
    partes(doc)
    faixa_kpi(doc, [
        ("VIGÊNCIA", "{{VigenciaInicio}}", "até {{VigenciaFim}}"),
        ("ARTIGOS NO CARDEX", "{{NumeroArtigos}}", "preços fixos todo o ano"),
        ("VALOR ANUAL PREVISTO", "{{ValorAnual}}", "sem IVA"),
        ("POUPANÇA FACE AO PVP", "{{PoupancaPVP}}", "{{DescontoMedio}} % de desconto médio"),
    ])
    p = paragrafo(doc, "Entre as partes acima identificadas é celebrado o presente contrato de condições comerciais "
                       "(Cardex), que resulta da proposta {{PropostaNumero}}, versão {{Versao}}, aprovada pela Direção "
                       "Comercial da Recheio. O contrato rege-se pelas cláusulas seguintes e pelo Anexo I, que dele faz "
                       "parte integrante.", 9.5, depois=4)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    titulo_seccao(doc, "CLÁUSULAS")
    # O rich text tem de ficar num parágrafo só dele.
    paragrafo(doc, "{{RTB_Clausulas}}", 9, depois=4)

    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    cabecalho(doc, "ANEXO I · CARDEX")
    paragrafo(doc, "Artigos e preços contratuais", 12, True, VERDE, depois=1)
    paragrafo(doc, "Preços em euros, sem IVA, fixos de {{VigenciaInicio}} a {{VigenciaFim}}. As quantidades são de "
                   "referência anual e o desconto é calculado sobre o PVP da loja de {{Loja}}.", 8.5, cor=CINZA, depois=6)
    tabela_linhas(doc, [("Código SAP", 1.6), ("Artigo", 5.2), ("Unidade", 2.2), ("Qtd. anual", 1.6),
                        ("PVP loja", 1.8), ("Preço Cardex", 1.9), ("Desc.", 1.3), ("Total anual", 2.2)],
                  ["{{#Linha}}{{Codigo}}", "{{Artigo}}", "{{Unidade}}", "{{Quantidade}}", "{{PVP}}", "{{Preco}}",
                   "{{Desconto}} %", "{{Total}}{{/Linha}}"])
    paragrafo(doc, depois=4)
    totais(doc, [("Valor anual a PVP da loja", "{{ValorPVP}}", False),
                 ("Poupança do cliente", "{{PoupancaPVP}}", False),
                 ("Valor anual do Cardex, sem IVA", "{{ValorAnual}}", True)])

    titulo_seccao(doc, "ASSINATURAS", antes=16)
    paragrafo(doc, "Feito em duplicado, valendo cada exemplar como original. As partes assinam eletronicamente, "
                   "através de DocuSign; o documento assinado e o certificado de conclusão ficam arquivados no contrato.",
              8.5, cor=CINZA, depois=8)
    ass = doc.add_table(rows=1, cols=2)
    sem_bordas(ass)
    for c, (quem, nome, cargo, n) in zip(ass.rows[0].cells, [
            ("Pelo Cliente", "{{Decisor}}", "{{DecisorCargo}}", 1),
            ("Pela Recheio Cash & Carry, S.A.", "{{SignatarioRecheio}}", "{{SignatarioCargo}}", 2)]):
        c.width = Cm(8.9)
        margens_celula(c, 60, 60, 60, 300)
        texto(c.paragraphs[0], quem, 8.5, True, VERDE)
        paragrafo(c, nome, 10, True, depois=0)
        paragrafo(c, cargo, 8.5, cor=CINZA, depois=14)
        linha = paragrafo(c, depois=1)
        invisivel(linha, f"\\sfSignHere{n}\\")
        linha_inferior(linha, "9AA8A0", "6")
        paragrafo(c, "Assinatura", 7.5, cor=CINZA, depois=6)
        data = paragrafo(c, "Data: ", 8.5, cor=CINZA, depois=0)
        invisivel(data, f"\\sfSignDate{n}\\")

    os.makedirs(DOC_DIR, exist_ok=True)
    doc.save(os.path.join(DOC_DIR, "Contrato_Cardex_Recheio.docx"))


def gerar_docx_interno():
    vermelho = "B42318"
    doc = novo_documento("Recheio Cash & Carry · Revisão interna do contrato · Uso interno, não enviar ao cliente")
    cabecalho(doc, "REVISÃO INTERNA DO CONTRATO", selo="USO INTERNO · NÃO ENVIAR AO CLIENTE")
    paragrafo(doc, "{{Cliente}} · {{Insignia}} · Loja de {{Loja}} · vigência de {{VigenciaInicio}} a {{VigenciaFim}}",
              9.5, True, depois=6)
    faixa_kpi(doc, [
        ("VALOR ANUAL", "{{ValorAnual}}", "{{NumeroArtigos}} artigos"),
        ("CUSTO RECHEIO", "{{CustoTotal}}", "custo de hoje"),
        ("MARGEM", "{{Margem}} %", "{{MargemValor}} por ano"),
        ("MARKUP", "{{Markup}} %", "{{LinhasVermelho}} linhas em vermelho"),
    ])
    blocos = doc.add_table(rows=1, cols=2)
    sem_bordas(blocos)
    c1, c2 = blocos.rows[0].cells
    for c in (c1, c2):
        sombrear(c, "FBF7EE")
        margens_celula(c, 110, 110, 160, 120)
    texto(c1.paragraphs[0], "APROVAÇÃO DA COMERCIAL", 7.5, True, vermelho)
    paragrafo(c1, "{{AprovadoPor}}", 10.5, True)
    paragrafo(c1, "Aprovado em {{DataAprovacao}}", 9)
    paragrafo(c1, "Proposta {{PropostaNumero}}, versão {{Versao}}", 9, depois=0)
    texto(c2.paragraphs[0], "CONDIÇÕES PARA O CLIENTE", 7.5, True, vermelho)
    paragrafo(c2, "Poupança face ao PVP: {{PoupancaPVP}} ({{DescontoMedio}} %)", 9)
    paragrafo(c2, "Pagamento a {{CondicaoPagamento}}", 9)
    paragrafo(c2, "Rappel de {{Rappel}} % a partir de {{VolumeRappel}}", 9)
    paragrafo(c2, "Concorrente de referência: {{Concorrente}}", 9, depois=0)
    titulo_seccao(doc, "JUSTIFICAÇÃO DA MARGEM", vermelho)
    paragrafo(doc, "{{Justificacao}}", 9, depois=6).alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    titulo_seccao(doc, "LINHAS DO CARDEX COM CUSTO E MARKUP", vermelho)
    tabela_linhas(doc, [("Código", 1.5), ("Artigo", 4.6), ("Família", 2.2), ("Qtd.", 1.3), ("PVP", 1.6),
                        ("Preço", 1.6), ("Custo", 1.6), ("Markup", 1.4), ("Semáforo", 1.4), ("Total", 1.9)],
                  ["{{#Linha}}{{Codigo}}", "{{Artigo}}", "{{Familia}}", "{{Quantidade}}", "{{PVP}}", "{{Preco}}",
                   "{{Custo}}", "{{Markup}} %", "{{Semaforo}}", "{{Total}}{{/Linha}}"], cor=VERDE_ESCURO)
    paragrafo(doc, depois=4)
    totais(doc, [("Custo Recheio", "{{CustoTotal}}", False), ("Margem anual", "{{MargemValor}}", False),
                 ("Valor anual do Cardex", "{{ValorAnual}}", True)])
    doc.save(os.path.join(DOC_DIR, "Contrato_Cardex_Interno.docx"))


# ---------------------------------------------------------------- DocumentTemplate (metadata)
MODELOS = [
    ("Contrato_Cardex_Recheio", "Contract_Lifecycle_Management"),
    ("Contrato_Cardex_Interno", "Revenue_Lifecycle_Management"),
]


def gerar_document_templates():
    os.makedirs(DT_DIR, exist_ok=True)
    lista = ",".join(token for _, token, _ in CAMPOS)
    for nome, uso in MODELOS:
        shutil.copyfile(os.path.join(DOC_DIR, f"{nome}.docx"), os.path.join(DT_DIR, f"{nome}_1.dt"))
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
    <tokenList>{lista}</tokenList>
    <tokenMappingMethodType>OmniDataTransform</tokenMappingMethodType>
    <tokenMappingType>JSON</tokenMappingType>
    <type>MicrosoftWord</type>
    <uniqueName>{nome}_1</uniqueName>
    <usageType>{uso}</usageType>
    <versionNumber>1</versionNumber>
</DocumentTemplate>
""")


def main():
    gerar_categorias()
    gerar_odts()
    gerar_faixa()
    gerar_docx_cliente()
    gerar_docx_interno()
    gerar_document_templates()
    print(f"{len(CATEGORIAS)} categorias · {len(CLAUSULAS)} cláusulas · ODT {EXTRACT}/{TRANSFORM} ({len(CAMPOS)} campos) · "
          f"{len(MODELOS)} modelos em {DT_DIR}")


if __name__ == "__main__":
    main()
