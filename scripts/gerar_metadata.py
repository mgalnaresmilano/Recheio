#!/usr/bin/env python3
"""Gera a metadata do modelo de dados Recheio (campos, objetos, record types,
processo de vendas, layouts, compact layouts, list views, path e permission set).

Uso: python scripts/gerar_metadata.py
Os layouts partem dos layouts standard recuperados em /tmp/rch_retr (ver docs).
"""
from pathlib import Path
from xml.sax.saxutils import escape
import re
import sys

RAIZ = Path(__file__).resolve().parent.parent / "force-app" / "main" / "default"
LAYOUTS_STD = Path("/tmp/rch_retr/r/force-app/main/default/layouts")
P = "Recheio_"

CANAIS = ["Cash & Carry", "Masterchef (entrega)"]
LOJAS = ["Alfragide", "Amadora", "Sintra", "Cascais", "Loures", "Setúbal", "Albufeira", "Porto"]
TERRITORIOS = ["Lisboa", "Oeiras", "Cascais", "Sintra", "Amadora", "Algarve"]
SEGMENTOS = ["Restaurante", "Hotelaria", "Café", "Pastelaria", "Padaria", "Bar", "Snack-bar",
             "Catering", "Instituição", "Retalho", "Gelataria"]
PLATAFORMAS = ["Lisboa", "Porto", "Tavira"]
CONCORRENTES = ["Makro", "Aviludo", "Sogenave", "Garcias", "Outro"]
FAMILIAS = ["Mercearia", "Congelados", "Frutas e legumes", "Laticínios e ovos", "Talho e charcutaria",
            "Peixaria", "Bebidas", "Garrafeira", "Detergentes e higiene", "Descartáveis"]


# ---------------------------------------------------------------- campos
def F(api, label, tipo, **kw):
    d = dict(api=api, label=label, tipo=tipo)
    d.update(kw)
    return d


def pick(api, label, valores, **kw):
    return F(api, label, "Picklist", valores=valores, **kw)


def a(*nomes):
    return [f"{P}{n}__c" for n in nomes]


