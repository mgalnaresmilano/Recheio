# Guion de la demo · Recheio con Revenue Cloud

Guía del presentador, paso a paso: qué pulsar, qué tiene que aparecer en pantalla y qué decir. Org
`recheio`, app **Recheio Comercial**. Duración completa: unos 48 minutos (hay una versión de 25 al final).

Haces de **Rui**, comercial HoReCa de la tienda de Alfragide, territorio Lisboa Oeste. Entras con el
usuario de Manuel (administrador, `pt_PT`, hora de Lisboa, EUR), que además es miembro de **A Comercial**:
puedes aprobar sin cambiar de sesión. La interfaz de Salesforce está en inglés; los datos, los agentes,
las páginas y los PDF están en portugués.

> **Validez.** La historia funciona hasta el **31/12/2026**, fin del Cardex 2026 del Grupo. "N dias" en
> pantalla es lo que falta hasta esa fecha (32 días el 29/11). A partir del 1 de enero hay que volver a
> sembrar las fechas (`demo-build-recheio.md`).

## La historia en 30 segundos

El **Grupo Sabores do Tejo, Lda.** (3 restaurantes: Belém, Cascais y Oeiras) tiene un Cardex que vence
dentro de un mes y todavía no tiene propuesta. Hoy a las 11:00 Rui se reúne con **Marta Sousa**, que
el 22 de noviembre pidió por email revisar el precio de tres artículos. El precio pactado hace un año
ya no aguanta el coste de hoy: 8 líneas pierden margen.

El sistema avisa a Rui, el agente prepara la renovación y crea la propuesta, la política de margen
señala las líneas malas, **Ana Ribeiro** (la Comercial) aprueba, sale el PDF con la marca y se negocia una
v2. De la v2 aprobada nace el contrato con las cláusulas de la biblioteca CLM; Marta lo firma por DocuSign
y el **Cardex 2027** entra en vigor con sus precios. La historia empieza y acaba en la Home de Rui.

## Mapa de la demo

| Escena | Min | Dónde | Lo que se tienen que llevar |
|---|---|---|---|
| 0 · Apertura | 3 | Diapositiva | Sus Excel caben en un catálogo |
| 1 · La Home de Rui | 4 | Home | El sistema le dice a Rui qué hacer hoy |
| 2 · Cliente y renovación | 5 | Cuenta → Oportunidad | El agente prepara la renovación y crea la propuesta |
| 3 · La propuesta | 6 | Propuesta v1 | Precio del año pasado, coste de hoy |
| 4 · La política pone el precio | 6 | Propuesta v1 | **Wow 1:** el Leite condensado |
| 5 · Aprobación | 5 | Propuesta v1 | Ana aprueba con contexto y queda registrado |
| 6 · El PDF | 3 | Propuesta v1 | Documento con su marca, en un clic |
| 7 · Negociar la v2 | 4 | Oportunidad → v2 | Cada ronda es una versión |
| 8 · Contrato y firma | 8 | v2 → Contrato → Cuenta → Home | **Wow 3:** del sí de Ana al Cardex firmado, sin teclear |
| Extra · Ana cambia el umbral | 2 | Política de margem | **Wow 2:** la regla la cambia el negocio |
| 9 · Cierre | 4 | Diapositivas | Respuestas a sus preguntas |

## Cómo leer cada paso

- **Clic:** lo que pulsas. Los textos entre negritas son las etiquetas exactas de la pantalla.
- **En pantalla:** lo que tiene que aparecer. Si no aparece, mira **Si falla** al final de la escena.
- **Dices:** la frase para el público. Las de cada escena en cursiva son las importantes.

---

## Preparación

### La víspera (15 minutos)

1. Haz un ensayo rápido de las escenas 1 a 4 y reinicia (pestaña **Preparar demo**).
2. Prueba una vez **en pantalla** los tres pasos que no he podido verificar visualmente (ver la última
   sección): la pantalla de aprobación, **Create Proposal** y los botones del path de la propuesta.
3. Ten a mano las diapositivas de apertura y cierre.

### 10 minutos antes

1. **Clic:** App Launcher (los 9 puntos) → **Recheio Comercial**.
2. **Clic:** pestaña **Preparar demo** (la última, icono de engranajes).
   - **En pantalla:** cabecera **Preparar demo** con el texto *"Volta à renovação do Grupo Sabores do Tejo
     antes da proposta, com a reunião da Marta hoje."* y la tarjeta **Ponto de partida** con seis
     comprobaciones:

     | Comprobación | Detalle esperado |
     |---|---|
     | Renovação em Identificação, sem propostas | Identificação · 0 propostas |
     | Sem aprovação nem resumo do agente | Não requerida |
     | Grupo no Cardex 2026 · Grupo Sabores do Tejo | Cardex 2026 · Grupo Sabores do Tejo |
     | Limiar do azeite em 17 % / 14 % | 17 % / 14 % |
     | Sem registos criados pelos agentes | 0 registos |
     | Reunião com a Marta hoje | hoje |

   - El chip tiene que decir **Pronta para apresentar** (verde).
