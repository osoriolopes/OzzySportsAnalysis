/* OzzySportsAnalysis — indicadores personalizados (equivalente simples ao scripting do Sportscode)
 * Exemplos:
 *   COUNT(code = "Passe progressivo")
 *   COUNT(code = "Finalização" AND label = "No gol") / COUNT(code = "Finalização") * 100
 *   DUR(code = "Posse Casa")      XG(team = casa)      COUNT(player = 9 AND NOT label = "Errado")
 * Campos: code, label, player (autor: nome ou número), receiver (receptor), participant (autor ou receptor),
 *         team (casa/visitante), period (1, 2…), note, timeline
 * Operadores: =  !=  ~ (contém);  AND  OR  NOT ;  + - * / e parênteses. Divisão por zero dá 0.
 */
(function (root, factory) {
  const ops = typeof module !== 'undefined' && module.exports ? require('./ops.js') : root.Ozzy.ops;
  const m = factory(ops);
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.formula = m; }
})(typeof self !== 'undefined' ? self : this, function (ops) {
  function tokenize(src) {
    const toks = []; let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1, s = '';
        while (j < src.length && src[j] !== c) s += src[j++];
        if (j >= src.length) throw new Error('Texto sem aspas de fechamento');
        toks.push({ t: 'str', v: s }); i = j + 1; continue;
      }
      if (/[0-9.]/.test(c)) { let j = i; while (j < src.length && /[0-9.,]/.test(src[j])) j++; toks.push({ t: 'num', v: parseFloat(src.slice(i, j).replace(',', '.')) }); i = j; continue; }
      if (src.startsWith('!=', i)) { toks.push({ t: 'op', v: '!=' }); i += 2; continue; }
      if ('=~+-*/()'.indexOf(c) >= 0) { toks.push({ t: 'op', v: c }); i++; continue; }
      if (/[A-Za-zÀ-ÿ_]/.test(c)) { let j = i; while (j < src.length && /[A-Za-zÀ-ÿ0-9_ºª]/.test(src[j])) j++; toks.push({ t: 'id', v: src.slice(i, j) }); i = j; continue; }
      throw new Error('Caractere inesperado: ' + c);
    }
    return toks;
  }

  const FIELDS = { code: 'code', codigo: 'code', 'código': 'code', label: 'label', player: 'player', jogador: 'player', receiver: 'receiver', receptor: 'receiver', participant: 'participant', participante: 'participant', team: 'team', equipe: 'team', period: 'period', periodo: 'period', 'período': 'period', note: 'note', nota: 'note', timeline: 'timeline' };
  const FUNCS = ['COUNT', 'DUR', 'XG', 'AVGDUR'];

  function compile(src) {
    const toks = tokenize(src); let p = 0;
    const peek = () => toks[p], next = () => toks[p++];
    const isKw = (tok, kw) => tok && tok.t === 'id' && tok.v.toUpperCase() === kw;
    const expectOp = v => { const t = next(); if (!t || t.t !== 'op' || t.v !== v) throw new Error('Esperava "' + v + '"'); };

    function expr() {
      let node = term();
      while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) { const o = next().v; node = { k: 'bin', o, a: node, b: term() }; }
      return node;
    }
    function term() {
      let node = unary();
      while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) { const o = next().v; node = { k: 'bin', o, a: node, b: unary() }; }
      return node;
    }
    function unary() {
      if (peek() && peek().t === 'op' && peek().v === '-') { next(); return { k: 'neg', a: unary() }; }
      return primary();
    }
    function primary() {
      const t = next();
      if (!t) throw new Error('Fórmula incompleta');
      if (t.t === 'num') return { k: 'num', v: t.v };
      if (t.t === 'op' && t.v === '(') { const e = expr(); expectOp(')'); return e; }
      if (t.t === 'id' && FUNCS.indexOf(t.v.toUpperCase()) >= 0) {
        expectOp('(');
        let c = null;
        if (!(peek() && peek().t === 'op' && peek().v === ')')) c = cond();
        expectOp(')');
        return { k: 'fn', f: t.v.toUpperCase(), c };
      }
      throw new Error('Não entendi "' + t.v + '"');
    }
    function cond() {
      let n = andc();
      while (isKw(peek(), 'OR') || isKw(peek(), 'OU')) { next(); n = { k: 'or', a: n, b: andc() }; }
      return n;
    }
    function andc() {
      let n = notc();
      while (isKw(peek(), 'AND') || isKw(peek(), 'E')) { next(); n = { k: 'and', a: n, b: notc() }; }
      return n;
    }
    function notc() {
      if (isKw(peek(), 'NOT') || isKw(peek(), 'NAO') || isKw(peek(), 'NÃO')) { next(); return { k: 'not', a: notc() }; }
      return catom();
    }
    function catom() {
      const t = next();
      if (!t) throw new Error('Condição incompleta');
      if (t.t === 'op' && t.v === '(') { const c = cond(); expectOp(')'); return c; }
      if (t.t !== 'id' || !FIELDS[t.v.toLowerCase()]) throw new Error('Campo desconhecido: ' + t.v + ' (use code, label, player, receiver, participant, team, period, note)');
      const field = FIELDS[t.v.toLowerCase()];
      const o = next();
      if (!o || o.t !== 'op' || ['=', '!=', '~'].indexOf(o.v) < 0) throw new Error('Esperava =, != ou ~ depois de ' + t.v);
      const v = next();
      if (!v || ['str', 'num', 'id'].indexOf(v.t) < 0) throw new Error('Falta o valor de ' + t.v);
      return { k: 'cmp', field, o: o.v, v: String(v.v) };
    }
    const ast = expr();
    if (p < toks.length) throw new Error('Sobrou algo no fim da fórmula: ' + toks[p].v);
    return ast;
  }

  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

  function matchCmp(inst, c, ctx) {
    const want = norm(c.v);
    let vals;
    switch (c.field) {
      case 'code': vals = [inst.code]; break;
      case 'label': vals = (inst.labels || []).map(l => l.text).concat((inst.labels || []).map(l => (l.group || '') + '|' + l.text)); break;
      case 'note': vals = [inst.note]; break;
      case 'timeline': vals = [inst.timeline, ctx.timelineName ? ctx.timelineName(inst.timeline) : '']; break;
      case 'team': {
        const t = inst.team || '';
        vals = [t, t === 'home' ? 'casa' : t === 'away' ? 'visitante' : '', t === 'home' ? 'mandante' : ''];
        break;
      }
      case 'player': case 'receiver': case 'participant': {
        vals = [];
        const ids = c.field === 'player' ? [inst.player] : c.field === 'receiver' ? [inst.player2] : [inst.player, inst.player2];
        for (const id of ids) {
          if (!id) continue;
          vals.push(id);
          const pl = ctx.player ? ctx.player(id) : null;
          if (pl) { vals.push(pl.name, String(pl.number)); }
        }
        break;
      }
      case 'period': {
        const i = ops.periodIndex(ops.moment(inst), ctx.periods || []);
        vals = [String(i + 1), i >= 0 && ctx.periods ? ctx.periods[i].name : ''];
        break;
      }
    }
    vals = vals.map(norm);
    let hit;
    if (c.o === '~') hit = vals.some(v => v.indexOf(want) >= 0);
    else hit = vals.some(v => v === want);
    return c.o === '!=' ? !hit : hit;
  }
  function test(inst, c, ctx) {
    if (!c) return true;
    switch (c.k) {
      case 'and': return test(inst, c.a, ctx) && test(inst, c.b, ctx);
      case 'or': return test(inst, c.a, ctx) || test(inst, c.b, ctx);
      case 'not': return !test(inst, c.a, ctx);
      case 'cmp': return matchCmp(inst, c, ctx);
    }
    return false;
  }
  function run(node, instances, ctx) {
    switch (node.k) {
      case 'num': return node.v;
      case 'neg': return -run(node.a, instances, ctx);
      case 'bin': {
        const a = run(node.a, instances, ctx), b = run(node.b, instances, ctx);
        if (node.o === '+') return a + b; if (node.o === '-') return a - b; if (node.o === '*') return a * b;
        return b === 0 ? 0 : a / b;
      }
      case 'fn': {
        const sel = instances.filter(i => test(i, node.c, ctx));
        if (node.f === 'COUNT') return sel.length;
        if (node.f === 'DUR') return sel.reduce((s, i) => s + (i.end - i.start), 0);
        if (node.f === 'AVGDUR') return sel.length ? sel.reduce((s, i) => s + (i.end - i.start), 0) / sel.length : 0;
        if (node.f === 'XG') return ops.shotGroups(sel, ctx.isGoal, null, ctx.geom).reduce((s, g) => s + g.xg, 0); // o mesmo chute (Finalização + Gol) conta uma vez
      }
    }
    return 0;
  }
  /** avalia uma fórmula; lança Error com mensagem em português se a fórmula for inválida */
  function evalFormula(src, instances, ctx) {
    const v = run(compile(src), instances || [], ctx || {});
    return Math.round(v * 10000) / 10000;
  }
  /** filtro de instâncias a partir de uma condição (para "ver vídeos" de um indicador) */
  function selectWhere(condSrc, instances, ctx) {
    const ast = compile('COUNT(' + condSrc + ')');
    return instances.filter(i => test(i, ast.c, ctx || {}));
  }
  /** instâncias que alimentam o primeiro COUNT/DUR/XG da fórmula */
  function sourceInstances(src, instances, ctx) {
    const ast = compile(src);
    let fn = null;
    (function walk(n) { if (!n || fn) return; if (n.k === 'fn') { fn = n; return; } walk(n.a); walk(n.b); })(ast);
    return fn ? instances.filter(i => test(i, fn.c, ctx || {})) : [];
  }
  return { tokenize, compile, evalFormula, selectWhere, sourceInstances };
});
