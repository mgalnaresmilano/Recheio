"""Gera as Lightning pages da demo e a app Recheio Comercial com as atribuições de página.

Uso: python3 scripts/gerar_paginas.py
"""
from pathlib import Path
from xml.sax.saxutils import escape

RAIZ = Path(__file__).resolve().parent.parent / "force-app" / "main" / "default"


# --- Blocos XML -----------------------------------------------------------------------------

def regra(criterios, filtro=None):
    """Regra de visibilidade: criterios = [(campo, operador, valor)], filtro = '1 OR 2'."""
    corpo = "".join(
        f"<criteria><leftValue>{{!Record.{campo}}}</leftValue><operator>{op}</operator>"
        f"<rightValue>{escape(valor)}</rightValue></criteria>"
        for campo, op, valor in criterios
    )
    filtro_xml = f"<booleanFilter>{filtro}</booleanFilter>" if filtro else ""
    return f"<visibilityRule>{filtro_xml}{corpo}</visibilityRule>"


def item_lista(v):
    """Item de uma lista: texto, ou (texto, regra) para mostrar só quando a regra se cumpre."""
    if isinstance(v, tuple):
        valor, regra_xml = v
        return f"<valueListItems><value>{escape(valor)}</value>{regra_xml}</valueListItems>"
    return f"<valueListItems><value>{escape(v)}</value></valueListItems>"


def prop(nome, valor=None, lista=None):
    if lista is not None:
        itens = "".join(item_lista(v) for v in lista)
        return f"<componentInstanceProperties><name>{nome}</name><valueList>{itens}</valueList></componentInstanceProperties>"
    return f"<componentInstanceProperties><name>{nome}</name><value>{escape(str(valor))}</value></componentInstanceProperties>"


def comp(nome, identificador, propriedades=()):
    return (
        "<itemInstances><componentInstance>"
        + "".join(propriedades)
        + f"<componentName>{nome}</componentName><identifier>{identificador}</identifier>"
        + "</componentInstance></itemInstances>"
    )


def regiao(nome, itens, tipo="Region"):
    return f"<flexiPageRegions>{''.join(itens)}<name>{nome}</name><type>{tipo}</type></flexiPageRegions>"


def pagina(rotulo, tipo, template, regioes, objeto=None, descricao=None):
    corpo = "".join(regioes)
    extra = f"<sobjectType>{objeto}</sobjectType>" if objeto else ""
    desc = f"<description>{escape(descricao)}</description>" if descricao else ""
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<FlexiPage xmlns="http://soap.sforce.com/2006/04/metadata">'
        f"{corpo}{desc}<masterLabel>{escape(rotulo)}</masterLabel>{extra}"
        f"<template><name>{template}</name></template><type>{tipo}</type></FlexiPage>\n"
    )


def destaques(acoes=None, visiveis=4):
    props = [
        prop("collapsed", "false"),
        prop("enableActionsConfiguration", "true" if acoes else "false"),
        prop("enableActionsInNative", "false"),
        prop("hideChatterActions", "false"),
        prop("numVisibleActions", visiveis),
    ]
    if acoes:
        props.insert(0, prop("actionNames", lista=acoes))
    return comp("force:highlightsPanel", "force_highlightsPanel", props)


def caminho():
    return comp(
        "runtime_sales_pathassistant:pathAssistant",
        "runtime_sales_pathassistant_pathAssistant",
        [prop("hideUpdateButton", "false"), prop("variant", "linear")],
    )


def agente(modo, disposicao="lateral", nome=None):
    props = [prop("disposicao", disposicao)]
    if nome:
        props.append(prop("nomeComercial", nome))
    componente = f"recheioAgente{modo.capitalize()}"
    return comp(componente, f"c_{componente}", props)


