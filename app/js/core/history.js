/* OzzySportsAnalysis — desfazer leve (UMD: navegador e Node): em vez de copiar a partida inteira a cada passo,
 * guarda só o que mudou. Listas de itens com "id" (lances, desenhos…) são comparadas item a item. */
(function (root, factory) {
  const m = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.history = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  function listOf(v) { // lista de itens com id próprio → {order, items}; outra coisa → null
    if (!Array.isArray(v)) return null;
    const items = new Map();
    for (const x of v) { if (!x || typeof x !== 'object' || typeof x.id !== 'string' || items.has(x.id)) return null; items.set(x.id, JSON.stringify(x)); }
    return { order: [...items.keys()], items };
  }
  /** retrato do objeto para comparar depois (vive só durante a alteração) */
  function snapshot(p) {
    const s = {};
    for (const k of Object.keys(p)) { if (p[k] === undefined) continue; const list = listOf(p[k]); s[k] = list ? { list } : { text: JSON.stringify(p[k]) }; }
    return s;
  }
  const full = e => !e ? undefined : e.text !== undefined ? e.text : '[' + e.list.order.map(id => e.list.items.get(id)).join(',') + ']';
  /** o que mudou entre dois retratos: {undo, redo}, cada um com {chave: {v} | {items, order?}} */
  function diff(a, b) {
    const undo = {}, redo = {};
    for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) {
      const x = a[k], y = b[k];
      if (x && y && x.list && y.list) {
        const u = {}, r = {}; let n = 0;
        for (const [id, t] of x.list.items) if (y.list.items.get(id) !== t) { u[id] = t; r[id] = y.list.items.get(id); n++; }
        for (const [id, t] of y.list.items) if (!x.list.items.has(id)) { r[id] = t; u[id] = undefined; n++; }
        const same = x.list.order.length === y.list.order.length && x.list.order.every((id, i) => id === y.list.order[i]);
        if (!n && same) continue;
        undo[k] = { items: u }; redo[k] = { items: r };
        if (!same) { undo[k].order = x.list.order; redo[k].order = y.list.order; }
      } else { const v = full(x), w = full(y); if (v !== w) { undo[k] = { v }; redo[k] = { v: w }; } }
    }
    return { undo, redo };
  }
  const isEmpty = d => !Object.keys(d.undo).length;
  /** aplica um lado da diferença ('undo' ou 'redo') no próprio objeto */
  function apply(p, d, side) {
    for (const [k, c] of Object.entries(d[side])) {
      if (!c.items) { if (c.v === undefined) delete p[k]; else p[k] = JSON.parse(c.v); continue; }
      const cur = new Map((p[k] || []).map(x => [x.id, x]));
      for (const [id, t] of Object.entries(c.items)) if (t === undefined) cur.delete(id); else cur.set(id, JSON.parse(t));
      p[k] = (c.order || [...cur.keys()]).map(id => cur.get(id)).filter(Boolean);
    }
  }
  const sizeOf = d => JSON.stringify(d).length;
  return { snapshot, diff, isEmpty, apply, sizeOf };
});
