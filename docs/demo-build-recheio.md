# Guía de construcción · Demo Recheio

Cómo está construida la demo en la org `recheio` y cómo reconstruirla o mantenerla. El guion de la
presentación está en [`demo-script-recheio.md`](demo-script-recheio.md).

## Dónde vive

- **Proyecto privado:** `Demos/Recheio/recheio-demo` (este repo, rama `main`, API 68.0). Ningún dato de
  Recheio va al repo público `rlm-base-dev`. Ese repo solo aporta la base de Revenue Cloud de la org
  (procedimientos, DocGen, `RLM_DocumentGenerationCreate`, `RLM_Quote_Doc_Gen_wAttachments`, etc.).
- **Org:** alias `sf` `recheio` (TSO). La interfaz está en inglés. El usuario de demo (Manuel, admin)
  usa locale `pt_PT`, zona `Europe/Lisbon` y EUR.
- **App:** **Recheio Comercial** (`Recheio_Comercial`), con sus propias asignaciones de páginas. No se
  toca `RLM_Revenue_Cloud` ni la app `Recheio` previa del usuario.

| Carpeta | Contenido |
|---|---|
| `force-app/main/default` | Objetos y campos `Recheio_*`, record types, layouts, flows, Apex, LWC, flexipages, app, pestañas, plantillas DocGen, ODT y permission sets `Recheio_Demo` y `Recheio_Aprovador` |
| `org-config` | Tabla de decisión `RCH_ProductDisqualification`, expression set `RCH_Qualificacao` y settings de Product Discovery |
| `data/sfdmu/*` | Planes SFDMU v5 (Upsert): `recheio-pcm`, `recheio-pricing`, `recheio-pricing-loja`, `recheio-politica`, `recheio-qualificacao`, `recheio-demo-data` |
| `data/search_index/recheio.json` | Campos del índice de búsqueda del catálogo |
| `documentos` | DOCX de las plantillas y logo Masterchef |
| `scripts/*.py` | Generadores: la metadata, los CSV y las semillas salen de aquí, no se editan a mano |
| `scripts/apex` | Semillas, pruebas de puerta, reinicio y pasos del ensayo |
| `scripts/dev` | Harness del agente, captura de contextos para Jest, resumen de deploys y ensayo completo |

## Requisitos

- `sf` CLI con el plugin SFDMU **5.6.4 o superior** (`sf sfdmu run`).
- Python 3 con `python-docx` y `Pillow` (documentos e imágenes).
- Node 20+ para Jest y el harness del agente. `npm install` en la raíz y en `scripts/dev`.
- La org con la base de Revenue Cloud de Foundations ya preparada (`rlm-base-dev`).

## Orden de construcción

Cada fase tiene su commit (`git log --oneline`). Para reconstruir en una org nueva, este es el orden.

1. **Modelo de datos (F1).** `python3 scripts/gerar_metadata.py` genera los campos, objetos, record types,
   el proceso de ventas, los layouts, el path y el permission set. Despliega `force-app` y asigna
   `Recheio_Demo` al usuario de demo.
   - `GUIA_ETAPAS` define, por etapa, los campos clave y la guía del path estándar. Ese path queda de
     respaldo: la página de la oportunidad usa `recheioCaminhoVenda`.
   - Los layouts solo se regeneran si existe `/tmp/rch_retr` (un retrieve previo). Si no, edita a mano
     `Opportunity-Recheio Proposta Comercial` y deja `LAYOUTS` igual.
2. **Catálogo (F2).** `scripts/catalogo.py` es la fuente única de artículos: coste y PVP de los Excel del
   cliente cuando existen y valores coherentes cuando no. Pasos:
   - `python3 scripts/imagens.py` crea los static resources `Recheio_img_<sap>`;
   - `python3 scripts/gerar_catalogo.py` genera los CSV;
   - `sf sfdmu run --sourceusername csvfile --targetusername recheio --path data/sfdmu/recheio-pcm`;
   - repite con `recheio-pricing` y `recheio-pricing-loja`;
   - `scripts/apex/ligar_substitutos.apex` liga RCH-53376 → RCH-1002649;
   - reconstruye el índice de búsqueda con los campos de `data/search_index/recheio.json`.