CAMPOS = {
    "Account": [
        F("NIF", "NIF", "Text", length=9, help="Número de identificação fiscal do cliente."),
        F("Cartao", "N.º cartão Recheio", "Text", length=13),
        pick("Canal", "Canal", CANAIS),
        pick("Segmento", "Segmento", SEGMENTOS),
        pick("Loja", "Loja de referência", LOJAS),
        pick("Plataforma", "Plataforma", PLATAFORMAS),
        pick("Territorio", "Território", TERRITORIOS),
        pick("Classificacao_ABC", "Classificação ABC", ["A", "B", "C"]),
        pick("Estado_Cliente", "Estado do cliente", ["Ativo", "Em risco", "Prospecto"]),
        pick("Modo_Abastecimento", "Modo de abastecimento", ["Cash & Carry", "Entrega Masterchef", "Misto"]),
        F("Faturacao_12M", "Faturação 12 meses", "Currency"),
        F("Objetivo_Anual", "Objetivo anual", "Currency"),
        F("Cumprimento_Objetivo", "Cumprimento do objetivo", "Formula", ret="Percent",
          formula=f"IF(OR(ISBLANK({P}Objetivo_Anual__c), {P}Objetivo_Anual__c = 0), NULL, {P}Faturacao_12M__c / {P}Objetivo_Anual__c)"),
        F("Variacao_YoY", "Variação vs ano anterior", "Percent"),
        F("Markup_Medio", "Markup médio", "Percent"),
        F("Ultima_Compra", "Última compra", "Date"),
        F("Cardex_Vigente", "Cardex vigente", "Lookup", ref="Contract", rel="Recheio_Contas_Cardex"),
        F("Fim_Cardex", "Fim do Cardex", "Date"),
        F("Dias_Fim_Cardex", "Dias para o fim do Cardex", "Formula", ret="Number",
          formula=f"IF(ISBLANK({P}Fim_Cardex__c), NULL, {P}Fim_Cardex__c - TODAY())"),
        F("Limite_Credito", "Limite de crédito", "Currency"),
        F("Credito_Utilizado", "Crédito utilizado", "Currency"),
        F("Credito_Disponivel", "Crédito disponível", "Formula", ret="Currency",
          formula=f"BLANKVALUE({P}Limite_Credito__c, 0) - BLANKVALUE({P}Credito_Utilizado__c, 0)"),
        pick("Condicao_Pagamento", "Condição de pagamento", ["Pronto pagamento", "30 dias", "60 dias", "90 dias"]),
        pick("Risco_Perda", "Risco de perda", ["Baixo", "Médio", "Alto"]),
        pick("Concorrente_Principal", "Concorrente principal", CONCORRENTES),
        F("Ultima_Visita", "Última visita", "Date"),
        F("Proxima_Visita", "Próxima visita", "Date"),
        F("Cliente_Desde", "Cliente desde", "Date"),
        F("Preferencias", "Preferências e notas comerciais", "LongTextArea", length=4000),
    ],
    "Opportunity": [
        pick("Tipo", "Tipo de proposta", ["Renovação de Cardex", "Novo cliente", "Concurso", "Pedido pontual", "Venda cruzada"]),
        pick("Origem", "Origem", ["Alerta de renovação", "Visita", "Pedido do cliente", "Concurso", "Campanha", "Portal B2B"]),
        pick("Canal", "Canal", CANAIS),
        pick("Loja", "Loja", LOJAS),
        F("Vigencia_Inicio", "Vigência início", "Date"),
        F("Vigencia_Fim", "Vigência fim", "Date"),
        F("N_Artigos", "N.º de artigos", "Number", precision=6, scale=0),
        F("Markup_Previsto", "Markup previsto", "Percent"),
        F("Desconto_Medio", "Desconto médio s/ PVP", "Percent"),
        F("Linhas_Abaixo_Limiar", "Linhas abaixo do limiar", "Number", precision=6, scale=0),
        pick("Estado_Aprovacao", "Estado de aprovação", ["Não requerida", "Pendente", "Em aprovação", "Aprovada", "Rejeitada"]),
        pick("Motivo_Perda", "Motivo de perda", ["Preço", "Sortido", "Serviço e entrega", "Concorrente", "Sem decisão"]),
        pick("Concorrente", "Concorrente", CONCORRENTES),
        F("Cardex_Anterior", "Cardex anterior", "Lookup", ref="Contract", rel="Recheio_Renovacoes"),
        F("Resumo_Agente", "Resumo do agente", "LongTextArea", length=8000),
        F("Decisor", "Decisor do cliente", "Lookup", ref="Contact", rel="Recheio_Oportunidades_Decisor",
          help="Quem aprova o Cardex do lado do cliente e recebe a proposta."),
        F("Justificacao_Margem", "Justificação da margem", "LongTextArea", length=4000,
          help="Porque é que os preços abaixo do limiar se justificam (volume, cliente estratégico, concorrência). A Comercial lê-a na aprovação."),
        F("Resposta_Ate", "Resposta do cliente até", "Date",
          help="Data combinada com o cliente para responder à proposta."),
        F("Pedidos_Cliente", "Pedidos do cliente", "LongTextArea", length=4000,
          help="O que o cliente pediu na contraproposta: artigos, preços ou prazos. É a base da nova versão."),
    ],
    "Quote": [
        pick("Canal", "Canal", CANAIS),
        pick("Loja", "Loja", LOJAS),
        F("Versao", "Versão", "Number", precision=3, scale=0, default="1"),
        F("Vigencia_Inicio", "Vigência início", "Date"),
        F("Vigencia_Fim", "Vigência fim", "Date"),
        pick("Modelo_Documento", "Modelo de documento", ["Proposta Recheio", "Proposta Masterchef"]),
        F("Linhas_Vermelho", "Linhas em vermelho", "Summary", op="count", child="QuoteLineItem.QuoteId",
          filtro=[("QuoteLineItem.Recheio_Semaforo__c", "equals", "Vermelho")]),
        F("Linhas_Desconto", "Linhas com desconto acima do limite", "Summary", op="count", child="QuoteLineItem.QuoteId",
          filtro=[("QuoteLineItem.Recheio_Desconto_Acima__c", "equals", "True")]),
        F("Custo_Total", "Custo total", "Summary", op="sum", child="QuoteLineItem.QuoteId", campo="QuoteLineItem.TotalCost"),
        F("Markup_Total", "Markup da proposta", "Formula", ret="Percent",
          formula=f"IF(OR(ISBLANK({P}Custo_Total__c), {P}Custo_Total__c = 0), NULL, (TotalPrice - {P}Custo_Total__c) / {P}Custo_Total__c)"),
        F("Margem", "Margem", "Formula", ret="Percent",
          formula=f"IF(OR(ISBLANK({P}Custo_Total__c), {P}Custo_Total__c = 0, ISBLANK(TotalPrice), TotalPrice = 0), NULL, (TotalPrice - {P}Custo_Total__c) / TotalPrice)",
          help="Ganho sobre o preço de venda: (total − custo) ÷ total. O markup mede o mesmo ganho, mas sobre o custo."),
        F("Requer_Aprovacao", "Requer aprovação", "Formula", ret="Checkbox",
          formula=f"OR({P}Linhas_Vermelho__c > 0, {P}Linhas_Desconto__c > 0)"),
        pick("Estado_SAP", "Estado SAP/POS", ["Não aplicável", "Pendente", "Enviado", "Confirmado"]),
        F("Motivo_Versao", "Motivo da nova versão", "TextArea"),
    ],
    "QuoteLineItem": [
        F("Markup", "Markup", "Percent", precision=6, scale=1),
        pick("Semaforo", "Semáforo", ["Verde", "Amarelo", "Vermelho"]),
        F("Desconto_PVP", "Desconto s/ PVP", "Percent", precision=6, scale=1),
        F("Desconto_Acima", "Desconto acima do limite", "Checkbox"),
        F("PVP", "PVP loja", "Currency"),
        F("Preco_Cardex", "Preço Cardex", "Currency"),
        F("Limiar_Verde", "Limiar verde", "Percent", precision=5, scale=1),
        F("Limiar_Vermelho", "Limiar vermelho", "Percent", precision=5, scale=1),
        F("Desconto_Maximo", "Desconto máximo", "Percent", precision=5, scale=1),
        F("Promocao", "Promoção vigente", "Text", length=120),
        F("Motivo_Alerta", "Motivo do alerta", "Text", length=255),
        F("Familia", "Família", "Text", length=60),
        F("Codigo_SAP", "Código SAP", "Formula", ret="Text", formula="Product2.ProductCode"),
        F("Unidade", "Unidade", "Formula", ret="Text", formula="Product2.Recheio_Formato__c"),
        # Colunas do line editor em português: a org fica em inglês e os campos standard não se podem rotular por coluna.
        F("Custo", "Custo", "Formula", ret="Currency", formula="UnitCost"),
        F("Preco_Liquido", "Preço líquido", "Formula", ret="Currency", formula="NetUnitPrice"),
        F("Total_Liquido", "Total líquido", "Formula", ret="Currency", formula="NetTotalPrice"),
    ],
    "Product2": [
        F("Marca", "Marca", "Text", length=60),
        F("Marca_Propria", "Marca própria", "Checkbox"),
        pick("Familia", "Família", FAMILIAS),
        F("Subfamilia", "Subfamília", "Text", length=60),
        pick("Estado_Artigo", "Estado do artigo", ["Ativo", "Descontinuado", "Novidade"]),
        F("Substituto", "Artigo substituto", "Lookup", ref="Product2", rel="Recheio_Substituidos"),
        F("Disponivel_Lisboa", "Disponível Lisboa", "Checkbox", default="true"),
        F("Disponivel_Porto", "Disponível Porto", "Checkbox", default="true"),
        F("Disponivel_Tavira", "Disponível Tavira", "Checkbox", default="true"),
        F("Bloqueio_Negocial", "Bloqueio negocial", "Checkbox"),
        F("Promocao", "Promoção vigente", "Text", length=120),
        F("Unidade_Venda", "Unidade de venda", "Text", length=40),
        F("Formato", "Formato", "Text", length=60),
        F("Chave", "Chave Recheio", "Text", length=40, extid=True),
    ],
    "Contract": [
        pick("Insignia", "Insígnia", ["Recheio Cash & Carry", "Masterchef"]),
        F("N_Artigos", "N.º de artigos", "Number", precision=6, scale=0),
        F("Valor_Anual", "Valor anual previsto", "Currency"),
        pick("Estado_SAP", "Estado SAP/POS", ["Pendente", "Enviado", "Confirmado"]),
        F("Referencia_SAP", "Referência SAP", "Text", length=20,
          help="Número do acordo de condições no SAP (simulado), atribuído quando o envio é confirmado."),
        F("Envio_SAP", "Enviado para SAP/POS em", "DateTime"),
        F("Dias_Fim", "Dias para o fim", "Formula", ret="Number",
          formula="IF(ISBLANK(EndDate), NULL, EndDate - TODAY())"),
        F("Renovacao", "Oportunidade de renovação", "Lookup", ref="Opportunity", rel="Recheio_Cardex_Renovados",
          help="Criada pela alerta de renovação 30 dias antes do fim do contrato."),
        # Preenchidos por RecheioContratoService a partir da proposta aprovada e da oportunidade.
        pick("Canal", "Canal", CANAIS),
        F("Loja", "Loja", "Text", length=40),
        F("Restaurantes", "Restaurantes abrangidos", "Number", precision=4, scale=0),
        F("Proposta_Versao", "Versão da proposta", "Number", precision=3, scale=0),
        F("Valor_PVP", "Valor anual a PVP", "Currency", help="Quantidades de referência ao PVP da loja."),
        F("Poupanca_Cliente", "Poupança do cliente", "Formula", ret="Currency",
          formula=f"{P}Valor_PVP__c - {P}Valor_Anual__c"),
        F("Desconto_Medio", "Desconto médio s/ PVP", "Percent", precision=5, scale=1),
        F("Custo_Total", "Custo total Recheio", "Currency",
          help="Custo de hoje das quantidades de referência. Não aparece no documento do cliente."),
        F("Margem_Valor", "Margem anual", "Formula", ret="Currency", formula=f"{P}Valor_Anual__c - {P}Custo_Total__c"),
        F("Margem", "Margem", "Percent", precision=5, scale=1),
        F("Markup", "Markup", "Percent", precision=5, scale=1),
        F("Linhas_Vermelho", "Linhas em vermelho", "Number", precision=4, scale=0),
        F("Linhas_Desconto", "Linhas com desconto acima do limite", "Number", precision=4, scale=0),
        F("Aprovado_Por", "Aprovado por", "Text", length=80),
        F("Data_Aprovacao", "Aprovado em", "DateTime"),
        F("Justificacao_Margem", "Justificação da margem", "LongTextArea", length=4000),
        F("Concorrente", "Concorrente de referência", "Text", length=80),
        F("Decisor", "Decisor do cliente", "Lookup", ref="Contact", rel="Recheio_Contratos_Decisor",
          help="Quem assina pelo cliente (DocuSign)."),
        F("Signatario", "Signatário Recheio", "Lookup", ref="User", rel="Recheio_Contratos_Signatario",
          help="Quem assina pela Recheio (DocuSign)."),
        F("Condicao_Pagamento", "Condição de pagamento", "Text", length=80,
          help="Texto que entra na cláusula de pagamento, a partir da condição do cliente."),
        F("Prazo_Pagamento", "Prazo de pagamento (dias)", "Number", precision=3, scale=0),
        F("Teto_Revisao", "Teto de revisão de preços", "Percent", precision=4, scale=1),
        F("Pre_Aviso_Revisao", "Pré-aviso de revisão (dias)", "Number", precision=3, scale=0),
        F("Pre_Aviso_Renovacao", "Pré-aviso de renovação (dias)", "Number", precision=3, scale=0),
        F("Rappel", "Rappel anual", "Percent", precision=4, scale=1),
        F("Volume_Rappel", "Volume para rappel", "Currency"),
        F("Modelo_Documento", "Modelo do documento", "Text", length=80),
        pick("Estado_Assinatura", "Assinatura DocuSign", ["Por enviar", "Enviado", "Aberto pelo cliente", "Assinado", "Recusado"]),
        F("Envio_Assinatura", "Enviado para assinatura em", "DateTime"),
        F("Data_Assinatura", "Assinado em", "DateTime"),
        F("Envelope_DocuSign", "Envelope DocuSign", "Text", length=40),
        F("Clausulas", "Cláusulas do contrato", "Html",
          help="Texto das cláusulas ativas da biblioteca CLM, com os valores deste contrato. Atualiza-se ao gerar o documento."),
    ],
}

