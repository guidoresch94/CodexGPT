# Mi Vida — app de gastos de Guido, contexto para Claude

App personal de Guido (Barcelona). **Solo dinero** desde el 24/12/2026: nada de hábitos, moto, ideas ni puntos (pedido expreso). [`docs/PRD.md`](docs/PRD.md) es el pedido original, más amplio; donde se contradigan, manda este archivo.

- Textos en **español rioplatense (voseo)**, moneda **EUR** con formato argentino (`€ 1.234,56`, ver `lib/format.ts`), fechas DD/MM/AAAA, semana empieza en **lunes**. Se dice "ahorro", nunca "hucha", y "tope", no "presupuesto".
- Guido usa solo el enlace del artefacto: todo cambio tiene que terminar ahí. No le pidas nada de npm ni GitHub.
- Estilo Apple/iOS: grises agrupados, colores del sistema (paletas de Tailwind sobrescritas en `index.css`), una portada de color pleno (`--field`, roja si se pasó del tope). Simple, visual e interactivo.
- Stack: Vite + React + TypeScript + Tailwind v4 + Dexie (IndexedDB) + vite-plugin-pwa. Gráficos en SVG/CSS propios.
- Registrar un gasto a mano: **< 5 segundos** desde el móvil.

## Flujo principal: Guido pasa el extracto en el chat
1. Leer los documentos actuales: colección `data/users/<uid>` del artefacto (`db_list`), y juntarlos en un JSON `{ "config": …, "tx-AAAA-MM": … }` **fuera del repo**.
2. `npx tsx scripts/importar-extracto.ts <extracto.xlsx> <datos.json> <salida>`: lista lo nuevo, lo que ya estaba y los comercios dudosos. El solapamiento no importa: no duplica.
3. Decidir los dudosos (`decisiones.json`), preguntar solo lo que no se deduzca y volver a correrlo.
4. Subir los documentos cambiados (`db_write_files`, con `ifVersion`).
5. Analizar y escribir el informe en `data/users/<uid>/informes`: `{ items: Report[] }` (tipo en `src/types`), el más nuevo se ve en Inicio. Cifras calculadas con las reglas de abajo, 3 a 5 puntos y 1 a 3 acciones.
- Nunca commitear datos del banco. `dist-artifact/` está ignorado y sirve para los archivos a subir.

## Estructura
```
src/app/        App, router en memoria, contexto de acciones (openTx, openCategory)
src/db/         schema Dexie, seed (categorías de partida), hooks (useData), cloud (sync), importTx, backup
src/lib/        dates, format (€), calc (mes, proyección, comercios, cuotas, ahorros), importer, xlsx, ai
src/components/ UI común: Card, Sheet, List, MonthSwitcher, NumPad, Pickers, Toast, CountUp
src/modules/    inicio, finanzas (movimientos, importar, IA, categorías, ficha), analisis, metas (topes + ahorros), ajustes
```

## Reglas del dominio
- Gasto compartido: cuenta solo `shared.myShare`; `refund` resta (`net()` en `lib/calc.ts`).
- Gasto con `fundId` = pagado desde un ahorro: NO cuenta en el mes ni en los topes, resta del ahorro. `transferencia` + `fundId` = aporte.
- Subcategorías suman en su categoría raíz.
- Los datos van por detrás de hoy: todo se calcula contra `data.until` (último movimiento), no contra `today()`.
- Proyección (`monthView`): variable del día a día extrapolado, sin gastos sueltos de más de € 100; un fijo aún no cobrado se espera por lo del mes anterior.
- Importar (`lib/importer.ts`): reglas aprendidas (`settings.merchantRules`, clave = `merchantKey`) > diccionario > pistas. Duplicados por fecha + importe + primeros 25 caracteres del concepto, contando repeticiones (BBVA agrega la ciudad a los pagos recientes y después la quita).
- IA (`lib/ai.ts`, capacidad `sample`): «Cargar con IA» y «Clasificar con IA». Fuera de Claude se oculta.

## Artefacto y nube
- `npm run build:artifact` → `dist-artifact/mi-vida.html`, se sube como `index.html` del artefacto existente (mismo enlace).
- Documentos por usuario: `config`, `tx-AAAA-MM`, `informes` (solo lectura para la app). `archivo` y `hl-*` guardan lo que salió de la app (hábitos, metas, ideas): no se usan ni se borran.
- Si la nube no se puede leer, la app no arranca con datos vacíos: podría pisar los buenos.
- El visor bloquea confirm/alert, `<a download>` y a veces el selector de archivos: en la app la vía para importar es **pegar** filas de Excel.

## Comandos
- `npm run dev` · `npm run build` · `npm run typecheck` · `npm run build:artifact`
