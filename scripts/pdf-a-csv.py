"""Pasa el PDF de movimientos del BBVA a un CSV que entiende importar-extracto.ts, y controla los saldos.

    pdftotext -bbox extracto.pdf extracto.html
    python3 -I scripts/pdf-a-csv.py extracto.html extracto.csv

Corta si algún renglón no cierra con el saldo del anterior: así se sabe que no se perdió nada.
Los archivos con datos del banco van siempre fuera del repo.
"""
import csv
import html
import re
import sys

WORD = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="[\d.]+" yMax="[\d.]+">(.*?)</word>')


def num(s):
    return float(s.replace('.', '').replace(',', '.')) if ',' in s else float(s)


def lines(text):
    """Renglones: palabras a la misma altura, de izquierda a derecha."""
    for page in text.split('<page ')[1:]:
        rows = {}
        for x, y, t in WORD.findall(page):
            y = float(y)
            key = next((k for k in rows if abs(k - y) < 2.5), y)
            rows.setdefault(key, []).append((float(x), html.unescape(t)))
        for y in sorted(rows):
            yield sorted(rows[y])


def main(src, dst):
    rows = list(lines(open(src, encoding='utf8').read()))
    header = next(r for r in rows if any(t == 'Concepto' for _, t in r))
    split = next(x for x, t in header if t == 'Movimiento') - 1
    out = []
    for r in rows:
        t = [w for _, w in r]
        eur = [i for i, w in enumerate(t) if w == 'EUR']
        if len(eur) != 2 or not re.match(r'\d\d/\d\d/\d{4}$', t[0]):
            continue
        mid = r[2:eur[0] - 1]
        concept = ' '.join(w for x, w in mid if x < split)
        detail = ' '.join(w for x, w in mid if x >= split)
        out.append((t[0], t[1], concept, detail, num(t[eur[0] - 1]), num(t[eur[1] - 1])))
    # Del más nuevo al más viejo: saldo anterior + importe = saldo
    bad = [(a, b) for a, b in zip(out, out[1:]) if abs(b[5] + a[4] - a[5]) > 0.005]
    if bad or not out:
        sys.exit(f'No cierran {len(bad)} saldos de {len(out)} movimientos. Primero: {bad[:1]}')
    with open(dst, 'w', newline='', encoding='utf8') as f:
        w = csv.writer(f, delimiter=';')
        w.writerow(['Fecha valor', 'Fecha', 'Concepto', 'Movimiento', 'Importe', 'Divisa', 'Disponible'])
        for a in out:
            w.writerow([*a[:4], f'{a[4]:.2f}'.replace('.', ','), 'EUR', f'{a[5]:.2f}'.replace('.', ',')])
    print(f'{len(out)} movimientos, saldo final {out[0][5]:.2f}, saldos sin saltos')


main(*sys.argv[1:3])