def separadores(prefixo, abas):
    """abas: lista de (titulo, [itens]); devolve (componente tabset, regiões facet)."""
    facets = []
    tabs = []
    for i, (titulo, itens) in enumerate(abas):
        corpo = f"{prefixo}_conteudo_{i}"
        facets.append(regiao(corpo, itens, "Facet"))
        props = [prop("body", corpo), prop("title", titulo)]
        if i == 0:
            props.insert(0, prop("active", "true"))
        tabs.append(comp("flexipage:tab", f"{prefixo}_tab_{i}", props))
    facets.append(regiao(f"{prefixo}_abas", tabs, "Facet"))
    return comp("flexipage:tabset", f"{prefixo}_tabset", [prop("tabs", f"{prefixo}_abas")]), facets


def relacionados(identificador):
    return comp(
        "force:relatedListContainer",
        identificador,
        [prop("relatedListComponentOverride", "ADVGRID"), prop("rowsToDisplay", 10), prop("showActionBar", "true")],
    )


def detalhe(identificador):
    return comp("force:detailPanel", identificador)


def atividade(identificador):
    return comp(
        "runtime_sales_activities:activityPanel", identificador, [prop("showLegacyActivityComposer", "false")]
    )


# --- Páginas --------------------------------------------------------------------------------

def home():
    painel = comp(
        "recheioPainelComercial",
        "c_recheioPainelComercial",
        [
            prop("canalInicial", "Todos"),
            prop("limiarVerde", 17),
            prop("limiarVermelho", 14),
            prop("loja", "Alfragide"),
            prop("nomeComercial", "Rui"),
            prop("territorio", "Lisboa Oeste"),
        ],
    )
    return pagina(
        "Recheio · Home",
        "HomePage",
        "industries_common:homeTemplateOneRegion",
        [regiao("main", [painel])],
        descricao="Home do comercial: painel do território com o agente do território embebido",
    )


def registo(rotulo, objeto, principal, agente_modo, abas_extra=(), acoes=None, com_caminho=False, caminho_proprio=None):
    tabset, facets = separadores(
        objeto.lower(),
        [("Standard.Tab.relatedLists", [relacionados("force_relatedListContainer")]), ("Standard.Tab.detail", [detalhe("force_detailPanel")])]
        + list(abas_extra),
    )
    cabecalho = [destaques(acoes)]
    if caminho_proprio:
        cabecalho.append(comp(caminho_proprio, f"c_{caminho_proprio}"))
    elif com_caminho:
        cabecalho.append(caminho())
    lateral = []
    if agente_modo:
        lateral.append(agente(agente_modo))
    lateral.append(atividade("runtime_sales_activities_activityPanel"))
    return pagina(
        rotulo,
        "RecordPage",
        "flexipage:recordHomeTemplateDesktop",
        [regiao("header", cabecalho), regiao("main", principal + [tabset]), regiao("sidebar", lateral)] + facets,
        objeto=objeto,
    )


COLUNAS_LINHA = [
    "QuoteLineItem.Product2.Name[Product2]",
    "QuoteLineItem.Recheio_Codigo_SAP__c",
    "QuoteLineItem.Quantity",
    "QuoteLineItem.Recheio_PVP__c",
    "QuoteLineItem.Recheio_Preco_Cardex__c",
    "QuoteLineItem.Recheio_Custo__c",
    "QuoteLineItem.Recheio_Desconto_PVP__c",
    "QuoteLineItem.DiscountAmount",
    "QuoteLineItem.Recheio_Preco_Liquido__c",
    "QuoteLineItem.Recheio_Markup__c",
    "QuoteLineItem.Recheio_Semaforo__c",
    "QuoteLineItem.Recheio_Total_Liquido__c",
]

DETALHE_LINHA = [
    "QuoteLineItem.Description",
    "QuoteLineItem.Quantity",
    "QuoteLineItem.Recheio_Familia__c",
    "QuoteLineItem.Recheio_PVP__c",
    "QuoteLineItem.Recheio_Preco_Cardex__c",
    "QuoteLineItem.UnitCost",
    "QuoteLineItem.Recheio_Limiar_Verde__c",
    "QuoteLineItem.Recheio_Limiar_Vermelho__c",
    "QuoteLineItem.Recheio_Desconto_Maximo__c",
    "QuoteLineItem.Recheio_Motivo_Alerta__c",
    "QuoteLineItem.Recheio_Promocao__c",
    "QuoteLineItem.DiscountAmount",
    "QuoteLineItem.NetUnitPrice",
    "QuoteLineItem.NetTotalPrice",
]

