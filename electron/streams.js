// Gravação em partes (captura ao vivo e exportação de vídeo): assíncrona, em ordem, sem travar a janela.
// Regras: o que já foi gravado nunca é apagado por causa de um erro; um arquivo que já existia nunca se perde.
// Sem dependência do Electron, para poder ser testado com "node --test".
const fs = require('fs');
const path = require('path');

/** erro do sistema -> frase que diz ao usuário o que fazer */
function friendlyError(err, file) {
  const name = '"' + path.basename(String(file || '')) + '"', c = err && err.code;
  if (c === 'EBUSY' || c === 'EPERM' || c === 'EACCES') return new Error(name + ' está aberto em outro programa (feche-o e tente de novo) ou a pasta não dá permissão para gravar.');
  if (c === 'ENOSPC') return new Error('O disco está cheio. Libere espaço ou grave em outro lugar.');
  return err;
}

/** bytes livres no disco da pasta (sobe até a primeira pasta que existe); null se o sistema não informar */
async function freeSpace(dir) {
  let d = path.resolve(String(dir));
  for (;;) {
    try { const s = await fs.promises.statfs(d); return s.bavail * s.bsize; } catch (err) { }
    const up = path.dirname(d); if (up === d) return null; d = up;
  }
}

/** pasta de um tipo de lance dentro da pasta escolhida: o nome vira um nome válido no Windows e nunca sai de root */
function subfolder(root, name) {
  let n = String(name == null ? '' : name).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 78).replace(/[. ]+$/, '');
  if (!n || /^\.+$/.test(n)) n = 'Outros';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n += '_'; // nomes reservados do Windows
  return path.join(root, n);
}

function createStreams(fsp) {
  const open_ = (fsp || fs.promises).open, streams = new Map(); let sid = 0;
  const numbered = (file, n) => { const e = path.extname(file); return n < 2 ? file : file.slice(0, file.length - e.length) + ' (' + n + ')' + e; };
  async function openUnique(file) {
    for (let n = 1; ; n++) {
      const f = numbered(file, n);
      try { return { file: f, fh: await open_(f, 'wx') }; } catch (err) { if (err.code !== 'EEXIST' || n > 9999) throw err; }
    }
  }

  /** unique: nome repetido vira "nome (2).mp4". Sem unique, um arquivo existente só é substituído no fim, em close. */
  async function open(file, opts) {
    let target = null, o;
    if (!(opts && opts.unique) && fs.existsSync(file)) { target = file; o = await openUnique(file + '.parcial'); }
    else o = await openUnique(file);
    const id = ++sid;
    streams.set(id, { file: o.file, target, fh: o.fh, chain: Promise.resolve(), bytes: 0, error: null });
    return id;
  }
  /** pos: regrava num ponto já escrito (cabeçalho do vídeo); sem pos, acrescenta no fim */
  function write(id, bytes, pos) {
    const s = streams.get(id); if (!s) return Promise.reject(new Error('Gravação encerrada'));
    const buf = Buffer.from(bytes);
    const job = s.chain.then(async () => {
      if (s.error) throw s.error; // depois de uma falha nada mais entra: um buraco no meio estragaria o vídeo
      const append = pos == null, at = append ? s.bytes : pos;
      try { for (let n = 0; n < buf.length;) n += (await s.fh.write(buf, n, buf.length - n, at + n)).bytesWritten; }
      catch (err) { s.error = err; if (append) await s.fh.truncate(s.bytes).catch(() => { }); throw err; }
      if (append) s.bytes += buf.length;
      return true;
    });
    s.chain = job.catch(() => { });
    return job;
  }
  async function finish(id) {
    const s = streams.get(id); if (!s) return null;
    streams.delete(id); await s.chain;
    try { await s.fh.close(); } catch (err) { s.error = s.error || err; }
    return s;
  }
  const remove = f => fs.promises.unlink(f).catch(() => { });
  /** devolve o caminho do que foi gravado (mesmo que a gravação tenha parado no meio) ou null se não há nada */
  async function close(id) {
    const s = await finish(id); if (!s) return null;
    if (!s.bytes) { await remove(s.file); return null; }
    if (!s.target) return s.file;
    try { await fs.promises.rename(s.file, s.target); return s.target; }
    catch (err) { // o antigo está aberto em outro programa: o novo fica ao lado, com outro nome
      for (let n = 2; ; n++) { const f = numbered(s.target, n); if (!fs.existsSync(f)) { await fs.promises.rename(s.file, f); return f; } }
    }
  }
  async function abort(id) { const s = await finish(id); if (s) await remove(s.file); return true; }
  /** esvazia o arquivo para gravar de novo desde o começo */
  function reset(id) {
    const s = streams.get(id); if (!s) return Promise.reject(new Error('Gravação encerrada'));
    const job = s.chain.then(async () => { await s.fh.truncate(0); s.bytes = 0; s.error = null; return true; });
    s.chain = job.catch(() => { }); return job;
  }
  return { open, write, close, abort, reset };
}

module.exports = { createStreams, freeSpace, friendlyError, subfolder };
