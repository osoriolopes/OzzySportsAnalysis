const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../app/js/core/history.js');
const clone = o => JSON.parse(JSON.stringify(o));
const proj = n => ({ id: 'p', title: 'x', homeScore: 0, periods: [{ name: '1', start: 0 }], subs: [], drawings: [], boards: [{ id: 'b', img: 'data:image/png;base64,' + 'A'.repeat(300000) }],
  instances: Array.from({ length: n }, (_, k) => ({ id: 'i' + k, code: 'Passe', start: k, end: k + 5, labels: [{ group: 'R', text: 'Certo' }], note: 'nota ' + k })) });
/** aplica fn e devolve a diferença */
const step = (p, fn) => { const a = H.snapshot(p); fn(p); return H.diff(a, H.snapshot(p)); };

test('desfaz e refaz: novo, alterado, excluído, ordem e campos simples', () => {
  const p = proj(5), s0 = clone(p), st = [], states = [clone(p)];
  for (const fn of [p => p.instances.push({ id: 'n', code: 'Gol' }), p => { p.instances[1].labels.push({ text: 'x' }); p.homeScore = 1; }, p => p.instances.splice(2, 2), p => p.instances.reverse(), p => { p.attack = { home: 'left' }; }, p => { delete p.attack; p.instances = []; }, p => p.drawings.push({ id: 'd' })]) { st.push(step(p, fn)); states.push(clone(p)); }
  for (let k = st.length - 1; k >= 0; k--) { H.apply(p, st[k], 'undo'); assert.deepEqual(p, states[k]); }
  assert.deepEqual(p, s0);
  for (let k = 0; k < st.length; k++) { H.apply(p, st[k], 'redo'); assert.deepEqual(p, states[k + 1]); }
});
test('guarda só o que mudou, não a partida inteira', () => {
  const p = proj(2000), d = step(p, p => { p.instances[7].note = 'outra'; });
  assert.ok(H.sizeOf(d) < 2000, 'tamanho ' + H.sizeOf(d));
  assert.ok(JSON.stringify(p).length > 400000);
});
test('o que mudou fora dos passos (posição do cronômetro) não volta atrás', () => {
  const p = proj(3), d = step(p, p => { p.title = 'novo'; }); p.clockPos = 99; H.apply(p, d, 'undo');
  assert.equal(p.title, 'x'); assert.equal(p.clockPos, 99);
});
test('nada mudou: diferença vazia; ids repetidos não quebram', () => {
  const p = proj(3); assert.equal(H.isEmpty(step(p, () => { })), true);
  p.instances.push(clone(p.instances[0])); const s = clone(p), d = step(p, p => { p.instances[0].code = 'z'; }); H.apply(p, d, 'undo'); assert.deepEqual(p, s);
});