3. **Política de margen (F3).**
   - `python3 scripts/gerar_politica.py` y el plan `recheio-politica` cargan los umbrales
     `Recheio_Limiar_Margem__c`.
   - El procedimiento de precios pone PVP, coste y precio líquido.
   - El trigger de línea y `RecheioMargemService` calculan el markup sobre coste, el descuento sobre el
     PVP, el precio Cardex y el semáforo.
   - Al cambiar un umbral, el trigger de `Recheio_Limiar_Margem__c` recalcula las propuestas abiertas.
4. **Cualificación (F4).** Despliega `org-config` (tabla de decisión y expression set) y carga
   `recheio-qualificacao`. Refresca las tablas de cualificación y espera a que salgan *Fresh* antes de
   repreciar.
5. **Datos de demo (F5).**
   - `python3 scripts/gerar_dados_demo.py` y el plan `recheio-demo-data` cargan las cuentas, contactos,
     ventas mensuales y oportunidades.
   - Las semillas Apex van en este orden: `semente_cardex_2026_proposta.apex`,
     `semente_cardex_2026_contrato.apex` (Cardex 2026 con `ContractItemPrice`, activado, fin el
     31/12/2026) y `semente_atividades.apex` (generada por `gerar_atividades.py`).
6. **Aprobación (F6).** Flows `Recheio_Aprovacao_Proposta`, `Recheio_Avaliar_Proposta`,
   `Recheio_Dados_Aprovacao`, `Recheio_Sincronizar_Etapa` y `Recheio_Submeter_Comercial`, el grupo
   `A_Comercial`, la quick action y la validation rule. `semente_ana_ribeiro.apex` crea a Ana y la añade
   al grupo con el admin.
7. **Documentos (F7).** `python3 scripts/gerar_documentos.py` genera los DOCX, los ODT
   `RecheioPropostaExtract`/`RecheioPropostaTransform` y los `DocumentTemplate` `Proposta_Recheio` y
   `Proposta_Masterchef`. Se lanzan con la acción **Create Proposal** del Quote.
8. **Cardex (F8).**
   - El flow `Recheio_Gerar_Cardex`, al pasar a Accepted, encola `RecheioCardexService`. Si la propuesta
     aún no tiene contrato, lo crea con `RecheioContratoService.criarRascunho` (vigencia de la propuesta,
     `ContractItemPrice` con el precio neto y todos los campos `Recheio_*`) y lo activa. Si ya lo tiene
     (camino del CLM, fase 11), no hace nada.
   - Después, la simulación SAP: Pendente → Enviado → Confirmado, con 1 minuto entre pasos.
   - `Recheio_Alerta_Renovacao` (programado) y `Recheio_Criar_Renovacao` crean la alerta y la
     renovación.