# Rodapé do Quote Summary: os totais standard e a margem, que acompanha as linhas.
RODAPE_RESUMO = [
    "Quote.Subtotal",
    "Quote.Discount",
    "Quote.GrandTotal",
    "Quote.Recheio_Margem__c",
]


def proposta():
    linhas = comp(
        "runtime_rca:salesTxnLineTable",
        "runtime_rca_salesTxnLineTable",
        [
            prop("adjustmentTypeFields", lista=["QuoteLineItem.DiscountAmount", "QuoteLineItem.Discount"]),
            prop("displayFields", lista=COLUNAS_LINHA),
            prop("enableQuickAdd", "true"),
            prop("enableSidepanel", "true"),
            prop("sidepanelDetailFields", lista=DETALHE_LINHA),
        ],
    )
    resumo = comp(
        "runtime_revenue_foundation:transactionSummary",
        "runtime_revenue_foundation_transactionSummary",
        [
            prop("defaultState", "false"),
            prop("displayTotalPriceBreakdown", "true"),
            prop("footerFields", lista=RODAPE_RESUMO),
        ],
    )
    margem = comp("recheioPropostaMargem", "c_recheioPropostaMargem")
    tabset, facets = separadores(
        "quote",
        [
            ("Linhas", [linhas, resumo]),
            ("Margem e versões", [margem]),
            ("Standard.Tab.detail", [detalhe("force_detailPanel")]),
            ("Standard.Tab.relatedLists", [relacionados("force_relatedListContainer")]),
        ],
    )
    # Criar contrato só aparece com a proposta aprovada ou dentro da política de margens.
    criar_contrato = regra(
        [("RLM_Approval_Status__c", "EQUAL", "Approved"), ("Recheio_Requer_Aprovacao__c", "EQUAL", "false")],
        "1 OR 2",
    )
    acoes = [
        ("Quote.Recheio_Criar_Contrato", criar_contrato),
        "BrowseCatalog",
        "Quote.Recheio_Submeter_Comercial",
        "Quote.RLM_Create_Proposal",
        "DeepCloneAction",
        "Edit",
        "Delete",
    ]
    return pagina(
        "Recheio · Proposta",
        "RecordPage",
        "flexipage:recordHomeTemplateDesktop",
        [
            regiao("header", [destaques(acoes), caminho()]),
            regiao("main", [comp("runtime_revenue_foundation:progressIndicator", "runtime_revenue_foundation_progressIndicator"), tabset]),
            regiao("sidebar", [agente("proposta")]),
        ]
        + facets,
        objeto="Quote",
    )


def politica():
    return pagina(
        "Política de margem",
        "AppPage",
        "flexipage:defaultAppHomeTemplate",
        [regiao("main", [comp("recheioPoliticaMargem", "c_recheioPoliticaMargem", [prop("titulo", "Política de margem")])])],
        descricao="Limiares de markup por canal e família, mantidos pela Comercial",
    )


def preparar():
    return pagina(
        "Preparar demo",
        "AppPage",
        "flexipage:defaultAppHomeTemplate",
        [regiao("main", [comp("recheioReiniciarDemo", "c_recheioReiniciarDemo")])],
        descricao="Verifica e repõe o ponto de partida da demo",
    )


PAGINAS = {
    "Recheio_Home": home,
    "Recheio_Conta": lambda: registo(
        "Recheio · Conta", "Account", [comp("recheioConta360", "c_recheioConta360")], "cliente"
    ),
    "Recheio_Oportunidade": lambda: registo(
        "Recheio · Oportunidade",
        "Opportunity",
        [comp("recheioOportunidadeInsight", "c_recheioOportunidadeInsight")],
        "oportunidade",
        caminho_proprio="recheioCaminhoVenda",
    ),
    "Recheio_Proposta": proposta,
    "Recheio_Contrato": lambda: registo(
        "Recheio · Cardex", "Contract", [comp("recheioContrato360", "c_recheioContrato360")], None, com_caminho=True
    ),
    "Recheio_Politica_Margem": politica,
    "Recheio_Preparar_Demo": preparar,
}


