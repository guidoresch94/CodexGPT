# Mi Vida — app de gastos de Guido, contexto para Claude

App personal de Guido (Barcelona). **Solo dinero** desde el 24/12/2026: nada de hábitos, moto, ideas ni puntos (pedido expreso). [`docs/PRD.md`](docs/PRD.md) es el pedido original, más amplio; donde se contradigan, manda este archivo.

- Textos en **español rioplatense (voseo)**, moneda **EUR** con formato argentino (`€ 1.234,56`, ver `lib/format.ts`), fechas DD/MM/AAAA, semana empieza en **lunes**. Se dice "ahorro", nunca "hucha", y "tope", no "presupuesto".
- Guido usa solo el enlace del artefacto: todo cambio tiene que terminar ahí. No le pidas nada de npm ni GitHub.
- Estilo Apple/iOS: grises agrupados, colores del sistema (paletas de Tailwind sobrescritas en `index.css`), una portada de color pleno (`--field`; naranja si se pasó hoy, roja si se pasó del mes). Números y títulos en Bricolage Grotesque (`font-display`). Simple, visual e interactivo: **tres pantallas** (Hoy, Gastos, Plata) y todo lo demás en hojas; no agregar pantallas.
- Stack: Vite + React + TypeScript + Tailwind v4 + Dexie (IndexedDB) + vite-plugin-pwa. Gráficos en SVG/CSS propios.
- Registrar un gasto a mano: **< 5 segundos** desde el móvil.

## Flujo principal: Guido pasa el extracto en el chat
1. Leer los documentos actuales: colección `data/users/<uid>` del artefacto (`db_list`), y juntarlos en un JSON `{ "config": …, "tx-AAAA-MM": … }` **fuera del repo**. Si el extracto es PDF: `pdftotext -bbox` y `scripts/pdf-a-csv.py` (controla que los saldos cierren).
2. `npx tsx scripts/importar-extracto.ts <extracto.xlsx> <datos.json> <salida>`: lista lo nuevo, lo que ya estaba y los comercios dudosos. El solapamiento no importa: no duplica.
3. Decidir los dudosos (`decisiones.json`) con las reglas de Guido de abajo; lo que no se deduzca entra con la mejor sugerencia y `pending: true`, y Guido lo resuelve en Hoy → «Para revisar».
4. Subir los documentos cambiados (`db_write_files`, con `ifVersion`).
5. Analizar y escribir el informe en `data/users/<uid>/informes`: `{ items: Report[] }` (tipo en `src/types`), el más nuevo se ve en Hoy. Cifras calculadas con las reglas de abajo, 3 a 5 puntos y 1 a 3 acciones.
- Nunca commitear datos del banco. `dist-artifact/` está ignorado y sirve para los archivos a subir.

## Reglas de Guido para clasificar
- Mercadona, Carrefour, Too Good To Go, Bon Àrea… = Supermercado. Amazon, Wallapop, bazares, MediaMarkt = Casa (Amazon Prime = Suscripciones). Playtomic y pádel = Deporte.
- Bizums, enviados o recibidos = Restaurantes y Sociales, salvo que el concepto diga otra cosa. No desglosar más.
- Quantfury (y Binance) = inversión, no gasto. Alquiler: transferencia a principio de mes con el nombre del mes. Suministros: una transferencia al dueño («Gastos» + mes), se carga como total.
- Su trabajo le devuelve gastos adelantados (mismo origen que los `neutro` ya cargados): la transferencia va como `neutro` y los gastos que cubre con `shared.myShare: 0` (buscarlos: suelen ser días seguidos que suman exacto).

## Estructura
```
src/app/        App (barra, hojas apiladas), router en memoria, contexto de acciones (openTx, openCategory, openCargar, openAjustes)
src/db/         schema Dexie, seed (categorías de partida, migración), hooks (useData), cloud (sync), importTx, backup
src/lib/        dates, format (€), calc (hoy, mes, comercios, cuotas, plata), importer, treemap, xlsx, ai
src/components/ UI común: Card, Sheet, List, TxRow, NumPad, Pickers, Toast, CountUp
src/modules/    hoy (portada, revisar, topes), gastos, plata, hojas (TxForm, CategorySheet, CategoryEditor, Cargar, Ajustes)
```

## Reglas del dominio
- Gasto compartido: cuenta solo `shared.myShare`; `refund` resta (`net()` en `lib/calc.ts`).
- Tipos de movimiento: `gasto`, `ingreso`, `inversion` (sale del banco, suma a lo invertido) y `neutro` (no cuenta).
- Tipos de categoría: `fijo`, `variable` = día a día, `puntual` = casa y viajes. Solo el día a día cuenta para el límite (`settings.dayLimit`).
- «Hoy podés gastar» (`todayView`): (lo que queda del límite + lo gastado hoy) / días que faltan contando hoy, menos lo gastado hoy.
- Saldo del banco: `settings.balances` (cierre de cada día según el extracto). No se calcula sumando movimientos.
- Subcategorías suman en su categoría raíz.
- Los datos van por detrás de hoy: «Hoy» usa la fecha real y avisa si faltan días; Gastos usa `data.until` (último movimiento).
- Importar (`lib/importer.ts`): reglas aprendidas (`settings.merchantRules`, clave = `merchantKey`) > diccionario > pistas. Duplicados por fecha + importe + primeros 25 caracteres del concepto, contando repeticiones (BBVA agrega la ciudad a los pagos recientes y después la quita).
- IA (`lib/ai.ts`, capacidad `sample`): en «Cargar», si lo pegado no son filas del banco. Fuera de Claude se oculta.

## Artefacto y nube
- `npm run build:artifact` → `dist-artifact/mi-vida.html`, se sube como `index.html` del artefacto existente (mismo enlace).
- Documentos por usuario: `config`, `tx-AAAA-MM`, `informes` (solo lectura para la app). `archivo` y `hl-*` guardan lo que salió de la app (hábitos, metas, ideas): no se usan ni se borran.
- Si la nube no se puede leer, la app no arranca con datos vacíos: podría pisar los buenos.
- El visor bloquea confirm/alert, `<a download>` y a veces el selector de archivos: en la app la vía para importar es **pegar** filas de Excel.

## Comandos
- `npm run dev` · `npm run build` · `npm run typecheck` · `npm run build:artifact`
