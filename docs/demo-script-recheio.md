# Guion clic a clic · Demo Recheio con Revenue Cloud

Org `recheio`. El presentador hace de **Rui**, el comercial dueño de la cartera de 18 clientes. La sesión es
la de Manuel (administrador, locale `pt_PT`, zona `Europe/Lisbon`, EUR), que además es miembro de
"A Comercial" y puede aprobar sin cambiar de usuario. La interfaz de Salesforce está en inglés; las
etiquetas, los datos, los agentes y los documentos están en portugués.

Las cifras de este guion salen de los dos ensayos completos del 28/11/2026. Cambian con la fecha:
"vence em N dias" cuenta hasta el 31/12/2026, fin del Cardex 2026. La historia funciona mientras el
Cardex 2026 esté dentro de los 60 días de la alerta, es decir, **hasta el 31 de diciembre de 2026**. A
partir del 1 de enero de 2027 el Cardex ya ha vencido y hay que volver a sembrar las fechas (ver
`demo-build-recheio.md`).

## Antes de empezar (5 minutos)

1. App Launcher → **Recheio Comercial**.
2. Pestaña **Preparar demo**. Las seis comprobaciones tienen que estar en verde y el chip debe decir
   **Pronta para apresentar**. Si no:
   - pulsa **Reiniciar demo** → **Sim, reiniciar**;
   - espera a la lista **O que foi reposto** y comprueba que el chip cambia a verde.
3. Qué deja el reinicio:
   - La renovación del Grupo Sabores do Tejo en **Identificação**, sin propuestas, sin aprobación ni resumen.
   - El Grupo y sus 3 restaurantes con el **Cardex 2026** vigente. El Cardex 2027 de un ensayo anterior
     queda como "Arquivo · …", sin insignia.
   - El umbral del azeite (Cash & Carry) en **17 % / 14 %**.
   - Nada creado por los agentes. Las tareas y oportunidades con el marcador `[Agente Recheio]` se borran.
   - La agenda desplazada para que la **reunión con Marta Sousa sea hoy a las 11:00**.
4. Deja abiertas dos pestañas del navegador: la Home de **Recheio Comercial** y la oportunidad
   *Renovação Cardex 2027 · Grupo Sabores do Tejo* (el botón **Abrir a renovação** de Preparar demo lleva
   a ella).

> El agente es una simulación en LWC: muestra los pasos, las fuentes y el razonamiento, y las acciones
> que confirmas cambian datos reales en la org. Los prompts se pueden pulsar como sugerencias o
> escribir. "sim" confirma la acción pendiente.

---

## Escena 1 · La Home de Rui (4 min)

**Clics**

1. Pestaña **Home**: se ve el **Painel comercial** y, debajo, el **Agente do território**.
2. Señala la faja del agente: **Cardex a expirar: 7 · Visitas prioritárias: 5 · Margem em risco: 24 mil €/ano**.
3. En el Painel, cambia el filtro de **Cash & Carry** a **Masterchef** y vuelve.
4. Pulsa en el agente: **Resume-me o dia**.
   - Esperado: *"Hoje tens 3 compromissos: 09:00 Café Estrela de Alfragide, 11:00 Grupo Sabores do
     Tejo, Lda. e 16:00 Bistrô Jardim Novo."* La de las 11:00 es la importante: el Cardex vence en N días
     y la renovación aún no tiene propuesta.
5. **Que Cardex expiram nos próximos 60 dias?**
   - Esperado: 7 Cardex, 1,4 M€ de facturación anual. Restaurante Flor de Sal y Lar Residencial
     Bem-Estar no tienen renovación abierta.
   - Pulsa **Sim, abre as 2 renovações** → *"2 renovações criadas"*.
6. **Que clientes devo visitar esta semana?** → 5 visitas prioritarias. Pulsa **Sim, agenda as 3
   visitas** → quedan como tareas.