3. Si el chip dice **Precisa de reinício**:
   - **Clic:** **Reiniciar demo** → aparece *"Apaga as propostas, os PDF e o que os agentes criaram, e
     arquiva o Cardex do ensaio."* → **Sim, reiniciar**.
   - **En pantalla:** la tarjeta **O que foi reposto** con la lista de lo hecho (por ejemplo *"Agenda
     reprogramada +1 dias: a reunião com a Marta é hoje"*) y el chip en verde.
   - Si alguna sigue en rojo, pulsa **Verificar de novo**.
4. **Clic:** **Abrir a renovação** y deja esa pestaña del navegador abierta (la usarás en la escena 2).
5. En otra pestaña del navegador, abre la **Home** de Recheio Comercial. Empieza la demo desde aquí.
6. Navegador al 90 % de zoom, notificaciones del sistema silenciadas, sin otras pestañas a la vista.

> **El agente es una simulación** construida en LWC: enseña los pasos, las fuentes y el razonamiento, y
> las acciones que confirmas **cambian datos reales** de la org (tareas, oportunidades, propuestas,
> aprobaciones). Puedes pulsar las sugerencias o escribir la pregunta; escribir **sim** confirma la acción
> pendiente. Si te preguntan, dilo con naturalidad: "es el comportamiento que tendría Agentforce, sobre
> vuestros datos".

---

## Las pantallas que vas a usar

| Página | Arriba | Centro | Columna derecha |
|---|---|---|---|
| **Home** | — | **Painel Comercial** de Rui, con el **Agente do território** como ficha arriba a la derecha del bloque verde | — |
| **Cuenta** (Recheio · Conta) | Datos clave de la cuenta | **Conta 360** + pestañas Related y Details | **Agente do cliente** + actividad |
| **Oportunidad** (Recheio · Oportunidade) | Datos clave + **Processo comercial** (etapas con campos) | Panel **Oportunidade** + pestañas | **Agente da oportunidade** + actividad |
| **Propuesta** (Recheio · Proposta) | Botones + **path** de estado | Indicador de progreso + pestañas **Linhas**, **Margem e versões**, Details, Related | **Agente da proposta** |
| **Cardex** (Recheio · Cardex) | Datos clave + path | Related y Details | Actividad |

**Etapas de la oportunidad:** Identificação → Preparação da proposta → Validação de margem → Em
aprovação → Proposta enviada → Em negociação → Adjudicada (o Perdida).

**Processo comercial** (sustituye al path estándar en la oportunidad):

- Arriba, una franja verde con las 7 etapas: hechas con check, la actual en ámbar y **Fecho** al final.
  Los chips dan la probabilidad y los días hasta el cierre. La flecha de la derecha pliega el panel.
- Clic en una etapa → panel debajo con:
  - el objetivo de la etapa y un anillo de preparación (*Faltam 2* / *Pronta para avançar*);
  - indicadores con cifras reales (fin del Cardex, líneas en riesgo, markup, versiones…);
  - **Campos a preencher**, editables allí mismo y con la explicación de cada uno; los que rellena el
    sistema llevan la etiqueta *Automático*;
  - a la derecha, **Guia para o sucesso**: criterios con check, qué hace el sistema solo, una **Dica
    Recheio** y la pregunta que conviene hacer al agente.
- **Guardar** guarda los campos; **Avançar para…** cambia de etapa y avisa si falta un obligatorio.
- Las etapas también avanzan solas (agente, aprobación, Presented). **Adjudicada** no se pone a mano:
  el panel **Fecho** explica que llega al aceptar la propuesta, que es lo que crea el Cardex.

**Botones de la propuesta:** **Browse Catalogs**, **Submeter à Comercial**, **Create Proposal**,
**Clone**, **Edit** y **Delete**.

### Cómo se comporta el agente (igual en las cuatro páginas)

1. Arriba, una **franja de tres indicadores** que cambia con la página.
2. Un mensaje de bienvenida y **chips de sugerencias** con las preguntas del guion.
3. Al preguntar: *"A pensar"*, con su razonamiento línea a línea (lee los datos actuales, qué ha
   entendido del pedido, con qué criterio lo va a resolver y el plan de pasos). Después, los **pasos del
   agente** uno a uno (*"A analisar os dados · passo 2 de 5"*), cada uno con una línea debajo con lo que ha
   encontrado, con cifras reales (*"18 clientes · 2,4 M€ faturados nos últimos 12 meses"*). Al terminar,
   las **fuentes consultadas** como etiquetas: *Accounts & Opportunities, Activities, Product Catalog,
   Price Book, Cost Book, Contract, Decision Table, Approval, Email, Place Sales Transaction*. Va a un ritmo
   pausado a propósito (unos 8-10 s por pregunta) para que dé tiempo a leerlo en voz alta.
4. La respuesta, con los detalles y, si propone algo, un botón azul **Sim, …** y otro **Não**.

**Dices (la primera vez):** *"Fijaos en lo de debajo: no es una caja negra. Os dice qué ha mirado (el
catálogo, la lista de precios, el coste, el contrato) y por qué recomienda lo que recomienda. Y no hace
nada sin que Rui lo confirme."*

---

## Escena 0 · Apertura (3 min)

Diapositiva en dos mitades: a la izquierda sus Excel (el maestro *Novembro*, el simulador *Pesquisa
Artigo* con su semáforo, la hoja de descatalogados y la propuesta de 4 columnas); a la derecha, dónde vive
cada cosa en Revenue Cloud (productos, reglas por canal, lista de precios, coste, precio de contrato,
umbrales).

**Dices:** *"Vuestros Excel no son el problema: son la prueba de todo lo que vuestro negocio sabe. Hoy vais
a ver ese conocimiento convertido en un catálogo que cualquier comercial, o un agente de IA, puede usar sin
equivocarse. Os lo enseño con el día de Rui."*

---

## Escena 1 · La Home de Rui (4 min)

**Objetivo:** que se reconozcan en el día de Rui y vean que el sistema le avisa del Cardex.

1. **Clic:** pestaña **Home** (si no estás ya).
   - **En pantalla, a la izquierda (Painel Comercial):**
     - Saludo **Bom dia, Rui** (o *Boa tarde*) y debajo *"Comercial HoReCa · Território Lisboa Oeste ·
       18 clientes · Loja Alfragide"*. Filtros **Canal** (Todos, Cash & Carry, Masterchef) y **Período**
       (Mês, Trimestre, Ano).
     - Cuatro indicadores: **visitas hoje** (3), **tarefas pendentes**, **aprovações pendentes** y
       **propostas a fechar**.
     - **Agenda de hoje**: 09:00 Café Estrela de Alfragide, 11:00 **Grupo Sabores do Tejo**, 16:00 Bistrô
       Jardim Novo, cada una con **Check-in**. Al lado, **Ações prioritárias**.
   - **En pantalla, arriba a la derecha, dentro del bloque verde (ficha del Agente do território):** franja **Cardex a expirar 7** (ámbar) ·
     **Visitas prioritárias 5** · **Margem em risco 24 mil €/ano** (rojo), y cuatro sugerencias.
   - **Dices:** *"Esto es lo primero que ve Rui por la mañana. Tres visitas, y la de las 11:00 es la
     importante."*