OBJETOS = {
    "Recheio_Venda_Mensal__c": dict(
        label="Venda mensal", plural="Vendas mensais", nome="Referência", autonum="VM-{000000}",
        descricao="Faturação mensal por cliente e família (12 meses), para KPIs e o raciocínio do agente.",
        campos=[
            F("Conta", "Cliente", "MasterDetail", ref="Account", rel="Recheio_Vendas_Mensais", nofix=True),
            F("Mes", "Mês", "Date", nofix=True, required=True),
            pick("Familia", "Família", FAMILIAS, nofix=True),
            F("Faturacao", "Faturação", "Currency", nofix=True),
            F("Custo", "Custo", "Currency", nofix=True),
            F("Markup", "Markup", "Formula", ret="Percent", nofix=True,
              formula="IF(OR(ISBLANK(Custo__c), Custo__c = 0), NULL, (Faturacao__c - Custo__c) / Custo__c)"),
            F("Chave", "Chave", "Text", length=80, extid=True, nofix=True),
        ]),
    "Recheio_Limiar_Margem__c": dict(
        label="Limiar de margem", plural="Limiares de margem", nome="Nome", autonum=None,
        descricao="Política comercial: markup mínimo (verde/vermelho) e desconto máximo por canal e família. Editada pela Direção Comercial.",
        campos=[
            pick("Canal", "Canal", CANAIS, nofix=True),
            pick("Familia", "Família", FAMILIAS, nofix=True),
            F("Subfamilia", "Subfamília", "Text", length=60, nofix=True,
              help="Opcional. Se preenchida, o limiar aplica-se só a essa subfamília (p. ex. Azeite)."),
            F("Verde", "Markup verde a partir de", "Percent", precision=5, scale=1, nofix=True),
            F("Vermelho", "Markup vermelho abaixo de", "Percent", precision=5, scale=1, nofix=True),
            F("Desconto_Maximo", "Desconto máximo s/ PVP", "Percent", precision=5, scale=1, nofix=True),
            F("Ativo", "Ativo", "Checkbox", default="true", nofix=True),
            F("Chave", "Chave", "Text", length=80, extid=True, nofix=True),
        ]),
}


def nome_api(c):
    return (c["api"] if c.get("nofix") else P + c["api"]) + "__c"


def xml_valores(valores):
    out = []
    for v in valores:
        out.append(f"""            <value>
                <fullName>{escape(v)}</fullName>
                <default>false</default>
                <label>{escape(v)}</label>
            </value>""")
    return "\n".join(out)