7. Opcional: **Onde estou a perder margem?** → 24 280 € al año en 5 sitios. La más urgente es la
   renovación del Grupo Sabores do Tejo: 8 artículos en rojo con el coste de hoy, 3684 € al año.

**Frase:** *"Antes de abrir nada, Rui ya sabe qué tiene que hacer hoy. Nadie le ha recordado el Cardex:
se lo dice el sistema, y el agente ya ha abierto las renovaciones que faltaban."*

## Escena 2 · El cliente y la renovación con el agente (5 min)

**Clics**

1. Desde el agente o el Painel, abre **Grupo Sabores do Tejo, Lda.** (página **Conta 360**).
2. Enseña la Conta 360: KPIs, gráfico de 12 meses, familias, Cardex vigente con cuenta atrás y los 3
   restaurantes.
3. Agente del cliente: **Resume-me este cliente**.
   - Esperado: 3 restaurantes (Belém, Cascais, Oeiras), 186 mil € en 12 meses (−4,0 %), markup del
     18,2 %, también compra en Makro. Cardex 2026 hasta el 31/12/2026: 8 artículos en rojo, 3684 € al año.
4. **Como está o Cardex vigente?** → 41 artículos, 180 mil € al año; los que más pesan son Leite
   condensado, Bacalhau postas y Pimentão doce.
5. Opcional: **O que lhe posso vender a mais?** → 7 artículos de Detergentes e higiene y Descartáveis,
   unos 2051 € al mes con un 52,2 % de markup. **Sim, cria a tarefa** crea la tarea de hoy.
6. Abre la renovación (enlace **Abrir a renovação do Cardex**). Página **Oportunidade**: path en
   **Identificação**, panel de salud de la renovación y agente.
7. Agente de la oportunidad: **Prepara a renovação**.
   - Esperado: 8 en rojo (2 por debajo del coste) y 2 en amarillo. Cogumelos laminados Masterchef cambió de
     código (RCH-53376 → RCH-1002649). Marta escribió el 22 nov pidiendo revisar el precio de Bacalhau
     postas, Azeite Fio y Café em grão. Reunión hoy a las 11:00.
   - Pulsa **Sim, guarda o resumo**.
8. **Cria a proposta** → **Sim, cria a proposta**.
   - Esperado: *"Criei a PRO-2026-0151 · Renovação Cardex 2027 · v1"*. La oportunidad pasa a la
     etapa de preparación de la propuesta.

**Frase:** *"Sin oportunidad no hay propuesta, y aquí la oportunidad ya existía: la abrió la alerta. El
agente lee el Cardex, el coste de hoy y el email de Marta, y monta la propuesta por Rui."*

## Escena 3 · La propuesta: el Cardex con el coste de hoy (6 min)

**Clics**

1. Abre **PRO-2026-0151 · v1** (enlace del agente o lista relacionada de Quotes).
2. Pestaña **Linhas**: line editor con las columnas en portugués (Código SAP, PVP, Preço Cardex, Custo,
   Desconto, Preço líquido, Markup, Semáforo y Total líquido).
3. Agente de la propuesta (lateral): **Como vai a margem?**
   - Esperado: 41 líneas, 179 717,94 €, markup total del 26,1 %, con 31 en verde, 2 en amarillo y 8 en rojo.
     Las peores son Leite condensado (−14,9 %), Bacalhau postas (−0,3 %) y Pimentão doce (1,3 %).
4. **Substitui os descontinuados** → **Sim, troca**. Sale RCH-53376 y entra RCH-1002649 al mismo
   precio (1,79 €, markup del 45,5 %).
5. **Adiciona os detergentes Masterchef** → **Sim, junta-os**: 3 artículos, +1346,52 €, markup del 43,2 %.
6. Opcional: **Browse Catalogs** para enseñar el catálogo Recheio (los artículos bloqueados o sin
   surtido en Lisboa no aparecen).