9. **LWC (F9), agentes (F10) y páginas (F11).** `python3 scripts/gerar_paginas.py` genera las flexipages,
   las pestañas `Recheio_Politica_Margem` y `Recheio_Preparar_Demo` y la app. Despliega `force-app` y
   vuelve a ejecutar `gerar_metadata.py` si cambian las clases o pestañas del permission set.
   - Cada página lleva su propio agente, con el modo fijo. En el App Builder aparecen como
     **Recheio · Agente do território** (Home), **Recheio · Agente do cliente** (Account),
     **Recheio · Agente da oportunidade** (Opportunity) y **Recheio · Agente da proposta** (Quote).
   - Los cuatro envuelven `recheioAgente`, que ya no se ofrece en el App Builder.
   - El **Quote Summary** de la propuesta muestra Subtotal, Discount, Grand Total y **Margem**
     (`Quote.Recheio_Margem__c`, `RODAPE_RESUMO` en `gerar_paginas.py`). Es la misma cifra que la
     faixa del agente y se mueve con cada acción, porque el agente notifica la Quote al terminar.
   - Fuera de la app, la Quote abre `RLM_Quote_Record_Page` (la de la base, app **Vendas**), que no
     está en este repo. Ahí se añadieron directamente en la org el agente de la proposta y el mismo
     rodapé, con `footerFields` en `runtime_revenue_foundation:transactionSummary`. Si se redespliega
     la base de Revenue Cloud, hay que volver a añadirlos: recuperar la página, insertar la propiedad
     y desplegar con `--metadata-dir`.
   - En la Home, el agente del territorio no va aparte: `recheioPainelComercial` lo lleva embebido
     como ficha arriba a la derecha del bloque verde (`disposicao="ficha"`).
   - En la oportunidad, la cabecera lleva `recheioCaminhoVenda` (**Recheio · Processo comercial**) en
     lugar del path estándar (`caminho_proprio` en `gerar_paginas.py`).
     - Las etapas, campos, ayudas, criterios, indicadores y pedidos al agente están en
       `recheioCaminhoVenda/etapas.js`.
     - Los indicadores de margen salen de la última versión de la propuesta, vía
       `RecheioOportunidadeController.obter`.
     - Campos que añade a la oportunidad: `Recheio_Decisor__c`, `Recheio_Justificacao_Margem__c`,
       `Recheio_Resposta_Ate__c` y `Recheio_Pedidos_Cliente__c`. El reinicio los rellena (ver
       [Reinicio de la demo](#reinicio-de-la-demo)).
10. **Reinicio (F12).** `RecheioReiniciarDemo` (Apex), el LWC `recheioReiniciarDemo` y la página
    **Preparar demo**.
11. **Contrato CLM (F13).** De la propuesta aprobada al contrato firmado, con Salesforce Contracts.
    - **Campos y layout.** `gerar_metadata.py` genera los 40 campos `Contract.Recheio_*`, el layout
      `Contract-Recheio Contrato` del record type `ContractLifecycleManagement` y los permisos de
      `Recheio_Demo`.
    - **Biblioteca de cláusulas y modelos.** `python3 scripts/gerar_contrato.py` genera las 4 categorías
      `Recheio_*` (`clauseCatgConfigurations`), los ODT `RecheioContratoExtract`/`RecheioContratoTransform`,
      los DOCX `documentos/Contrato_Cardex_Recheio.docx` (cliente) y `Contrato_Cardex_Interno.docx`
      (revisión interna con costes y márgenes) y sus `DocumentTemplate`. El orden en la org:
      1. despliega las categorías;
      2. `python3 scripts/semear_clausulas.py recheio` crea los sets, las 12 cláusulas en `pt_BR`, sus
         tokens y la activación (idempotente, por REST);
      3. despliega los ODT, los `DocumentTemplate` y el flow `Recheio_Documento_Contrato`;
      4. `python3 scripts/semear_clausulas.py recheio --ativar-modelos` activa la última versión de los
         dos modelos.
    - **Servicio.** `RecheioContratoService` crea el contrato (`createContract` + `ContractItemPrice`
      con la vigencia de la propuesta), rellena los campos con la propuesta, la oportunidad, la cuenta y
      la aprobación, guarda las cláusulas resueltas (`RecheioClausulasContrato`) y encola el documento.
      Al crearse la versión del documento del cliente, el trigger `RecheioVersaoDocumento` asocia las 12
      cláusulas de la biblioteca (`DocumentAuthoredContent`) al modelo `Contrato_Cardex_Recheio` de esa
      versión, que es lo que lista **Associated Clauses**, y a la propia versión, con el texto resuelto
      para el contrato. El reinicio también sincroniza el modelo. A mano, en Apex anónimo (idempotente):
      `RecheioClausulasContrato.associarAoModelo()`.
      La firma DocuSign y el envío a SAP avanzan con queueables de 1 minuto: Enviado → Aberto pelo
      cliente → Assinado → Activated, y después SAP Pendente → Enviado → Confirmado.
    - **Interfaz.** Quick action `Quote.Recheio_Criar_Contrato` con el LWC `recheioCriarContrato` (solo
      visible con la propuesta aprobada o sin aprobación requerida), el panel `recheioContrato360` en la
      página `Recheio_Contrato` (**Recheio · Cardex**, con el path estándar del estado del contrato; el panel
      no repite el ciclo y lleva **Enviar para assinatura** en su tarjeta de DocuSign) y la intención
      **Cria o contrato** del agente de la
      propuesta (acción `criarContrato` de `RecheioAgenteController`). `gerar_paginas.py` genera las
      páginas con la regla de visibilidad del botón.

Comandos útiles (desde la raíz del proyecto):

```bash
D=force-app/main/default
sf project deploy start -o recheio -d $D/classes/X.cls --json 2>/dev/null > /tmp/dep.json; python3 scripts/dev/resumo_deploy.py
sf apex run test -o recheio -n XTest --wait 15 --json 2>/dev/null > /tmp/tst.json; python3 scripts/dev/resumo_deploy.py /tmp/tst.json
node node_modules/@salesforce/sfdx-lwc-jest/bin/sfdx-lwc-jest
```

`npx` no funciona en esta ruta porque contiene `:`: hay que llamar a Jest por su ruta completa.

## Reinicio de la demo

- **Botón:** pestaña **Preparar demo** → **Reiniciar demo**.
- **Script:** `sf apex run -o recheio -f scripts/apex/reiniciar_demo.apex` (imprime `PASSO`, `VERIFICA` y
  `PRONTA`).

Qué hace `RecheioReiniciarDemo.reiniciar()`:

1. Localiza el Grupo, el **Cardex 2026** y la renovación por su nombre. Si falta alguno, avisa.
2. Cancela las aprobaciones en curso de las propuestas de la renovación y de las renovaciones creadas
   por el agente.
3. Borra los PDF y DOCX de esas propuestas y los documentos de sus contratos: la revisión interna,
   ligada al contrato, y el Word y el PDF del cliente. Estos dos están ligados a la
   `ContractDocumentVersion` y solo se pueden borrar borrando la versión, que se los lleva.
4. **Borra o archiva** los contratos de ensayo (`Cardex 2027…`, o los que salieron de esas propuestas).
   - Los que no están activados (borrador, a la espera de firma, firmados) se borran. Si la plataforma
     rechaza borrar alguno, se archiva como los activados.
   - Los activados se renombran a "Arquivo · …", sin insignia, renovación ni importes. Un contrato
     activado no se puede borrar ni cambiar de estado, y sus `ContractItemPrice` tampoco se pueden
     borrar.
   - Sus precios dejan de aplicarse porque las propuestas solo usan contratos a través de
     `PricingContractId`, que sale del Cardex vigente de la cuenta.
   - Después borra las propuestas, y las tareas y oportunidades con el marcador `[Agente Recheio]` en la
     descripción.
5. Repone el umbral del azeite (`RCH-LIM-CC-MER-AZEITE`) a 17 / 14 / 10.
6. Devuelve la renovación a **Identificação**: 186 400 €, cierre a hoy + 22 días, sin aprobación ni
   resumen del agente. Los datos comerciales quedan siempre rellenos:
   - **Decisor do cliente:** Marta Sousa.
   - **Markup previsto**, **Desconto médio s/ PVP** y **Linhas abaixo do limiar:** el Cardex 2026 con el
     coste de hoy, ponderado por volumen (`RecheioOportunidadeController.obter`: `markupCardex`,
     `descontoCardex`, `linhasVermelho`). En la org salen 26,1 %, 4,6 % y 8.
   - **Justificação da margem** y **Pedidos do cliente:** el email de Marta del 22/11 (Bacalhau postas,
     Azeite Fio y Café em grão frente a la Makro).
   - **Resposta do cliente até:** hoy + 7 días. **Motivo de perda:** Concorrente (el riesgo es la Makro).
7. Vuelve a ligar el Grupo y sus restaurantes al Cardex 2026 y asocia las cláusulas de la biblioteca al
   modelo del contrato (`RecheioClausulasContrato.associarAoModelo`).
8. Desplaza la agenda: calcula los días entre la reunión "Reunião de renovação do Cardex 2027 · Marta
   Sousa" y hoy, y mueve con ese desfase los eventos y tareas de las cuentas `Recheio_Cliente`, las fechas
   de visita y compra de las cuentas y los cierres de las oportunidades abiertas.
9. Devuelve las seis comprobaciones que muestra la página.

Límites:

- **Las fechas del Cardex no se mueven.** El Cardex 2026 termina el 31/12/2026, y la historia de la alerta
  necesita que falten 60 días o menos. Para presentar en 2027 hay que volver a sembrar los contratos con
  otras fechas (`gerar_sementes.py`) y regenerar las actividades.
- Cada ensayo deja un contrato "Arquivo · Cardex 2027 · …" con sus precios. No molesta, pero se acumulan.
- `semente_atividades.apex` recrea las actividades con fechas absolutas (reunión el 28/11/2026). Si se
  vuelve a ejecutar, pulsa después **Reiniciar demo** para traer la reunión a hoy.

## Ensayo sin interfaz

La política corporativa de Chrome bloquea DevTools (*"DevTools remote debugging is disallowed by the
system admin"*), así que no se puede automatizar el navegador (`scripts/dev/captura.mjs` no funciona en
este equipo). La verificación se hace con tres piezas:

- **Harness del agente:** `node scripts/dev/ensaio_agente.mjs <modo> <recordId|-> <passo>...`.
  - Ejecuta el motor real del LWC con el contexto de la org y llama a `RecheioAgenteController` como lo
    haría la interfaz.
  - `!` confirma la acción pendiente y `!<clave>` elige una opción (por ejemplo `!proteger` en la v2).
  - El último registro creado de cada tipo queda en `/tmp/rch_ultimo.json`.
  - `RCH_TZ` cambia la zona horaria (por omisión, `Europe/Lisbon`).
- **Pasos fuera del agente:** `scripts/apex/ensaio_passo.apex` con `__PASSO__` y `__QUOTE__`
  sustituidos. Los pasos son `aprovar`, `pdf` (vía `RLM_DocumentGenerationCreate`, como Create Proposal),
  `apresentar`, `aceitar` (plan B sin CLM), `contrato` (campos, precios, cláusulas y documento del
  contrato que crea el agente), `assinar` (envío a DocuSign), `cardex` y `preco` (propuesta nueva con el
  Cardex vigente).
- **Ensayo completo:** `bash scripts/dev/ensaio_completo.sh [org]`. Encadena el reinicio, las escenas 1 a
  8 (en la 8, **Cria o contrato** en el agente de la v2, documento y firma), las comprobaciones y el
  reinicio final, y deja el registro en `/tmp/rch_ensaio_*.log`. Tarda unos 4 minutos más que antes por
  las esperas del documento y de la firma.

Para crear la propuesta con precio de contrato de la escena 8 en directo, con el id de la v2 aceptada:

```bash
sed -e "s/__PASSO__/preco/" -e "s/__QUOTE__/<id da v2>/" scripts/apex/ensaio_passo.apex > /tmp/rch_passo.apex
sf apex run -o recheio -f /tmp/rch_passo.apex
```

### Resultado de los dos ensayos (28/11/2026)

Cadena: alerta → renovación con el precio del Cardex → líneas en rojo → aprobación → PDF → v2 → nueva
aprobación → aceptación → Cardex 2027 → precio de contrato en una propuesta nueva → reinicio. Los dos
dieron las mismas cifras:

- v1 con 44 líneas, 181 064,46 € y 8 en rojo, aprobada.
- v2 con 181 001,22 €; Café em grão baja de 12,10 € a 11,93 €.
- Cardex 2027 activado con 44 precios.
- 3 de 3 líneas de la propuesta nueva al precio de contrato.
- PDF de la v1 y de la v2.
- Reinicio con las 6 comprobaciones en verde.

Tests: 47 Apex de Recheio y 14 Jest en verde.

### Ensayo con el contrato CLM (10/12/2026)

Misma cadena, con la escena 8 por el agente: **Cria o contrato** en la v2, documento, envío a DocuSign,
firma, activación y precio de contrato en una propuesta nueva. 0 fallos.

- Contrato con 43 precios, 179 936,88 €, margen 22,0 %, vigencia 01/01/2027 – 31/12/2027, decisora Marta
  Sousa, condiciones de pago y cláusulas. Documento generado en menos de 40 segundos.
- Firma: Awaiting Signature → Assinado y Activated en unos 2 minutos; SAP Pendente.
- 3 de 3 líneas de la propuesta nueva al precio del Cardex 2027.
- Reinicio con las 6 comprobaciones en verde.

El ensayo no sigue al pie de la letra la escena 4 del guion: usa equivalentes y artículos que suben la
margen en lugar de los detergentes. Por eso sus cifras no son las del guion.

Tests: 68 Apex de Recheio y 69 Jest en verde.

## Lecciones (gotchas)

- **Apex no distingue mayúsculas:** una variable local `arquivo` tapaba la constante `ARQUIVO` y el
  nombre salía "()Cardex…". No reutilices nombres entre constantes y variables.
- En `Event`/`Task`, actualiza con registros nuevos (`new Event(Id = …, …)`) y no con los consultados: si
  la consulta filtra por `Account.…`, el update falla con *fields being inaccessible*.
- `ContractItemPrice.Item` es polimórfico: consulta `ItemId` y luego `Product2`.
- `DocumentGenerationProcess` exige `TokenData`. Usa `RLM_DocumentGenerationCreate`, que lo resuelve a
  partir del ODT de la plantilla.
- `reviewApprovalWorkItem`: el id va como `String` y la decisión es `Approve`, con mayúscula.
- La aprobación no mueve la etapa: deja `Recheio_Estado_Aprovacao__c = Aprovada`. **Presented** da
  "Proposta enviada" y **Accepted** da "Adjudicada".
- Las horas del agente usan la zona horaria del usuario de Salesforce (`@salesforce/i18n/timeZone`), no
  la del navegador.
- Jest: `c/recheioEstilos` necesita `moduleNameMapper` (ver `jest.config.js`) y los wires de Apex,
  mocks explícitos con `createApexTestWireAdapter`.
- **CLM: los tokens de cláusula `{{CL_...}}` no se resuelven** en la generación en servidor con Data
  Mapper: salen vacíos. Las cláusulas van resueltas en `Contract.Recheio_Clausulas__c` (HTML) y el modelo
  las imprime con `{{RTB_Clausulas}}`, en un párrafo propio. Evita `<ul>`/`<li>` en ese HTML.
- **CLM: la generación en servidor tampoco asocia las cláusulas** al documento, y la lista
  **Associated Clauses** sale vacía. Es el componente `runtime_industries_clm:documentAssociatedClauseListView`,
  abierto desde el componente de documento del contrato.
  - Si la versión se creó con `CreationProcessType` Generate, Checkout o CreateContract, la lista lee las
    cláusulas del **modelo** de la versión (`DocumentTemplateId`), no las de la versión.
  - Consulta: `DocumentAuthoredContent` con `ReferenceObjectId` = el modelo y
    `ContentType != DocumentAuthoredSection`.
  - Cada registro lleva `StandardContentObjectId` = la `DocumentClause`, `ContentType =
    StandardDocumentClause` y `ContentGenerationSource = StandardContent` (columna *Source of Clause* =
    Clause Library).
  - El nombre, el contenido, el set y la categoría (`DocumentClauseSet.CategoryReference`) salen de la
    cláusula.
  - Cada versión del modelo es un `DocumentTemplate` distinto: `associarAoModelo()` los sincroniza
    todos.
  - El reinicio borra las asociaciones de las versiones del documento, pero no las del modelo.
- **`DocumentTemplate`:** cada deploy crea una versión nueva **inactiva**. Para editar una activa, primero
  `IsActive=false` y `Status=Draft`; para activarla, `IsActive=true` y `Status=Active`
  (`semear_clausulas.py --ativar-modelos`).
- **Cláusulas por REST, no por Apex anónimo:** el DML de `DocumentClauseContentToken` en Apex graba, pero
  devuelve `UNKNOWN_EXCEPTION`, y la activación falla en la misma transacción que los tokens.
- **Estados del contrato:** cada estado del CLM tiene su propia categoría (`AwaitingSignature`,
  `Signed`…). Solo **Activated** impide borrar.
- **Documentos del CLM:** un fichero ligado a una `ContractDocumentVersion` no se borra suelto (*"is
  associated with the following contract document version content documents"*). Hay que borrar la
  versión, también en un contrato activado.
- **Visibilidad de acciones dinámicas en la flexipage:** la regla va dentro de `valueListItems`, junto al
  `<value>` de la acción (`regra()` en `gerar_paginas.py`).
- **Límite de SOQL del agente:** cada lectura del contexto de la propuesta hace unas 16–18 consultas. El
  bloqueo del contrato se calcula con los datos ya leídos (`RecheioContratoService.bloqueio(q, …)`), no
  con `bloqueio(Id)`. Los tests que encadenan varias acciones necesitan `Test.startTest()` entre medias.