def campo_xml(c):
    t = c["tipo"]
    linhas = [f"    <fullName>{nome_api(c)}</fullName>"]
    if c.get("help"):
        linhas.append(f"    <inlineHelpText>{escape(c['help'])}</inlineHelpText>")
    linhas.append(f"    <label>{escape(c['label'])}</label>")
    if t == "Text":
        linhas += [f"    <length>{c.get('length', 80)}</length>", "    <required>false</required>"]
        if c.get("extid"):
            linhas += ["    <externalId>true</externalId>", "    <unique>true</unique>", "    <caseSensitive>false</caseSensitive>"]
        linhas.append("    <type>Text</type>")
    elif t == "TextArea":
        linhas += ["    <required>false</required>", "    <type>TextArea</type>"]
    elif t == "LongTextArea":
        linhas += [f"    <length>{c.get('length', 32000)}</length>", "    <type>LongTextArea</type>", "    <visibleLines>6</visibleLines>"]
    elif t == "Html":
        linhas += [f"    <length>{c.get('length', 131072)}</length>", "    <type>Html</type>", "    <visibleLines>25</visibleLines>"]
    elif t in ("Currency", "Number", "Percent"):
        prec = c.get("precision", 16 if t == "Currency" else 18)
        scale = c.get("scale", 2 if t != "Percent" else 1)
        if t == "Percent":
            prec = c.get("precision", 6)
        if c.get("default") is not None:
            linhas.append(f"    <defaultValue>{c['default']}</defaultValue>")
        linhas += [f"    <precision>{prec}</precision>", "    <required>" + ("true" if c.get("required") else "false") + "</required>",
                   f"    <scale>{scale}</scale>", f"    <type>{t}</type>"]
    elif t in ("Date", "DateTime"):
        linhas += ["    <required>" + ("true" if c.get("required") else "false") + "</required>", f"    <type>{t}</type>"]
    elif t == "Checkbox":
        linhas += [f"    <defaultValue>{c.get('default', 'false')}</defaultValue>", "    <type>Checkbox</type>"]
    elif t == "Picklist":
        linhas += ["    <required>false</required>", "    <type>Picklist</type>", "    <valueSet>",
                   "        <restricted>true</restricted>", "        <valueSetDefinition>",
                   "            <sorted>false</sorted>", xml_valores(c["valores"]),
                   "        </valueSetDefinition>", "    </valueSet>"]
    elif t == "Lookup":
        linhas += ["    <deleteConstraint>SetNull</deleteConstraint>", f"    <referenceTo>{c['ref']}</referenceTo>",
                   f"    <relationshipLabel>{escape(c['label'])}</relationshipLabel>",
                   f"    <relationshipName>{c['rel']}</relationshipName>", "    <required>false</required>", "    <type>Lookup</type>"]
    elif t == "MasterDetail":
        linhas += [f"    <referenceTo>{c['ref']}</referenceTo>", f"    <relationshipLabel>{escape(c['label'])}</relationshipLabel>",
                   f"    <relationshipName>{c['rel']}</relationshipName>", "    <relationshipOrder>0</relationshipOrder>",
                   "    <reparentableMasterDetail>false</reparentableMasterDetail>", "    <type>MasterDetail</type>",
                   "    <writeRequiresMasterRead>false</writeRequiresMasterRead>"]
    elif t == "Formula":
        ret = c["ret"]
        linhas.append(f"    <formula>{escape(c['formula'])}</formula>")
        linhas.append("    <formulaTreatBlanksAs>BlankAsZero</formulaTreatBlanksAs>" if ret == "Checkbox" else "    <formulaTreatBlanksAs>BlankAsBlank</formulaTreatBlanksAs>")
        if ret in ("Percent", "Number", "Currency"):
            linhas += [f"    <precision>18</precision>", f"    <scale>{1 if ret == 'Percent' else (0 if ret == 'Number' else 2)}</scale>"]
        linhas.append(f"    <type>{ret}</type>")
    elif t == "Summary":
        if c["op"] == "sum":
            linhas.append(f"    <summarizedField>{c['campo']}</summarizedField>")
        for (campo, op, val) in c.get("filtro", []):
            linhas += ["    <summaryFilterItems>", f"        <field>{campo}</field>", f"        <operation>{op}</operation>",
                       f"        <value>{val}</value>", "    </summaryFilterItems>"]
        linhas += [f"    <summaryForeignKey>{c['child']}</summaryForeignKey>", f"    <summaryOperation>{c['op']}</summaryOperation>",
                   "    <type>Summary</type>"]
    else:
        raise ValueError(t)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">\n' + "\n".join(linhas) + "\n</CustomField>\n"


def escrever(rel, conteudo):
    caminho = RAIZ / rel
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(conteudo, encoding="utf-8")


def gerar_campos():
    for obj, campos in CAMPOS.items():
        for c in campos:
            escrever(f"objects/{obj}/fields/{nome_api(c)}.field-meta.xml", campo_xml(c))
    for obj, d in OBJETOS.items():
        nome = (f"""    <nameField>
        <displayFormat>{d['autonum']}</displayFormat>
        <label>{d['nome']}</label>
        <type>AutoNumber</type>
    </nameField>""" if d["autonum"] else f"""    <nameField>
        <label>{d['nome']}</label>
        <type>Text</type>
    </nameField>""")
        escrever(f"objects/{obj}/{obj}.object-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <allowInChatterGroups>false</allowInChatterGroups>
    <compactLayoutAssignment>SYSTEM</compactLayoutAssignment>
    <deploymentStatus>Deployed</deploymentStatus>
    <description>{escape(d['descricao'])}</description>
    <enableActivities>false</enableActivities>
    <enableBulkApi>true</enableBulkApi>
    <enableFeeds>false</enableFeeds>
    <enableHistory>true</enableHistory>
    <enableReports>true</enableReports>
    <enableSearch>true</enableSearch>
    <enableSharing>true</enableSharing>
    <enableStreamingApi>true</enableStreamingApi>
    <label>{escape(d['label'])}</label>
{nome}
    <pluralLabel>{escape(d['plural'])}</pluralLabel>
    <sharingModel>{'ControlledByParent' if any(c['tipo'] == 'MasterDetail' for c in d['campos']) else 'ReadWrite'}</sharingModel>
    <visibility>Public</visibility>
</CustomObject>
""")
        for c in d["campos"]:
            escrever(f"objects/{obj}/fields/{nome_api(c)}.field-meta.xml", campo_xml(c))
        escrever(f"tabs/{obj}.tab-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<CustomTab xmlns="http://soap.sforce.com/2006/04/metadata">
    <customObject>true</customObject>
    <motif>{'Custom13: Box' if 'Venda' in obj else 'Custom57: Building Block'}</motif>
</CustomTab>
""")