**Frase:** *"Rui no ha abierto la Bíblia. El catálogo sabe qué se puede vender, qué sustituye a qué y
cuánto cuesta hoy cada artículo. El precio del año pasado ya no sirve, y el sistema lo dice antes que
la cuenta de resultados."*

## Escena 4 · El precio lo pone la política (6 min)

**Clics**

1. Agente: **Que linhas estão abaixo do limiar?**
   - Esperado: 10 líneas, 8 en rojo y 2 en amarillo. El agente puede corregir 5 sin pasar del PVP de la
     tienda (+829 €).
   - Leite condensado y Açúcar branco ya están al PVP: es un tema para Compras.
   - No toca Bacalhau, Azeite y Café porque están en el pedido de Marta.
2. **No pulses "Sim, corrige as 5" en el guion base**: las cifras de las escenas 5 a 8 dan por hecho que
   no se corrigen.
3. Pestaña **Margem e versões** (`recheioPropostaMargem`): semáforo por familia y líneas en rojo con su
   motivo.
4. Señala el **Leite condensado**: sin descuento y con markup del −14,9 %. La regla de descuento no la habría
   cazado; la de margen sí.

**Frase:** *"Esta línea no tiene descuento, pero perdéis dinero en cada caja. Como el coste está en el
catálogo, el sistema la ha cazado."*

## Escena 5 · Aprobación de la Comercial (5 min)

**Clics**

1. Agente: **Resumo para a Comercial**.
   - Esperado: 44 líneas, 181 064,46 €, markup del 26,2 %, con 8 líneas en rojo, cada una con su motivo.
2. **Sim, submete** → *"Submetida à Comercial"*. La oportunidad pasa a **Em aprovação**. Si se
   intenta pasar la propuesta a Presented, la validation rule lo bloquea.
3. Aprobación: Manuel es miembro de **A Comercial**, así que aprueba sin cambiar de sesión. Ana Ribeiro
   también puede hacerlo desde su usuario.
   - Abre el work item de aprobación (notificación o lista relacionada de aprobaciones de la propuesta).
   - Pulsa **Approve** con un comentario, por ejemplo *"o volume compensa"*.
   - Esperado: la faja del agente muestra **Aprovação: Aprovada**.
4. Opcional, mejor al final de la demo: pestaña **Política de margem**, canal Cash & Carry, familia
   Mercearia → Azeite. Baja el objetivo a 5 y el umbral rojo a 3, y guarda. Azeite Fio (5,5 %) deja de
   estar en rojo en las propuestas abiertas. El reinicio lo devuelve a 17/14.
   - Si lo haces aquí, la v2 de la escena 7 sale con una línea menos en rojo que la indicada.

**Frase:** *"Ana no ha buscado ningún email. Y si mañana cambia el umbral del aceite, lo cambia ella: es
una regla del negocio, no una fórmula escondida en un Excel."*

## Escena 6 · El documento con su marca (3 min)

**Clics**

1. En la v1, acción **Create Proposal** → plantilla **Proposta_Recheio** → generar.
   - Esperado: PDF *PRO-2026-0151 · Renovação Cardex 2027 · v1* en Files de la propuesta.
   - Opcional: la misma propuesta con **Proposta_Masterchef**.
2. Path de la propuesta → **Presented** → marcar como etapa actual. La oportunidad pasa a **Proposta
   enviada**.

**Frase:** *"Vuestra propuesta actual son 4 columnas sin cliente ni vigencia. Esta lleva todo, con vuestra
marca, y queda registrado qué se envió y cuándo."*

## Escena 7 · Negociar: la versión 2 (4 min)

**Clics**

