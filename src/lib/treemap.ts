export interface Tile<T> {
  item: T
  x: number
  y: number
  w: number
  h: number
}

/** Mosaico «squarified»: reparte un rectángulo en piezas proporcionales lo más cuadradas posible. `items` viene de mayor a menor. */
export function treemap<T>(items: { item: T; v: number }[], W: number, H: number): Tile<T>[] {
  const total = items.reduce((s, i) => s + i.v, 0)
  if (total <= 0) return []
  const list = items.map((i) => ({ item: i.item, a: (i.v / total) * W * H }))
  const out: Tile<T>[] = []
  let x = 0
  let y = 0
  let w = W
  let h = H
  const worst = (row: { a: number }[], side: number) => {
    const s = row.reduce((n, r) => n + r.a, 0)
    return Math.max(...row.map((r) => Math.max((side * side * r.a) / (s * s), (s * s) / (side * side * r.a))))
  }
  while (list.length) {
    const side = Math.min(w, h)
    const row = [list.shift()!]
    while (list.length && worst([...row, list[0]], side) <= worst(row, side)) row.push(list.shift()!)
    const thick = row.reduce((n, r) => n + r.a, 0) / side
    let p = 0
    for (const r of row) {
      const len = r.a / thick
      out.push(w >= h ? { item: r.item, x, y: y + p, w: thick, h: len } : { item: r.item, x: x + p, y, w: len, h: thick })
      p += len
    }
    if (w >= h) {
      x += thick
      w -= thick
    } else {
      y += thick
      h -= thick
    }
  }
  return out
}