# ---------------------------------------------------------------- etapas
ETAPAS = [
    ("Identificação", 10, "Pipeline", False, False, "#7F8DE1"),
    ("Preparação da proposta", 25, "Pipeline", False, False, "#3BA755"),
    ("Validação de margem", 40, "Pipeline", False, False, "#FBB439"),
    ("Em aprovação", 50, "BestCase", False, False, "#F38303"),
    ("Proposta enviada", 65, "BestCase", False, False, "#06A59A"),
    ("Em negociação", 80, "Forecast", False, False, "#0B827C"),
    ("Adjudicada", 100, "Closed", True, True, "#008047"),
    ("Perdida", 0, "Omitted", True, False, "#BA0517"),
]
# Path standard (a página Recheio · Oportunidade usa o LWC recheioCaminhoVenda, com o mesmo conteúdo).
# Etapa: (campos-chave, objetivo, pontos da guia). Máximo de 5 campos por etapa.
GUIA_ETAPAS = {
    "Identificação": (
        a("Tipo", "Origem", "Cardex_Anterior", "Decisor", "Canal"),
        "Qualificar a necessidade e enquadrar a proposta antes de mexer em preços.",
        ["Confirmar o tipo: renovação, novo cliente, concurso ou pedido pontual.",
         "Rever o Cardex vigente e as linhas que o custo de hoje põe em risco.",
         "Identificar o decisor: é a ele que se envia a proposta."]),
    "Preparação da proposta": (
        a("Vigencia_Inicio", "Vigencia_Fim") + ["Amount", "CloseDate", "NextStep"],
        "Montar a proposta com o sortido certo e o preço que a política permite.",
        ["Criar a proposta a partir do Cardex (o Agente Recheio fá-lo por si).",
         "O preço de cada linha vem da política: PVP da loja, preço Cardex e custo de hoje.",
         "Definir a vigência do novo Cardex e o valor anual previsto."]),
    "Validação de margem": (
        a("Markup_Previsto", "Linhas_Abaixo_Limiar", "Desconto_Medio", "Concorrente"),
        "Garantir que cada linha cumpre a política de margem antes de pedir aprovação.",
        ["Linhas em vermelho: subir ao preço mínimo, trocar por marca própria ou justificar.",
         "Descontos acima do máximo da família precisam de aprovação.",
         "Sem exceções, a proposta segue direta para o cliente."]),
    "Em aprovação": (
        a("Estado_Aprovacao") + ["NextStep"],
        "A Comercial valida as exceções à política. O envio fica bloqueado até à decisão.",
        ["O estado de aprovação atualiza-se sozinho.",
         "Se a Comercial rejeitar, a oportunidade volta a Validação de margem."]),
    "Proposta enviada": (
        a("Decisor", "Resposta_Ate") + ["CloseDate", "NextStep"],
        "O cliente tem o documento na insígnia certa. Agora é garantir a resposta.",
        ["Documento gerado com o modelo Recheio ou Masterchef, válido 30 dias.",
         "Combinar a data de resposta e marcar o seguimento."]),
    "Em negociação": (
        a("Concorrente") + ["NextStep", "CloseDate", "Amount"],
        "Cada contraproposta é uma nova versão. Negociar sem sair da política.",
        ["Registar o que o cliente pediu.",
         "Comparar v1 e v2 em «Margem e versões» antes de voltar a enviar."]),
    "Adjudicada": (
        a("Vigencia_Inicio", "Vigencia_Fim") + ["Amount"],
        "Proposta aceite: o Cardex é criado como contrato e enviado para SAP/POS.",
        ["A vigência do Cardex é a da proposta aceite."]),
    "Perdida": (
        a("Motivo_Perda", "Concorrente"),
        "Registar porquê: é o que alimenta a análise de perdas.",
        ["Motivo de perda e concorrente que ganhou."]),
}


def guia_html(objetivo, pontos):
    itens = "".join(f"<li>{escape(p)}</li>" for p in pontos)
    return f"<p><b>{escape(objetivo)}</b></p><ul>{itens}</ul>"


def gerar_etapas():
    std = """    <standardValue>
        <fullName>{n}</fullName>
        <default>false</default>
        <label>{n}</label>
        <closed>{c}</closed>
        <color>{cor}</color>
        <forecastCategory>{fc}</forecastCategory>
        <probability>{p}</probability>
        <won>{w}</won>
    </standardValue>"""
    originais = [("Qualification", 20, "Pipeline", False, False, "#33CCFF"), ("Discovery", 35, "BestCase", False, False, "#3366FF"),
                 ("Proposal/Quote", 75, "BestCase", False, False, "#000099"), ("Negotiation", 90, "Forecast", False, False, "#000066"),
                 ("Closed Won", 100, "Closed", True, True, "#78C953"), ("Closed Lost", 0, "Omitted", True, False, "#FF0000")]
    corpo = "\n".join(std.format(n=escape(n), p=p, fc=fc, c=str(c).lower(), w=str(w).lower(), cor=cor)
                      for (n, p, fc, c, w, cor) in originais + ETAPAS)
    escrever("standardValueSets/OpportunityStage.standardValueSet-meta.xml",
             f'<?xml version="1.0" encoding="UTF-8"?>\n<StandardValueSet xmlns="http://soap.sforce.com/2006/04/metadata">\n    <sorted>false</sorted>\n{corpo}\n</StandardValueSet>\n')
    valores = "\n".join(f"    <values>\n        <fullName>{escape(n)}</fullName>\n        <default>false</default>\n    </values>" for (n, *_r) in ETAPAS)
    escrever("objects/Opportunity/businessProcesses/Recheio_Venda_Recheio.businessProcess-meta.xml",
             f"""<?xml version="1.0" encoding="UTF-8"?>
<BusinessProcess xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>Recheio_Venda_Recheio</fullName>
    <description>Ciclo de uma proposta comercial Recheio: da identificação à adjudicação do Cardex.</description>
    <isActive>true</isActive>
{valores}
</BusinessProcess>
""")
    def passo(n):
        campos, objetivo, pontos = GUIA_ETAPAS[n]
        nomes = "".join(f"\n        <fieldNames>{c}</fieldNames>" for c in campos)
        return f"""    <pathAssistantSteps>{nomes}
        <info>{escape(guia_html(objetivo, pontos))}</info>
        <picklistValueName>{escape(n)}</picklistValueName>
    </pathAssistantSteps>"""
    passos = "\n".join(passo(n) for (n, *_r) in ETAPAS)
    escrever("pathAssistants/Recheio_Proposta_Comercial.pathAssistant-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<PathAssistant xmlns="http://soap.sforce.com/2006/04/metadata">
    <active>true</active>
    <entityName>Opportunity</entityName>
    <fieldName>StageName</fieldName>
    <masterLabel>Proposta comercial Recheio</masterLabel>
{passos}
    <recordTypeName>Recheio_Proposta_Comercial</recordTypeName>
</PathAssistant>
""")


# ---------------------------------------------------------------- record types
def rt_picklists(obj):
    blocos = []
    for c in CAMPOS[obj]:
        if c["tipo"] != "Picklist":
            continue
        vals = "\n".join(f"        <values>\n            <fullName>{escape(v)}</fullName>\n            <default>false</default>\n        </values>" for v in c["valores"])
        blocos.append(f"    <picklistValues>\n        <picklist>{nome_api(c)}</picklist>\n{vals}\n    </picklistValues>")
    return "\n".join(blocos)


def gerar_record_types():
    escrever("objects/Account/recordTypes/Recheio_Cliente.recordType-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<RecordType xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>Recheio_Cliente</fullName>
    <active>true</active>
    <compactLayoutAssignment>Recheio_Cliente</compactLayoutAssignment>
    <description>Cliente profissional Recheio (Horeca, instituições e retalho tradicional).</description>
    <label>Cliente Recheio</label>
{rt_picklists('Account')}
</RecordType>
""")
    escrever("objects/Opportunity/recordTypes/Recheio_Proposta_Comercial.recordType-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<RecordType xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>Recheio_Proposta_Comercial</fullName>
    <active>true</active>
    <businessProcess>Recheio_Venda_Recheio</businessProcess>
    <compactLayoutAssignment>Recheio_Proposta_Comercial</compactLayoutAssignment>
    <description>Proposta comercial Recheio: renovação de Cardex, novo cliente, concurso ou pedido pontual.</description>
    <label>Proposta comercial</label>
{rt_picklists('Opportunity')}
</RecordType>
""")
    compactos = {
        "Account/compactLayouts/Recheio_Cliente": ("Cliente Recheio", ["Name", f"{P}Segmento__c", f"{P}Territorio__c", f"{P}Estado_Cliente__c", f"{P}Faturacao_12M__c", f"{P}Fim_Cardex__c"]),
        "Opportunity/compactLayouts/Recheio_Proposta_Comercial": ("Proposta comercial", ["Name", "AccountId", "StageName", f"{P}Tipo__c", "Amount", "CloseDate"]),
    }
    for rel, (label, campos) in compactos.items():
        nome = rel.split("/")[-1]
        flds = "\n".join(f"    <fields>{f}</fields>" for f in campos)
        escrever(f"objects/{rel}.compactLayout-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<CompactLayout xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>{nome}</fullName>
{flds}
    <label>{label}</label>
</CompactLayout>
""")