2. **Clic:** baja con la rueda por el Painel, sin detenerte mucho.
   - **En pantalla:** el mapa **Território Lisboa Oeste** (zonas, Rio Tejo, Oceano Atlântico),
     **Clientes da carteira** (Em risco, Top faturação, Todos), **Evolução da carteira** (12 meses de
     facturación contra objetivo), **Funil de propostas**, la tabla de **Propostas**, **Cardex a
     expirar**, **Margem por categoria** (semáforo de margen) y **Atividade recente**.
   - Detente en **Cardex a expirar**: cada contrato con su canal, valor anual, artículos, los días que
     faltan y un botón **Renovar**. El Grupo Sabores do Tejo está entre ellos. **No pulses Renovar**: lo
     hará el agente.
   - Opcional: **Canal** → **Masterchef** → **Todos**. Las cifras cambian con el canal.
   - **Dices:** *"Su cartera, sus zonas y, aquí, los Cardex que caducan. Nadie se lo ha tenido que
     recordar."*

3. **Clic:** en el agente, sugerencia **Resume-me o dia**.
   - **En pantalla:** *"Hoje tens 3 compromissos: 09:00 Café Estrela de Alfragide, 11:00 Grupo Sabores do
     Tejo, Lda. e 16:00 Bistrô Jardim Novo."* Destaca la de las 11:00: el Cardex vence en N días y la
     renovación aún no tiene propuesta. Debajo, el enlace **Abrir a Renovação Cardex 2027 · Grupo Sabores
     do Tejo** (no lo pulses todavía).
   - **Dices:** la frase del agente de arriba (primera vez que habla).

4. **Clic:** **Que Cardex expiram nos próximos 60 dias?**
   - **En pantalla:** 7 Cardex, 1,4 M€ de facturación anual. **Restaurante Flor de Sal** y **Lar
     Residencial Bem-Estar** no tienen renovación abierta. Botón **Sim, abre as 2 renovações**.
5. **Clic:** **Sim, abre as 2 renovações**.
   - **En pantalla:** *"2 renovações criadas"* y *"Já aparecem no painel e no alerta de Cardex a
     expirar."* Si pulsas **Atualizar dados** en el Painel, las dos renovaciones nuevas aparecen en la
     tabla de **Propostas** y en el funil.
   - **Dices:** *"Sin oportunidad no hay propuesta: es vuestra regla. El agente la cumple por Rui."*

6. **Clic:** **Que clientes devo visitar esta semana?**
   - **En pantalla:** 5 visitas prioritarias con el motivo de cada una. Botón **Sim, agenda as 3 visitas**.
7. **Clic:** **Sim, agenda as 3 visitas** → quedan como tareas en su agenda.

8. Opcional: **Onde estou a perder margem?**
   - **En pantalla:** 24 280 € al año en 5 sitios. La más urgente es la renovación del Grupo Sabores do
     Tejo: 8 artículos en rojo con el coste de hoy, 3684 € al año.

*"Antes de abrir nada, Rui ya sabe qué tiene que hacer hoy: tiene un Cardex importante a punto de caducar
y nadie se lo ha tenido que recordar."*

**Si falla:** si el agente no responde, recarga la página (F5); las acciones ya confirmadas se mantienen.

---

## Escena 2 · El cliente y la renovación con el agente (5 min)

**Objetivo:** el agente conoce al cliente, prepara la renovación y crea la propuesta.

1. **Clic:** en la **Agenda de hoje**, el enlace **Grupo Sabores do Tejo** de las 11:00 (o búscalo en la
   barra de búsqueda de arriba).
   - **En pantalla (Conta 360):**
     - Cabecera **Conta 360 · Grupo Sabores do Tejo, Lda.** con *"Os números somam o grupo e os seus
       restaurantes."*
     - Indicadores: **Faturação 12 meses** (186 mil €), **Objetivo anual**, **Markup médio** (18,2 %),
       **Última compra** y **Crédito disponível**.
     - **Faturação mensal** (gráfico de 12 meses), **Compras por família** (Família, Peso, Faturação,
       Markup).
     - **Cardex vigente:** anillo ámbar con los días que faltan, **Cardex 2026 · Grupo Sabores do
       Tejo**, 01/01/2026 – 31/12/2026, **41 artigos · 180 mil €**, estado SAP **Confirmado**.
     - **Próximas ações** (la reunión de hoy), **Oportunidades abertas** (la renovación), **Contactos**
       (Marta Sousa) y **Notas do comercial**.
   - **En pantalla, a la derecha:** franja **Faturação 12M 186 mil €** · **Markup 18,2 %** · **Cardex em
     vermelho 8** (rojo).
   - **Dices:** *"Todo el grupo en una página: lo que compra, cuánto gana Recheio con él y su contrato."*

2. **Clic:** agente, **Resume-me este cliente**.
   - **En pantalla:** 3 restaurantes (Belém, Cascais y Oeiras), 186 mil € en 12 meses (−4,0 %), markup
     del 18,2 %, también compra en **Makro**. Cardex 2026 hasta el 31/12/2026: 8 artículos en rojo,
     3684 € al año.
   - **Dices:** *"Y fijaos: compra también en Makro. Si no renovamos bien, este cliente se va."*

3. **Clic:** **Como está o Cardex vigente?**
   - **En pantalla:** 41 artículos, 180 mil € al año; los que más pesan son Leite condensado, Bacalhau
     postas y Pimentão doce.

4. Opcional: **O que lhe posso vender a mais?**
   - **En pantalla:** 7 artículos de *Detergentes e higiene* y *Descartáveis*, unos 2051 € al mes con un
     52,2 % de markup. **Clic:** **Sim, cria a tarefa** → la tarea queda para hoy.

