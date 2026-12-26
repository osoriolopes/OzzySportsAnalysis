// Armazenamento dos dados do programa (JSON) com gravação atômica, cópia da versão anterior e recuperação.
// Sem dependência do Electron, para poder ser testado com "node --test".
const fs = require('fs');
const path = require('path');

function createStore(DATA) {
  const recovered = [];
  const safeName = name => String(name).split('/').map(p => p.replace(/[^\w.\-]/g, '_')).filter(p => p && p !== '..' && p !== '.');
  const file = name => path.join(DATA, safeName(name).join(path.sep) + '.json');
  const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));

  /** grava num temporário, confere, guarda a versão anterior (.bak) e só então troca */
  function writeAtomic(f, text) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, text, null, 'utf8'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    JSON.parse(fs.readFileSync(tmp, 'utf8'));
    if (fs.existsSync(f)) { try { fs.copyFileSync(f, f + '.bak'); } catch (err) { } }
    fs.renameSync(tmp, f);
  }

  /** lê: arquivo ausente = null; danificado = guarda uma cópia, usa a versão anterior; sem versão anterior = erro (nunca null) */
  function get(name) {
    const f = file(name);
    if (!fs.existsSync(f)) { try { return readJSON(f + '.bak'); } catch (err) { return null; } }
    try { return readJSON(f); } catch (err) {
      const keep = f.replace(/\.json$/, '') + '.danificado-' + Date.now();
      try { fs.copyFileSync(f, keep); } catch (e2) { }
      try { const d = readJSON(f + '.bak'); recovered.push(String(name)); writeAtomic(f, JSON.stringify(d)); return d; }
      catch (e3) { throw new Error('ARQUIVO_DANIFICADO: ' + name + ' (cópia do arquivo guardada em ' + keep + ')'); }
    }
  }
  /** gravação assíncrona (não trava menus nem o IPC do programa), em fila por arquivo */
  const fsp = fs.promises, queues = new Map();
  async function writeAtomicAsync(f, text) {
    await fsp.mkdir(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp', fh = await fsp.open(tmp, 'w');
    try { await fh.writeFile(text, 'utf8'); await fh.sync(); } finally { await fh.close(); }
    JSON.parse(await fsp.readFile(tmp, 'utf8')); // confere o que foi gravado antes de trocar
    try { await fsp.copyFile(f, f + '.bak'); } catch (err) { }
    await fsp.rename(tmp, f);
  }
  function set(name, obj) {
    const f = file(name), text = JSON.stringify(obj);
    const run = (queues.get(f) || Promise.resolve()).catch(() => { }).then(() => writeAtomicAsync(f, text));
    queues.set(f, run);
    run.finally(() => { if (queues.get(f) === run) queues.delete(f); }).catch(() => { });
    return run.then(() => true);
  }
  function del(name) { const f = file(name); for (const x of [f, f + '.bak']) { try { fs.unlinkSync(x); } catch (err) { } } return true; }
  function list(prefix) {
    const parts = safeName(prefix); if (!parts.length) return [];
    const isDir = String(prefix).endsWith('/');
    const sub = isDir ? parts : parts.slice(0, -1), start = isDir ? '' : parts[parts.length - 1];
    const dir = path.join(DATA, ...sub);
    if (!path.resolve(dir).startsWith(path.resolve(DATA))) return [];
    try { return fs.readdirSync(dir).filter(f => f.endsWith('.json') && f.startsWith(start)).map(f => sub.concat(f.slice(0, -5)).join('/')); } catch (err) { return []; }
  }
  return { get, set, del, list, recovered: () => recovered.splice(0), file };
}
module.exports = { createStore };