# ---------------------------------------------------------------- layouts
def secao(label, esquerda, direita, ro=()):
    def col(campos):
        itens = "".join(f"""
            <layoutItems>
                <behavior>{'Readonly' if f in ro else 'Edit'}</behavior>
                <field>{f}</field>
            </layoutItems>""" for f in campos)
        return f"\n        <layoutColumns>{itens}\n        </layoutColumns>"
    return f"""    <layoutSections>
        <customLabel>true</customLabel>
        <detailHeading>true</detailHeading>
        <editHeading>true</editHeading>
        <label>{escape(label)}</label>{col(esquerda)}{col(direita)}
        <style>TwoColumnsTopToBottom</style>
    </layoutSections>
"""


def so_leitura(obj):
    out = set()
    for c in CAMPOS.get(obj, []):
        if c["tipo"] in ("Formula", "Summary"):
            out.add(nome_api(c))
    return out


LAYOUTS = {
    ("Account", "Account-Account Layout", "Account-Recheio Cliente"): [
        ("Identificação Recheio", a("NIF", "Cartao", "Segmento", "Canal", "Modo_Abastecimento", "Classificacao_ABC"),
         a("Estado_Cliente", "Loja", "Plataforma", "Territorio", "Cliente_Desde")),
        ("Resultados", a("Faturacao_12M", "Objetivo_Anual", "Cumprimento_Objetivo"), a("Variacao_YoY", "Markup_Medio", "Ultima_Compra")),
        ("Cardex", a("Cardex_Vigente", "Fim_Cardex"), a("Dias_Fim_Cardex")),
        ("Crédito", a("Limite_Credito", "Credito_Utilizado"), a("Credito_Disponivel", "Condicao_Pagamento")),
        ("Relação comercial", a("Risco_Perda", "Concorrente_Principal", "Preferencias"), a("Ultima_Visita", "Proxima_Visita")),
    ],
    ("Opportunity", "Opportunity-Opportunity Layout", "Opportunity-Recheio Proposta Comercial"): [
        ("Proposta Recheio", a("Tipo", "Origem", "Canal", "Loja", "Cardex_Anterior", "Decisor"), a("Vigencia_Inicio", "Vigencia_Fim", "N_Artigos")),
        ("Margem e aprovação", a("Markup_Previsto", "Desconto_Medio", "Linhas_Abaixo_Limiar"), a("Estado_Aprovacao", "Justificacao_Margem")),
        ("Envio e negociação", a("Resposta_Ate"), a("Pedidos_Cliente")),
        ("Fecho", a("Motivo_Perda", "Concorrente"), []),
        ("Agentforce", a("Resumo_Agente"), []),
    ],
    ("Quote", "Quote-Quote Layout", "Quote-Recheio Proposta"): [
        ("Proposta Recheio", a("Canal", "Loja", "Versao", "Motivo_Versao", "Modelo_Documento"), a("Vigencia_Inicio", "Vigencia_Fim", "Estado_SAP") + ["ContractId"]),
        ("Margem e aprovação", a("Margem", "Markup_Total", "Custo_Total", "Requer_Aprovacao"), a("Linhas_Vermelho", "Linhas_Desconto") + ["RLM_Approval_Status__c"]),
    ],
    ("QuoteLineItem", "QuoteLineItem-Quote Line Item Layout", "QuoteLineItem-Recheio Linha Proposta"): [
        ("Margem Recheio", a("PVP", "Preco_Cardex", "Desconto_PVP", "Desconto_Acima", "Familia"), ["UnitCost", f"{P}Markup__c", f"{P}Semaforo__c", f"{P}Motivo_Alerta__c", f"{P}Promocao__c"]),
        ("Política aplicada", a("Limiar_Verde", "Limiar_Vermelho"), a("Desconto_Maximo")),
    ],
    ("Product2", "Product2-Product Layout", "Product2-Recheio Artigo"): [
        ("Artigo Recheio", a("Marca", "Marca_Propria", "Familia", "Subfamilia", "Formato", "Unidade_Venda"), a("Estado_Artigo", "Substituto", "Promocao", "Chave")),
        ("Disponibilidade", a("Disponivel_Lisboa", "Disponivel_Porto", "Disponivel_Tavira"), a("Bloqueio_Negocial")),
    ],
}


def gerar_layouts():
    if not LAYOUTS_STD.exists():
        print("AVISO: layouts standard não recuperados em", LAYOUTS_STD, "— layouts não gerados")
        return
    for (obj, origem, destino), secoes in LAYOUTS.items():
        xml = (LAYOUTS_STD / f"{origem}.layout-meta.xml").read_text(encoding="utf-8")
        ro = so_leitura(obj)
        bloco = "".join(secao(l, e, d, ro) for (l, e, d) in secoes)
        idx = xml.index("</layoutSections>") + len("</layoutSections>\n")
        xml = xml[:idx] + bloco + xml[idx:]
        if obj == "Account":
            xml = xml.replace("<relatedList>RelatedOpportunityList</relatedList>", "<relatedList>RelatedOpportunityList</relatedList>", 1)
            extra = """    <relatedLists>
        <fields>NAME</fields>
        <fields>Recheio_Mes__c</fields>
        <fields>Recheio_Familia__c</fields>
        <fields>Recheio_Faturacao__c</fields>
        <fields>Recheio_Markup__c</fields>
        <relatedList>Recheio_Venda_Mensal__c.Recheio_Conta__c</relatedList>
    </relatedLists>
"""
            extra = extra.replace("Recheio_Mes__c", "Mes__c").replace("Recheio_Familia__c", "Familia__c").replace("Recheio_Faturacao__c", "Faturacao__c").replace("Recheio_Markup__c", "Markup__c").replace("Recheio_Venda_Mensal__c.Recheio_Conta__c", "Recheio_Venda_Mensal__c.Conta__c")
            i2 = xml.index("<relatedLists>")
            xml = xml[:i2 - 4] + extra + xml[i2 - 4:]
        escrever(f"layouts/{destino}.layout-meta.xml", xml)