5. **Clic:** el enlace **Abrir a renovação do Cardex** que dejó el agente en el paso 2 (también vale
   **Renovação Cardex 2027 · Grupo Sabores do Tejo** en **Oportunidades abertas**, o la pestaña del
   navegador que abriste en la preparación).
   - **En pantalla (Oportunidade):**
     - **Processo comercial** en *Etapa 1 de 7 · Identificação*: Tipo, Origem, Cardex a renovar,
       Canal, Loja y **Decisor do cliente** (Marta Sousa) ya rellenos; anillo en *Faltam 1* (el resumen
       del agente).
     - En los detalles, todos los campos de la propuesta vienen rellenos: **Markup previsto** 26,1 %,
       **Desconto médio s/ PVP** 4,6 %, **Linhas abaixo do limiar** 8, la **Justificação da margem** y
       los **Pedidos do cliente** del email de Marta, **Resposta do cliente até** (hoy + 7 días) y
       **Motivo de perda** = Concorrente (el riesgo es la Makro).
     - **Saúde da renovação:** anillo con la puntuación sobre 100 y los factores que la bajan.
     - **Cardex a renovar** (Cardex 2026) y **Vigência proposta** (01/01/2027 – 31/12/2027).
     - **Próximos passos** (reunión de hoy) y **Linhas em risco pela subida de custo** (Artigo, Família,
       Preço Cardex, Custo atual, Markup, Preço mínimo, Preço objetivo).
     - **Versões da proposta:** *"Ainda sem proposta. Use o Agente Recheio para criar a proposta de
       renovação a partir do Cardex."*
   - **En pantalla, a la derecha:** franja **Cardex 180 mil €/ano** · **Em vermelho 8** · **Margem em
     risco 3684 €/ano**.
   - **Dices:** *"Esta oportunidad la abrió la alerta, no Rui. Y ya nos dice qué líneas pierden dinero con
     el coste de hoy."*
   - **Dices:** *"Cada etapa le dice al comercial qué tiene que tener antes de seguir, y por qué."*

6. **Clic:** agente, **Prepara a renovação**.
   - **En pantalla:** 8 líneas en rojo (2 por debajo del coste) y 2 en amarillo. **Cogumelos laminados
     Masterchef** cambió de código (RCH-53376 → RCH-1002649). Marta escribió el 22 nov pidiendo revisar
     **Bacalhau postas**, **Azeite Fio** y **Café em grão**. Reunión hoy a las 11:00. Fuentes: *Contract,
     Cost Book, Product Catalog, Email*…
   - **Clic:** **Sim, guarda o resumo** → el resumo queda en la oportunidad y el anillo del **Processo
     comercial** pasa a *Pronta para avançar*.

7. **Clic:** **Cria a proposta** → **Sim, cria a proposta**.
   - **En pantalla:** *"Criei a PRO-2026-0151 · Renovação Cardex 2027 · v1"*, el enlace **Abrir a
     proposta**, y el **Processo comercial** pasa a **Preparação da proposta** (refresca si no cambia). **Versões da
     proposta** muestra la v1.

*"Sin oportunidad no hay propuesta, y aquí ya existía: la abrió la alerta. El agente lee el Cardex, el
coste de hoy y el email de Marta, y monta la propuesta por Rui."*

**Si falla:** si el agente dice que la renovación ya tiene propuesta, la v1 ya existe (de un intento
anterior): ábrela desde **Versões da proposta**.

---

## Escena 3 · La propuesta: el Cardex con el coste de hoy (6 min)

**Objetivo:** el precio del año pasado, contrastado con el coste y el PVP de hoy, línea a línea.

1. **Clic:** **Abrir a proposta** en la respuesta del agente (o la v1 en **Versões da proposta**).
   - **En pantalla (Propuesta):** arriba los botones y el path de estado; en el centro la pestaña
     **Linhas** abierta.
   - **En pantalla, a la derecha:** franja **Margem · objetivo 22 % 20,7 %** · **Vermelho 8** ·
     **Aprovação Requer**.

2. **Clic:** quédate en **Linhas**.
   - **En pantalla:** el editor de líneas con las columnas en portugués: artículo, **Código SAP**,
     cantidad, **PVP**, **Preço Cardex**, **Custo**, **Desconto s/ PVP**, descuento, **Preço líquido**,
     **Markup**, **Semáforo** y **Total líquido**. Debajo, el **Quote Summary**: Subtotal, Discount,
     Grand Total y **Margem**, la misma cifra que la franja del agente.
   - **Clic** opcional: una línea en rojo → se abre el panel lateral con Família, los dos umbrales, el
     descuento máximo y el **Motivo** del alerta.
   - **Dices:** *"41 líneas, cada una con su precio del año pasado, su coste de hoy y su semáforo. Esto
     era vuestro simulador Pesquisa Artigo, pero para toda la propuesta a la vez."*

3. **Clic:** agente, **Como vai a margem?**
   - **En pantalla:** 41 líneas, 179 717,94 €, markup total del 26,1 %: 31 en verde, 2 en amarillo y 8
     en rojo. Las peores: **Leite condensado (−14,9 %)**, **Bacalhau postas (−0,3 %)** y **Pimentão doce
     (1,3 %)**.

4. **Clic:** **Substitui os descontinuados** → **Sim, troca**.
   - **En pantalla:** sale RCH-53376 y entra **RCH-1002649** al mismo precio (1,79 €, markup del 45,5 %).
   - **Dices:** *"Vuestra hoja de descatalogados, aplicada sola."*

5. **Clic:** **Adiciona os detergentes Masterchef** → **Sim, junta-os**.
   - **En pantalla:** 3 artículos más, +1346,52 €, markup del 43,2 %. Las líneas aparecen en **Linhas**
     y la **Margem** del Quote Summary cambia a la vez que la franja del agente.
   - **Dices:** *"Mirad abajo: cada cosa que hace el agente se ve en la margen de la propuesta al
     momento."*

