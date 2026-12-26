// Conversão de AVI e MKV para MP4 com o conversor que já vem no Windows (convert.ps1). Nada é baixado.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const needsConversion = f => /\.(avi|mkv)$/i.test(String(f));

function createConverter() {
  /** devolve { promise, cancel }: a promessa entrega o caminho do MP4, ou null se for cancelada */
  function convert(input, outDir, onProgress) {
    let child = null, cancelled = false;
    const run = async () => {
      await fs.promises.mkdir(outDir, { recursive: true });
      const base = path.basename(input).replace(/\.[^.]+$/, '');
      // grava com nome provisório: um MP4 pela metade nunca fica com cara de pronto
      const part = path.join(outDir, 'convertendo-' + process.pid + '-' + Date.now() + Math.random().toString(36).slice(2, 6) + '.mp4');
      const last = await new Promise((res, rej) => {
        if (cancelled) return res('');
        const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
        child = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'convert.ps1'), '-In', path.resolve(input), '-Out', part], { windowsHide: true });
        let buf = '', line = '';
        child.stdout.on('data', d => { buf += d; const ls = buf.split(/\r?\n/); buf = ls.pop(); for (const l of ls) { if (l) line = l; if (/^p \d/.test(l) && onProgress) onProgress(Math.min(0.99, +l.slice(2) / 100)); } });
        child.on('error', rej); child.on('close', () => res(buf.trim() || line));
      });
      if (cancelled || last !== 'ok') {
        for (let k = 0; k < 20 && fs.existsSync(part); k++) { try { fs.unlinkSync(part); } catch (err) { await new Promise(r => setTimeout(r, 150)); } } // o Windows solta o arquivo aos poucos
        if (cancelled) return null;
        throw new Error('O Windows não conseguiu converter "' + path.basename(input) + '" (' + (last.replace(/^erro /, '') || 'sem resposta') + '). Converta para MP4 em outro programa, por exemplo o HandBrake.');
      }
      for (let n = 1; ; n++) {
        const f = path.join(outDir, base + (n > 1 ? ' (' + n + ')' : '') + '.mp4');
        if (fs.existsSync(f)) continue;
        await fs.promises.rename(part, f); if (onProgress) onProgress(1); return f;
      }
    };
    return { promise: run(), cancel() { cancelled = true; if (child) child.kill(); } };
  }
  return { convert };
}

module.exports = { createConverter, needsConversion };