# Layout do record type CLM (ContractLifecycleManagement), gerado de raiz: não depende dos layouts
# standard recuperados. As listas relacionadas são as do «RLM Contract Layout».
CONTRATO_SECOES = [
    ("Contrato", ["Name", "ContractNumber", "AccountId", "Status", "OwnerId"],
     ["StartDate", "EndDate", "ContractTerm", f"{P}Insignia__c", "Pricebook2Id"]),
    ("Origem e aprovação", ["SourceOpportunityId", "SourceQuoteId", f"{P}Proposta_Versao__c", f"{P}Renovacao__c"],
     a("Aprovado_Por", "Data_Aprovacao", "Concorrente")),
    ("Valor e margem", a("Valor_Anual", "Valor_PVP", "Poupanca_Cliente", "Desconto_Medio", "N_Artigos"),
     a("Custo_Total", "Margem_Valor", "Margem", "Markup", "Linhas_Vermelho", "Linhas_Desconto")),
    ("Condições comerciais", a("Canal", "Loja", "Restaurantes", "Condicao_Pagamento", "Prazo_Pagamento"),
     a("Teto_Revisao", "Pre_Aviso_Revisao", "Pre_Aviso_Renovacao", "Rappel", "Volume_Rappel")),
    ("Justificação da margem", a("Justificacao_Margem"), []),
    ("Cláusulas do contrato", a("Clausulas"), []),
    ("Assinatura (DocuSign)", a("Decisor", "Signatario", "Estado_Assinatura", "Envelope_DocuSign", "Modelo_Documento"),
     a("Envio_Assinatura", "Data_Assinatura") + ["CustomerSignedId", "CustomerSignedDate", "CompanySignedId", "CompanySignedDate"]),
    ("SAP / POS", a("Estado_SAP", "Referencia_SAP"), a("Envio_SAP", "Dias_Fim")),
    ("Sistema", ["CreatedById"], ["LastModifiedById"]),
]
CONTRATO_COMPORTAMENTO = {"AccountId": "Required", "Status": "Required", "ContractNumber": "Readonly",
                          "EndDate": "Readonly", "CreatedById": "Readonly", "LastModifiedById": "Readonly",
                          f"{P}Clausulas__c": "Readonly"}
CONTRATO_LISTAS = [
    (["Name", "Item", "Price", "DiscountType", "DiscountValue", "StartDate", "EndDate"], "ContractItemPrice"),
    (["QUOTE.QUOTENUMBER", "QUOTE.NAME", "QUOTE.EXPIRATIONDATE", "QUOTE.TOTALPRICE", "CreatedBy"], "RelatedQuoteList"),
    (["ORDERS.ORDER_NUMBER", "ORDERS.STATUS", "ORDERS.EFFECTIVE_DATE", "ORDERS.TOTAL_AMOUNT"], "RelatedOrderList"),
    (["Name", "Asset", "StartDate", "EndDate"], "AssetContractRelationship"),
    ([], "RelatedEntityHistoryList"),
    (["TASK.SUBJECT", "TASK.WHO_NAME", "ACTIVITY.TASK", "TASK.DUE_DATE", "TASK.STATUS", "CORE.USERS.FULL_NAME"], "RelatedActivityList"),
    (["TASK.SUBJECT", "TASK.WHO_NAME", "ACTIVITY.TASK", "TASK.DUE_DATE", "CORE.USERS.FULL_NAME", "TASK.LAST_UPDATE"], "RelatedHistoryList"),
    ([], "RelatedNoteList"),
]


def gerar_layout_contrato():
    ro = so_leitura("Contract")

    def coluna(campos):
        itens = "".join(f"""
            <layoutItems>
                <behavior>{CONTRATO_COMPORTAMENTO.get(f, 'Readonly' if f in ro else 'Edit')}</behavior>
                <field>{f}</field>
            </layoutItems>""" for f in campos)
        return f"\n        <layoutColumns>{itens}\n        </layoutColumns>"

    secoes = "".join(f"""    <layoutSections>
        <customLabel>true</customLabel>
        <detailHeading>true</detailHeading>
        <editHeading>true</editHeading>
        <label>{escape(label)}</label>{coluna(esq)}{coluna(dir_) if dir_ else ''}
        <style>{'TwoColumnsTopToBottom' if dir_ else 'OneColumn'}</style>
    </layoutSections>
""" for (label, esq, dir_) in CONTRATO_SECOES)
    listas = "".join("    <relatedLists>\n" + "".join(f"        <fields>{c}</fields>\n" for c in campos)
                     + f"        <relatedList>{lista}</relatedList>\n    </relatedLists>\n" for campos, lista in CONTRATO_LISTAS)
    acoes = "".join(f"        <quickActionListItems>\n            <quickActionName>{q}</quickActionName>\n        </quickActionListItems>\n"
                    for q in ["NewEvent", "NewTask", "LogACall", "SendEmail"])
    escrever("layouts/Contract-Recheio Contrato.layout-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<Layout xmlns="http://soap.sforce.com/2006/04/metadata">
    <excludeButtons>Submit</excludeButtons>
    <excludeButtons>headlessPricingAction</excludeButtons>
{secoes}    <quickActionList>
{acoes}    </quickActionList>
{listas}    <relatedObjects>AccountId</relatedObjects>
    <showEmailCheckbox>false</showEmailCheckbox>
    <showHighlightsPanel>false</showHighlightsPanel>
    <showInteractionLogPanel>false</showInteractionLogPanel>
    <showRunAssignmentRulesCheckbox>false</showRunAssignmentRulesCheckbox>
    <showSubmitAndAttachButton>false</showSubmitAndAttachButton>
</Layout>
""")


# ---------------------------------------------------------------- list views
LISTVIEWS = {
    "Account": [
        ("Recheio_Clientes", "Clientes Recheio", ["ACCOUNT.NAME", f"{P}Segmento__c", f"{P}Territorio__c", f"{P}Canal__c", f"{P}Estado_Cliente__c", f"{P}Faturacao_12M__c", f"{P}Fim_Cardex__c"],
         [("ACCOUNT.RECORDTYPE", "equals", "Account.Recheio_Cliente")]),
        ("Recheio_Cardex_a_expirar", "Cardex a expirar (60 dias)", ["ACCOUNT.NAME", f"{P}Fim_Cardex__c", f"{P}Dias_Fim_Cardex__c", f"{P}Faturacao_12M__c", f"{P}Territorio__c"],
         [("ACCOUNT.RECORDTYPE", "equals", "Account.Recheio_Cliente"), (f"{P}Fim_Cardex__c", "equals", "NEXT_N_DAYS:60")]),
        ("Recheio_Em_risco", "Clientes em risco", ["ACCOUNT.NAME", f"{P}Variacao_YoY__c", f"{P}Ultima_Compra__c", f"{P}Risco_Perda__c", f"{P}Concorrente_Principal__c"],
         [("ACCOUNT.RECORDTYPE", "equals", "Account.Recheio_Cliente"), (f"{P}Estado_Cliente__c", "equals", "Em risco")]),
    ],
    "Opportunity": [
        ("Recheio_Propostas_em_curso", "Propostas em curso", ["OPPORTUNITY.NAME", "ACCOUNT.NAME", "OPPORTUNITY.STAGE_NAME", f"{P}Tipo__c", "OPPORTUNITY.AMOUNT", "OPPORTUNITY.CLOSE_DATE"],
         [("OPPORTUNITY.RECORDTYPE", "equals", "Opportunity.Recheio_Proposta_Comercial"), ("OPPORTUNITY.CLOSED", "equals", "0")]),
        ("Recheio_Renovacoes_Cardex", "Renovações de Cardex", ["OPPORTUNITY.NAME", "ACCOUNT.NAME", "OPPORTUNITY.STAGE_NAME", f"{P}Vigencia_Inicio__c", "OPPORTUNITY.AMOUNT"],
         [("OPPORTUNITY.RECORDTYPE", "equals", "Opportunity.Recheio_Proposta_Comercial"), (f"{P}Tipo__c", "equals", "Renovação de Cardex")]),
    ],
}


def gerar_listviews():
    for obj, vistas in LISTVIEWS.items():
        for (nome, label, cols, filtros) in vistas:
            c = "\n".join(f"    <columns>{x}</columns>" for x in cols)
            f = "\n".join(f"    <filters>\n        <field>{a_}</field>\n        <operation>{o}</operation>\n        <value>{escape(v)}</value>\n    </filters>" for (a_, o, v) in filtros)
            escrever(f"objects/{obj}/listViews/{nome}.listView-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<ListView xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>{nome}</fullName>
{c}
    <filterScope>Everything</filterScope>
{f}
    <label>{escape(label)}</label>
</ListView>
""")


