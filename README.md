# Mi Vida

App personal de gastos: importa los extractos del banco, los clasifica y muestra en qué se va la plata, con topes por categoría y ahorros.

- **Inicio**: el mes contra el anterior, proyección, categorías y calendario de gasto.
- **Movimientos**: buscar, filtrar, corregir (una corrección se aplica a todo el comercio), importar y exportar a Excel.
- **Análisis**: mes a mes, pagos chicos, comercios, días de la semana y cuotas que se repiten.
- **Metas**: topes por categoría con simulador de recortes, y ahorros con fecha.

```bash
npm install
npm run dev             # http://localhost:5173
npm run build:artifact  # dist-artifact/mi-vida.html, para el artefacto de Claude
```

Contexto y reglas en [CLAUDE.md](CLAUDE.md).
