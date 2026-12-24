// Empaqueta dist-artifact/ en un único HTML para publicarlo como artefacto de Claude.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const dir = 'dist-artifact/assets'
const files = readdirSync(dir)
const css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n')
const js = files
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
  .join('\n')
  .replace(/<\/script/gi, '<\\/script')

const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mi Vida</title>
<meta name="claude:search" content="App personal de gastos: extractos del banco, análisis por categoría y comercio, límite diario, topes, saldo e inversiones">
<meta name="theme-color" content="#f2f2f7">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${js}</script>
</body>
</html>
`
writeFileSync('dist-artifact/mi-vida.html', html)
console.log(`dist-artifact/mi-vida.html · ${(html.length / 1024).toFixed(0)} KB`)