# ---------------------------------------------------------------- permissões
CLASSES_LWC = [
    "RecheioAgenteController",
    "RecheioConta360Controller",
    "RecheioOportunidadeController",
    "RecheioPainelController",
    "RecheioPoliticaController",
    "RecheioReiniciarDemo",
    "RecheioPropostaController",
    "RecheioContratoController",
]


def gerar_permset():
    fp = []
    todos = [(o, c) for o, cs in CAMPOS.items() for c in cs] + [(o, c) for o, d in OBJETOS.items() for c in d["campos"]]
    for o, c in todos:
        if c["tipo"] == "MasterDetail" or c.get("required"):
            continue
        editavel = c["tipo"] not in ("Formula", "Summary")
        fp.append(f"""    <fieldPermissions>
        <editable>{str(editavel).lower()}</editable>
        <field>{o}.{nome_api(c)}</field>
        <readable>true</readable>
    </fieldPermissions>""")
    op = "\n".join(f"""    <objectPermissions>
        <allowCreate>true</allowCreate>
        <allowDelete>true</allowDelete>
        <allowEdit>true</allowEdit>
        <allowRead>true</allowRead>
        <modifyAllRecords>false</modifyAllRecords>
        <object>{o}</object>
        <viewAllRecords>false</viewAllRecords>
    </objectPermissions>""" for o in OBJETOS)
    op = "\n".join(f"""    <objectPermissions>
        <allowCreate>true</allowCreate>
        <allowDelete>false</allowDelete>
        <allowEdit>true</allowEdit>
        <allowRead>true</allowRead>
        <modifyAllRecords>false</modifyAllRecords>
        <object>{o}</object>
        <viewAllRecords>false</viewAllRecords>
    </objectPermissions>""" for o in ["Account", "Contact", "Contract", "Opportunity", "Product2", "Quote"]) + "\n" + op
    separadores = list(OBJETOS) + [t for t in ["Recheio_Politica_Margem", "Recheio_Preparar_Demo"] if (RAIZ / "tabs" / f"{t}.tab-meta.xml").exists()]
    tabs = "\n".join(f"    <tabSettings>\n        <tab>{o}</tab>\n        <visibility>Visible</visibility>\n    </tabSettings>" for o in separadores)
    apps = "\n".join(f"    <applicationVisibilities>\n        <application>{a}</application>\n        <visible>true</visible>\n    </applicationVisibilities>"
                     for a in ["Recheio_Comercial"] if (RAIZ / "applications" / f"{a}.app-meta.xml").exists())
    rts = "\n".join(f"    <recordTypeVisibilities>\n        <recordType>{r}</recordType>\n        <visible>true</visible>\n    </recordTypeVisibilities>"
                    for r in ["Account.Recheio_Cliente", "Contract.ContractLifecycleManagement", "Opportunity.Recheio_Proposta_Comercial"])
    classes = "\n".join(f"    <classAccesses>\n        <apexClass>{c}</apexClass>\n        <enabled>true</enabled>\n    </classAccesses>"
                        for c in CLASSES_LWC if (RAIZ / "classes" / f"{c}.cls").exists())
    escrever("permissionsets/Recheio_Demo.permissionset-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<PermissionSet xmlns="http://soap.sforce.com/2006/04/metadata">
{apps}
{classes}
    <description>Acesso ao modelo de dados, páginas e componentes da demo Recheio.</description>
{chr(10).join(fp)}
    <hasActivationRequired>false</hasActivationRequired>
    <label>Recheio Demo</label>
{op}
{rts}
{tabs}
</PermissionSet>
""")


def gerar_perfil():
    """Atribuição de layouts por record type no perfil System Administrator."""
    la = [
        ("Account-Recheio Cliente", None), ("Account-Recheio Cliente", "Account.Recheio_Cliente"),
        ("Opportunity-Recheio Proposta Comercial", "Opportunity.Recheio_Proposta_Comercial"),
        ("Quote-Recheio Proposta", None), ("QuoteLineItem-Recheio Linha Proposta", None), ("Product2-Recheio Artigo", None),
        ("Contract-Recheio Contrato", "Contract.ContractLifecycleManagement"),
    ]
    blocos = "\n".join("    <layoutAssignments>\n        <layout>%s</layout>%s\n    </layoutAssignments>" % (
        escape(l), f"\n        <recordType>{r}</recordType>" if r else "") for (l, r) in la)
    rtv = """    <recordTypeVisibilities>
        <default>true</default>
        <recordType>Account.Recheio_Cliente</recordType>
        <visible>true</visible>
    </recordTypeVisibilities>
    <recordTypeVisibilities>
        <default>true</default>
        <recordType>Contract.ContractLifecycleManagement</recordType>
        <visible>true</visible>
    </recordTypeVisibilities>
    <recordTypeVisibilities>
        <default>true</default>
        <recordType>Opportunity.Recheio_Proposta_Comercial</recordType>
        <visible>true</visible>
    </recordTypeVisibilities>"""
    escrever("profiles/Admin.profile-meta.xml", f"""<?xml version="1.0" encoding="UTF-8"?>
<Profile xmlns="http://soap.sforce.com/2006/04/metadata">
    <custom>false</custom>
{blocos}
{rtv}
</Profile>
""")


if __name__ == "__main__":
    gerar_campos()
    gerar_etapas()
    gerar_record_types()
    gerar_layouts()
    gerar_layout_contrato()
    gerar_listviews()
    gerar_permset()
    gerar_perfil()
    n = sum(1 for _ in RAIZ.rglob("*.field-meta.xml"))
    print(f"Metadata gerada em {RAIZ} ({n} campos)")
    sys.exit(0)