1. En la oportunidad, agente: **O que pediu o cliente?**
   - Esperado: Marta Sousa escribió el 22/11/2026 (*"Renovação do Cardex 2027 · pedido de revisão de
     preços"*) pidiendo revisar 3 artículos.
2. En la v1, agente: **Responde ao pedido do cliente**. Aparecen dos opciones:
   - **Contraproposta**: baja hasta un 3 % solo donde hay margen; cuesta 63 € al año.
   - **Igualar a concorrência**: baja un 3 % en las tres; cuesta 388 € al año.
3. Pulsa **Contraproposta** → *"Criei a PRO-2026-0151 · Renovação Cardex 2027 · v2"*. La v1 queda intacta.
4. Abre la v2 → pestaña **Margem e versões** → **Comparar versões** con la v1.
5. Agente de la v2: **Resumo para a Comercial**.
   - Esperado: *"A v2 responde ao pedido de Marta de 22 nov: desce Café em grão (12,10 € → 11,93 €);
     mantém Azeite Fio e Bacalhau postas, sem margem para descer."* 44 líneas, 181 001,22 €, markup del 26,1 %.
6. **Sim, submete**: como sigue habiendo líneas en rojo, la v2 vuelve sola a aprobación. Apruébala como
   en la escena 5.

**Frase:** *"Cada ronda es una versión. Nadie sobrescribe nada y la Comercial ve exactamente qué ha
cambiado."*

## Escena 8 · Adjudicar y activar el Cardex 2027 (5 min)

**Clics**

1. En la v2: **Create Proposal** (PDF), path **Presented** y después **Accepted**.
   - Esperado: la oportunidad pasa a **Adjudicada** (ganada).
2. Espera unos 15 o 20 segundos y abre el Grupo. En la Conta 360, el Cardex vigente es el **Cardex 2027 ·
   Grupo Sabores do Tejo**, del 01/01/2027 al 31/12/2027, con **44 precios de contrato**.
3. Abre el contrato (página **Recheio · Cardex**). El estado SAP pasa de **Pendente** a **Enviado** al
   cabo de 1 minuto, y a **Confirmado** al cabo de otro (simulado; dilo).
4. Vuelve a la **Home**: el Grupo ya no está en "Cardex a expirar" y el embudo suma una adjudicada.
5. Precio de contrato en una propuesta nueva:
   - Una propuesta nueva del Grupo con el Cardex vigente recibe el precio pactado.
   - Datos verificados en el ensayo: Bacalhau postas a 46,96 € (PVP 55,61 €), Lombo de bovino a
     31,90 € (PVP 32,99 €) y Ovos classe L a 34,60 € (PVP 36,04 €).
   - En pantalla no hay todavía un botón para crearla. Se crea con
     `scripts/apex/ensaio_passo.apex`, paso `preco` (ver `demo-build-recheio.md`), y se abre la propuesta
     *Pedido extra · preço do Cardex 2027* de la renovación.

**Frase:** *"Nadie ha vuelto a teclear un precio en SAP. El precio pactado ya forma parte de la política
para este cliente. Y dentro de once meses, Rui recibirá el mismo aviso con el que hemos empezado."*

## Después de la demo

Pestaña **Preparar demo** → **Reiniciar demo** → **Sim, reiniciar**. En un ensayo borra 1 Cardex de
ensayo (lo archiva), 4 documentos, 3 propuestas, 3 o 4 tareas del agente y 2 renovaciones del agente, y
repone la renovación y el Cardex del Grupo.

## Si algo falla en directo

| Síntoma | Qué hacer |
|---|---|
| El agente dice que la renovación ya tiene propuesta | Ya se creó la v1: ábrela desde el enlace del agente. |
| "Sem ação pendente" | Repite la pregunta y pulsa el botón de la respuesta. |
| No aparece el Cardex 2027 tras Accepted | Espera 20 segundos y refresca: lo crea un proceso asíncrono. |
| Presented bloqueado | La propuesta no está aprobada: falta el paso de aprobación. |
| Cifras distintas de las del guion | Corrige las líneas o cambia el umbral del azeite antes de tiempo. Reinicia y empieza de nuevo. |