# --- Separador e app ------------------------------------------------------------------------

TAB_POLITICA = """<?xml version="1.0" encoding="UTF-8"?>
<CustomTab xmlns="http://soap.sforce.com/2006/04/metadata">
    <description>Limiares de markup da Comercial</description>
    <flexiPage>Recheio_Politica_Margem</flexiPage>
    <label>Política de margem</label>
    <motif>Custom90: Radar</motif>
</CustomTab>
"""

TAB_PREPARAR = """<?xml version="1.0" encoding="UTF-8"?>
<CustomTab xmlns="http://soap.sforce.com/2006/04/metadata">
    <description>Verifica e repõe o ponto de partida da demo</description>
    <flexiPage>Recheio_Preparar_Demo</flexiPage>
    <label>Preparar demo</label>
    <motif>Custom67: Gears</motif>
</CustomTab>
"""

SEPARADORES_APP = [
    "standard-home",
    "standard-Account",
    "standard-Opportunity",
    "standard-Quote",
    "standard-Contract",
    "standard-Product2",
    "Recheio_Politica_Margem",
    "Recheio_Limiar_Margem__c",
    "standard-report",
    "standard-Dashboard",
    "Recheio_Preparar_Demo",
]

ATRIBUICOES = [
    ("Tab", "standard-home", "Recheio_Home"),
    ("View", "Account", "Recheio_Conta"),
    ("View", "Opportunity", "Recheio_Oportunidade"),
    ("View", "Quote", "Recheio_Proposta"),
    ("View", "Contract", "Recheio_Contrato"),
]


def app():
    atribuicoes = "".join(
        "<actionOverrides>"
        f"<actionName>{acao}</actionName><comment>Demo Recheio</comment><content>{pagina_}</content>"
        "<formFactor>Large</formFactor><skipRecordTypeSelect>false</skipRecordTypeSelect>"
        f"<type>Flexipage</type><pageOrSobjectType>{alvo}</pageOrSobjectType>"
        "</actionOverrides>"
        for acao, alvo, pagina_ in ATRIBUICOES
    )
    tabs = "".join(f"<tabs>{t}</tabs>" for t in SEPARADORES_APP)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<CustomApplication xmlns="http://soap.sforce.com/2006/04/metadata">'
        f"{atribuicoes}"
        "<brand><headerColor>#00773D</headerColor><shouldOverrideOrgTheme>true</shouldOverrideOrgTheme></brand>"
        "<description>Demo Recheio: território, clientes, Cardex, propostas e aprovação da Comercial</description>"
        "<formFactors>Large</formFactors><isNavAutoTempTabsDisabled>false</isNavAutoTempTabsDisabled>"
        "<isNavPersonalizationDisabled>false</isNavPersonalizationDisabled>"
        "<isNavTabPersistenceDisabled>false</isNavTabPersistenceDisabled>"
        "<isOmniPinnedViewEnabled>false</isOmniPinnedViewEnabled>"
        "<label>Recheio Comercial</label><navType>Standard</navType>"
        f"{tabs}<uiType>Lightning</uiType>"
        "</CustomApplication>\n"
    )


def gerar():
    (RAIZ / "flexipages").mkdir(exist_ok=True)
    (RAIZ / "applications").mkdir(exist_ok=True)
    for nome, fabrica in PAGINAS.items():
        (RAIZ / "flexipages" / f"{nome}.flexipage-meta.xml").write_text(fabrica(), encoding="utf-8")
    (RAIZ / "tabs" / "Recheio_Politica_Margem.tab-meta.xml").write_text(TAB_POLITICA, encoding="utf-8")
    (RAIZ / "tabs" / "Recheio_Preparar_Demo.tab-meta.xml").write_text(TAB_PREPARAR, encoding="utf-8")
    (RAIZ / "applications" / "Recheio_Comercial.app-meta.xml").write_text(app(), encoding="utf-8")
    print(f"{len(PAGINAS)} páginas, 2 separadores e a app Recheio_Comercial em {RAIZ}")


if __name__ == "__main__":
    gerar()