6. Opcional: **Browse Catalogs** para enseñar el catálogo Recheio. Los artículos bloqueados o sin surtido
   en Lisboa no aparecen. Cierra sin añadir nada.

*"Rui no ha abierto la Bíblia ni ha cruzado ningún listado. El catálogo sabe qué se puede vender, qué
sustituye a qué y cuánto cuesta hoy cada artículo. Y el precio del año pasado ya no sirve: el sistema lo
dice antes que la cuenta de resultados."*

---

## Escena 4 · El precio lo pone la política (6 min) · Wow 1

**Objetivo:** la línea sin descuento que pierde dinero.

1. **Clic:** agente, **Que linhas estão abaixo do limiar?**
   - **En pantalla:** 10 líneas (8 en rojo, 2 en amarillo). El agente puede corregir 5 sin pasar del PVP
     de la tienda (+829 €). Leite condensado y Açúcar branco ya están al PVP: es un tema de Compras. No
     toca Bacalhau, Azeite y Café porque están en el pedido de Marta.
   - **Clic:** **Não**. **No pulses "Sim, corrige as 5"**: las cifras de las escenas 5 a 8 cuentan con
     que no se corrigen.
   - **Dices:** *"Podría corregirlo solo, pero eso lo decide Rui. Y fijaos en que respeta lo que pidió
     Marta: no sube lo que ella quiere negociar."*

2. **Clic:** pestaña **Margem e versões**.
   - **En pantalla (Margem da proposta):**
     - Chips **Versão 1**, **Válida até …** y el estado **Requer aprovação**.
     - Indicadores **Total sem IVA**, **Markup total** y **Linhas em vermelho**.
     - **Semáforo das linhas**, **Aprovação da Comercial**, **Semáforo por família** (*"Markup sobre custo
       e limiares da política de margem"*).
     - **Linhas com alerta** (Artigo, Preço Cardex, Preço líquido, Custo, Desconto, Markup, Motivo).
     - **Comparar versões** (de momento solo la v1) y **Decisões da Comercial** (vacío).

3. Señala el **Leite condensado** en **Linhas com alerta**: descuento 0, markup −14,9 %, con su motivo.

*"Fijaos en esta línea. Con una regla solo de descuento, nadie la habría revisado: no tiene descuento.
Pero perdéis dinero en cada caja. Como el coste está en el catálogo, el sistema la ha cazado."*

---

## Escena 5 · La aprobación de la Comercial (5 min)

**Objetivo:** Ana aprueba con todo el contexto, sin emails, y queda registrado.

1. **Clic:** agente, **Resumo para a Comercial**.
   - **En pantalla:** 44 líneas, 181 064,46 €, markup del 26,2 %, 8 líneas en rojo, cada una con su
     motivo. Botón **Sim, submete**.
2. **Clic:** **Sim, submete**.
   - **En pantalla:** *"Submetida à Comercial"*. La franja pasa a **Aprovação Pendente** y la
     oportunidad a **Em aprovação**.
   - Opcional, para enseñar la regla: en el path de la propuesta, **Presented** → **Mark as Current
     Status** → sale un error de validación: no se puede enviar sin aprobación.
   - **Dices:** *"Rui no puede saltarse la aprobación. Y Ana no recibe un email: recibe el resumen."*

3. Aprueba como Ana. Manuel es miembro de **A Comercial**, así que lo haces sin cambiar de sesión (Ana
   Ribeiro también puede, desde su usuario).
   - **Clic:** la campana de notificaciones (arriba a la derecha) → la solicitud de aprobación de la
     propuesta.
   - **En pantalla:** la pantalla **Avaliar pedido de aprovação** con el nombre de la propuesta, el
     cliente y los criterios; **Decisão** (**Aprovar** / **Rejeitar e devolver ao comercial**) y
     **Comentário para o comercial**.
   - **Clic:** **Aprovar**, escribe *"O volume do grupo compensa."* y termina el flujo.

4. **Clic:** vuelve a la propuesta y refresca (F5).
   - **En pantalla:** la franja del agente dice **Aprovação Aprovada**. En **Margem e versões**,
     **Aprovação da Comercial** dice *"Aprovada pela Comercial"* y **Decisões da Comercial** muestra
     **Aprovou** con el comentario.

*"Ana no ha tenido que buscar ningún email ni llamar a nadie. Ha visto qué líneas estaban en rojo y por
qué, ha decidido y queda registrado."*

**Si falla:** si no encuentras la notificación, el plan B es el paso `aprovar` de
`scripts/apex/ensaio_passo.apex` (ver `demo-build-recheio.md`); hazlo antes, fuera de la vista del público.

---

## Escena 6 · El documento con su marca (3 min)

**Objetivo:** la propuesta que recibe Marta, con la marca Recheio.

1. **Clic:** en la v1, botón **Create Proposal**.
   - **En pantalla:** la pantalla **Generate Document** con **Output Document Name** y la lista
     **Document Template**.
   - **Clic:** **Proposta_Recheio** → siguiente.
   - **En pantalla:** la pantalla de proceso (unos segundos) y después la vista previa del documento.
   - **Clic:** termina el flujo.
2. **Clic:** pestaña **Related** → **Files**: está el PDF *PRO-2026-0151 · Renovação Cardex 2027 · v1*.
   - Opcional: repite con **Proposta_Masterchef** para enseñar la otra marca.
3. **Clic:** en el path de la propuesta, **Presented** → **Mark as Current Status**.
   - **En pantalla:** la oportunidad pasa a **Proposta enviada**.

*"Vuestra propuesta actual son 4 columnas sin cliente ni vigencia. Esta lleva todo, con vuestra marca, y
queda registrado qué se envió y cuándo."*

---

## Escena 7 · Negociar: la versión 2 (4 min)

**Objetivo:** responder a Marta con una v2 sin tocar la v1.

1. **Clic:** pestaña del navegador de la oportunidad (o el enlace de la oportunidad en la propuesta).
   Agente: **O que pediu o cliente?**
   - **En pantalla:** Marta Sousa escribió el 22/11/2026 (*"Renovação do Cardex 2027 · pedido de revisão de
     preços"*) pidiendo revisar 3 artículos. Fuente: *Email*.
   - **Dices:** *"El email del cliente no se queda en el buzón de Rui."*

2. **Clic:** vuelve a la v1. Agente: **Responde ao pedido do cliente**.
   - **En pantalla:** dos tarjetas de opción, cada una con sus líneas (precio antes → después), lo que
     cuesta al año y su propio botón:
     - **Contraproposta**, con el sello **Recomendada**: baja hasta un 3 % solo donde hay margen; cuesta
       **63 € al año**. Botón **Sim, cria a v2**.
     - **Igualar a concorrência**: baja un 3 % en las tres; cuesta **388 € al año**. Botón **Criar com
       esta**.
3. **Clic:** **Sim, cria a v2** en la tarjeta de la Contraproposta.
   - **En pantalla:** *"Criei a PRO-2026-0151 · Renovação Cardex 2027 · v2"* con el enlace **Abrir a
     proposta**. La oportunidad pasa a **Em negociação** y la v1 queda intacta.
   - **Dices:** *"El agente compara lo que cuesta cada camino. Rui elige el que protege el margen."*

4. **Clic:** **Abrir a proposta** (la v2) → **Margem e versões** → **Comparar versões** → elige la v1.
   - **En pantalla:** la tabla de cambios (Artigo, Mudança, Qtd. …): baja el **Café em grão** de 12,10 €
     a 11,93 €.
5. **Clic:** agente de la v2, **Resumo para a Comercial**.
   - **En pantalla:** *"A v2 responde ao pedido de Marta de 22 nov: desce Café em grão (12,10 € → 11,93 €);
     mantém Azeite Fio e Bacalhau postas, sem margem para descer."* 44 líneas, 181 001,22 €, markup del
     26,1 %.
6. **Clic:** **Sim, submete**. Como sigue habiendo líneas en rojo, la v2 vuelve sola a aprobación.
   Apruébala como en la escena 5 (campana → **Aprovar**).

*"Cada ronda es una versión. Nadie sobrescribe nada y la Comercial ve exactamente qué ha cambiado."*

---

## Escena 8 · Contrato, firma y Cardex 2027 (8 min) · Wow 3

**Objetivo:** de la propuesta aprobada al contrato firmado y en vigor, sin teclear nada, y la Home lo
refleja.

1. **Clic:** en la v2 aprobada, en el agente de la propuesta, el paso recomendado **Cria o contrato**.
   - **En pantalla:** *"A PRO-2026-0151 · Renovação Cardex 2027 · v2 está aprovada pela Comercial. Crio o
     contrato Cardex com os 44 artigos aos preços da proposta…"*, los indicadores **Valor anual**,
     **Margem**, **Artigos** y **Cláusulas** (12) y el botón **Sim, cria o contrato**.
   - **Sin agente:** botón **Criar contrato** de la cabecera de la propuesta. Solo aparece cuando la
     propuesta está aprobada (o no necesita aprobación). Enseña lo que va al contrato: total, versión,
     margen y markup, artículos, vigencia, decisor y cláusulas.
2. **Clic:** **Sim, cria o contrato** (o **Criar contrato** en la ventana del botón).
   - **En pantalla:** *"Criei o Cardex 2027 · Grupo Sabores do Tejo, contrato n.º …"*, con los 44 artículos
     y el valor anual, la vigencia 01/01/2027 – 31/12/2027, las 12 cláusulas y el documento a generar. Debajo,
     **Abrir o contrato**.
   - **Dices:** *"Todos los campos del contrato salen de la propuesta y de la oportunidad: valor, margen,
     vigencia, decisor, condiciones de pago, quién aprobó y por qué."*
3. **Clic:** **Abrir o contrato** → página **Recheio · Cardex**, con el panel del contrato.
   - **En pantalla:** arriba, el path con el estado del contrato (**Draft** a **Activated**). En el panel,
     cuatro indicadores (**Valor anual**, **Margem**, **Poupança do cliente** y **Vigência**). La tarjeta
     **Documento do contrato** indica que se está generando y, a los 20 segundos más o menos, sale el aviso
     del documento y aparece **Enviar para assinatura** en la tarjeta **Assinatura DocuSign**.
   - **Clic** en cada indicador: abre el detalle (por familia, semáforo, mayores ahorros e hitos de la
     vigencia). **Esc** lo cierra.
   - **Artigos:** las 44 líneas con foto (se amplía al pasar el ratón), markup y semáforo. Filtra por
     familia o semáforo y ordena por columna.
   - **Cláusulas:** las de la biblioteca de cláusulas del CLM, por sección, con los valores de este
     contrato ya puestos (Cardex, rappel, plazos de pago, revisión de precios).
   - Opcional: en el componente del documento del contrato, **Associated Clauses** abre la lista de las
     12 cláusulas de la biblioteca asociadas al modelo del documento (1.1 Objeto e âmbito do Cardex … 4.3
     Lei aplicável e foro). Cada una sale con su categoría (*Recheio · Cardex e preços*…), su set,
     *Reviewed* = Yes y *Source of Clause* = Clause Library.
     - **Dices:** *"No es texto pegado: cada cláusula está ligada a la biblioteca de Salesforce. Si legal
       cambia una cláusula, sabemos qué contratos la llevan."*
   - **Documentos:** el contrato para el cliente en Word y PDF (clic para previsualizarlo) y, si la pides,
     la **Revisão interna** con costes y márgenes.
   - **Dices:** *"El documento que firma Marta lleva la marca Recheio, los precios y las cláusulas. No
     enseña costes ni márgenes: eso va en la revisión interna, que se queda en casa."*
4. **Clic:** **Enviar para assinatura** (tarjeta **Assinatura DocuSign**).
   - **En pantalla:** estado **Awaiting Signature** en el path y DocuSign **Enviado**, con el sobre y los dos
     firmantes: el decisor del cliente y Ana Ribeiro por Recheio. El panel se actualiza solo (*Ao vivo*).
   - Al minuto, aviso de que el cliente ha abierto el contrato (**Aberto pelo cliente**); al minuto
     siguiente, **Assinado**: el contrato pasa a **Signed** y **Activated**, y el estado SAP a **Pendente**.
   - **Dices** mientras esperas: *"Marta recibe el contrato por DocuSign y lo firma desde el móvil. En
     cuanto firma, el Cardex entra en vigor."* La firma está simulada en la org (no sale un sobre real):
     dilo si preguntan.
5. Sigue en el panel: el estado SAP pasa de **Pendente** a **Enviado** al cabo de un minuto y a
   **Confirmado** al cabo de otro. La integración también está simulada.
   - **Dices:** *"El Cardex firmado vuelve a SAP y al POS sin que nadie teclee un precio."*
6. **Clic:** el enlace de la cuenta → **Grupo Sabores do Tejo**.
   - **En pantalla:** en **Cardex vigente**, **Cardex 2027 · Grupo Sabores do Tejo**, 01/01/2027 –
     31/12/2027, **44 artigos**. La propuesta queda **Accepted** y la oportunidad **Adjudicada**.
7. **Clic:** pestaña **Home**.
   - **En pantalla:** el Grupo ya no está en **Cardex a expirar** y el **Funil de propostas** suma una
     adjudicada.
8. Opcional, precio de contrato en una propuesta nueva. No hay botón en pantalla para crearla: créala
   antes de este momento con el paso `preco` de `scripts/apex/ensaio_passo.apex` y abre la propuesta
   *Pedido extra · preço do Cardex 2027* de la renovación. Precios verificados en el ensayo:
   - Bacalhau postas a **46,96 €** (PVP 55,61 €).
   - Lombo de bovino 5+ Brasil a **31,90 €** (PVP 32,99 €).
   - Ovos classe L 15 dúzias a **34,60 €** (PVP 36,04 €).

*"Nadie ha vuelto a teclear un precio en SAP. El precio pactado ya forma parte del catálogo para este
cliente. Y dentro de once meses, Rui recibirá el mismo aviso con el que hemos empezado."*

**Si falla:**

- *"Ainda não posso criar o contrato"*: la v2 no está aprobada (repite la aprobación de la escena 7) o
  ya hay una versión más reciente. Si ya tiene contrato, el agente y el botón llevan a él.
- El documento tarda más de un minuto: refresca. El panel deja de consultar a los 8 minutos.
- **Plan B sin contrato CLM:** en la v2, path → **Presented** → **Accepted**. A los 15–20 segundos el
  proceso asíncrono crea y activa el Cardex 2027 con todos los campos, sin documento ni firma.

---

## Escena extra · Ana cambia el umbral (2 min) · Wow 2

Hazla **al final**, después de la escena 8. Si la haces antes, la v2 sale con una línea menos en rojo
que la indicada en el guion.

1. **Clic:** pestaña **Política de margem**.
   - **En pantalla:** *"Direção Comercial · Política de margem — Markup mínimo por família. Aplica-se de
     imediato às propostas abertas."*, la leyenda del semáforo, los botones de canal y la tabla
     (Família, **Objetivo (verde)**, **Limiar vermelho**, **Desconto máx.**, **Linhas abertas**,
     **Ativo**).
2. **Clic:** canal **Cash & Carry** → fila **Azeite** (Mercearia). Cambia **Objetivo** de 17 a **5** y
   **Limiar vermelho** de 14 a **3**.
3. **Clic:** **Gravar e recalcular propostas**.
4. **Clic:** abre la v1 → **Margem e versões**: Azeite Fio (markup 5,5 %) ya no está en rojo y **Linhas
   em vermelho** baja en uno.

*"Si mañana la dirección decide que el aceite tiene otro umbral, lo cambia Ana: es una regla del negocio,
no una fórmula escondida en un Excel. Y se aplica al momento a todas las propuestas abiertas."*

El reinicio devuelve el umbral a 17 % / 14 %.

---

## Escena 9 · Cierre (4 min)

Diapositivas con sus tres preguntas:

1. **Una sola fuente de verdad:** el catálogo se alimenta desde SAP (artículos, costes, PVP, promociones)
   y el Cardex aprobado vuelve a SAP y al POS.
2. **Concursos:** la lista del cliente se importa por CSV y cada línea se cruza con el catálogo. Hasta
   1.000 líneas por cotización (ampliable vía Soporte); los concursos de miles de artículos se parten por
   categoría.
3. **Cliente nuevo:** el Lead del formulario *"Torne-se cliente Recheio"* de su portal B2B Commerce sigue
   el mismo flujo, con validación de NIF y crédito antes del Cardex.

*"Ya tenéis Salesforce en vuestro portal, con vuestros productos. Esto no es empezar de cero: es darle a
ese catálogo la inteligencia de precios y de reglas para que vuestros comerciales vendan con él."*

---

## Después de la demo

**Clic:** pestaña **Preparar demo** → **Reiniciar demo** → **Sim, reiniciar**.

- Archiva el Cardex 2027 del ensayo (queda como *"Arquivo · …"*, sin insignia; un contrato activado no
  se puede borrar).
- Borra los PDF, las propuestas, y las tareas y oportunidades creadas por los agentes.
- Devuelve la renovación a **Identificação**, el Grupo al Cardex 2026, el azeite a 17/14 y pone la
  reunión con Marta en el día en que reinicias.

Comprueba que el chip vuelve a **Pronta para apresentar**.

---

## Versión corta (25 minutos)

| Escena | Qué haces |
|---|---|
| 1 | Pasos 1, 3, 4 y 5 |
| 2 | Pasos 1, 2, 5, 6 y 7 |
| 3 | Pasos 1, 3 y 4 |
| 4 | Completa (es el wow) |
| 5 | Completa |
| 6 | Solo **Create Proposal** y **Presented** |
| 7 | Sáltala y cuéntala: *"si Marta pide más, se crea una v2 y Ana ve qué cambió"* |
| 8 | **Criar contrato** en la v1 aprobada, **Enviar para assinatura** y enseña el panel mientras firma; termina en la cuenta y la Home |

---

## Chuleta para tener al lado

| # | Página | Pulsa | Confirma con |
|---|---|---|---|
| 1 | Home | Resume-me o dia | — |
| 2 | Home | Que Cardex expiram nos próximos 60 dias? | **Sim, abre as 2 renovações** |
| 3 | Home | Que clientes devo visitar esta semana? | **Sim, agenda as 3 visitas** |
| 4 | Home | Onde estou a perder margem? (opcional) | — |
| 5 | Cuenta | Resume-me este cliente | — |
| 6 | Cuenta | Como está o Cardex vigente? | — |
| 7 | Cuenta | O que lhe posso vender a mais? (opcional) | **Sim, cria a tarefa** |
| 8 | Oportunidad | Prepara a renovação | **Sim, guarda o resumo** |
| 9 | Oportunidad | Cria a proposta | **Sim, cria a proposta** |
| 10 | v1 | Como vai a margem? | — |
| 11 | v1 | Substitui os descontinuados | **Sim, troca** |
| 12 | v1 | Adiciona os detergentes Masterchef | **Sim, junta-os** |
| 13 | v1 | Que linhas estão abaixo do limiar? | **Não** (nunca "Sim, corrige as 5") |
| 14 | v1 | Pestaña Margem e versões | — |
| 15 | v1 | Resumo para a Comercial | **Sim, submete** |
| 16 | Campana | Avaliar pedido de aprovação | **Aprovar** + comentario |
| 17 | v1 | Create Proposal → Proposta_Recheio; path **Presented** | — |
| 18 | Oportunidad | O que pediu o cliente? | — |
| 19 | v1 | Responde ao pedido do cliente | **Sim, cria a v2** (tarjeta Contraproposta) |
| 20 | v2 | Margem e versões → Comparar versões (v1) | — |
| 21 | v2 | Resumo para a Comercial | **Sim, submete** → aprobar |
| 22 | v2 | Cria o contrato (o botón **Criar contrato**) | **Sim, cria o contrato** |
| 23 | Contrato | Indicadores, artículos, cláusulas, documento → **Enviar para assinatura** | — |
| 24 | Contrato → Cuenta → Home | Assinado, Activated, SAP Confirmado, Cardex 2027 | — |
| 25 | Política de margem | Azeite 5 / 3 | **Gravar e recalcular propostas** |

**Números que tienen que salir:** 7 · 5 · 24 mil € (Home) · 186 mil €, 18,2 %, 8 en rojo (cliente) ·
179 717,94 €, 26,1 % (v1) · Leite condensado −14,9 % · 181 064,46 € (resumen v1) · 63 € / 388 €
(opciones v2) · 181 001,22 € (resumen v2) · 44 artigos (Cardex 2027).

---

## Si algo falla en directo

| Síntoma | Qué hacer |
|---|---|
| El chip de Preparar demo está en rojo | **Reiniciar demo** → **Sim, reiniciar** → **Verificar de novo**. |
| El agente dice que la renovación ya tiene propuesta | La v1 ya existe: ábrela desde **Versões da proposta**. |
| *"Sem ação pendente"* | Repite la pregunta y pulsa el botón de esa respuesta. |
| El agente no responde | F5. Lo confirmado ya está guardado. |
| No puedo pasar a **Presented** | La propuesta no está aprobada: falta la escena 5. |
| No aparece el Cardex 2027 tras **Accepted** | Espera 20 segundos y refresca: lo crea un proceso asíncrono. |
| No aparece el botón **Criar contrato** | La propuesta no está aprobada. Si Ana acaba de aprobar, el estado llega unos 15 segundos después: refresca. |
| El contrato se queda en *"A gerar o documento…"* | Refresca al minuto. Si sigue igual, el botón **Gerar documento** del panel lo vuelve a pedir. |
| Las cifras no coinciden con el guion | Se corrigieron líneas o se cambió el umbral del azeite antes de tiempo. Sigue con la historia (los mensajes del agente son coherentes con los datos) y reinicia al acabar. |
| La reunión con Marta no es hoy | Has pasado de día desde el último reinicio: reinicia. |

## Lo que no he podido comprobar en pantalla

La política del Chrome corporativo bloquea las herramientas de desarrollo, así que he verificado la demo
con dos ensayos completos por API (datos, agentes, aprobaciones, PDF y Cardex, con las cifras de este
guion), 68 tests de Apex y 69 de Jest, pero **no visualmente**. Pruébalos una vez a mano antes de la demo:

1. **Aprobación:** dónde aparece la solicitud (campana o lista de aprobaciones) y la pantalla **Avaliar
   pedido de aprovação**.
2. **Create Proposal:** las pantallas del flujo (plantilla, proceso y vista previa).
3. **Path de la propuesta:** los botones **Presented** y **Accepted**.
4. **Propuesta a precio de contrato (escena 8):** no hay botón en pantalla; se crea con el script `preco`.
5. **Contrato (escena 8):** la ventana del botón **Criar contrato**, el paso **Cria o contrato** del agente
   y el panel del contrato (indicadores, zoom de las fotos, cláusulas y vista previa del PDF). La cadena
   completa (contrato, documento, firma, activación, SAP y cuenta) está verificada por API con una
   propuesta aprobada de 44 artículos y 181 064,46 €, y el panel, el botón y el agente con tests de Jest.
   El path del estado en **Recheio · Cardex** es el estándar, sin path configurado en Setup para Contract.
6. **Margem en el Quote Summary:** que aparece junto a Grand Total y que cambia tras cada acción del
   agente sin recargar. El valor del campo coincide con la franja (22,1 % en PRO-2026-0152, comprobado
   por API).
7. **Associated Clauses (escena 8):** las 12 cláusulas con categoría, set y *Clause Library*. Comprobado
   lanzando por API la misma consulta GraphQL que hace el componente del CLM sobre el modelo
   `Contrato_Cardex_Recheio`.
