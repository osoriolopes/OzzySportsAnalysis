/* OzzySportsAnalysis — importação/exportação: CSV, XML (Sportscode), XLSX */
(function (root, factory) {
  const U = typeof module !== 'undefined' && module.exports ? require('./util.js') : root.Ozzy.util;
  const m = factory(U);
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.io = m; }
})(typeof self !== 'undefined' ? self : this, function (U) {
  /* ---------- CSV (Excel pt-BR: ; e vírgula decimal, BOM) ---------- */
  function csvCell(v) {
    if (v == null) return '';
    if (typeof v === 'number') return isFinite(v) ? String(Math.round(v * 1000) / 1000).replace('.', ',') : '';
    const s = String(v);
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(rows) { return '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n'; }

  /* ---------- XML ---------- */
  function xesc(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function xunesc(s) {
    return String(s).replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (m, e) => {
      if (e === 'amp') return '&'; if (e === 'lt') return '<'; if (e === 'gt') return '>'; if (e === 'quot') return '"'; if (e === 'apos') return "'";
      return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    });
  }
  /** parser XML mínimo: retorna árvore {name, children, text} */
  function parseXML(text) {
    text = String(text).replace(/^﻿/, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>]*>/gi, '');
    const rootNode = { name: '#root', children: [], text: '' };
    const stack = [rootNode];
    const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[^>]*?)?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(text))) {
      const top = stack[stack.length - 1];
      if (m[1] != null) { top.text += m[1]; continue; }
      if (m[6] != null) { top.text += xunesc(m[6]); continue; }
      if (m[2] === '/') { if (stack.length > 1) stack.pop(); continue; }
      const node = { name: m[3], children: [], text: '' };
      top.children.push(node);
      if (m[5] !== '/') stack.push(node);
    }
    return rootNode;
  }
  const kids = (n, name) => (n.children || []).filter(c => c.name === name);
  const kid = (n, name) => (n.children || []).find(c => c.name === name);
  const txt = (n, name) => { const k = kid(n, name); return k ? k.text.trim() : ''; };
  function findAll(n, name, out) { out = out || []; for (const c of n.children || []) { if (c.name === name) out.push(c); findAll(c, name, out); } return out; }

  /** exporta a timeline no formato XML compatível com Sportscode/LongoMatch */
  function toSportscodeXML(project, ctx) {
    ctx = ctx || {};
    const pName = ctx.playerLabel || (id => id);
    const teamName = t => t === 'home' ? (ctx.homeName || 'Casa') : t === 'away' ? (ctx.awayName || 'Visitante') : '';
    const insts = (ctx.instances || project.instances).slice().sort((a, b) => a.start - b.start);
    const L = ['<?xml version="1.0" encoding="utf-8"?>', '<file>', '  <SESSION_INFO><start_time>' + xesc(project.date || '') + '</start_time><title>' + xesc(project.title || '') + '</title></SESSION_INFO>', '  <ALL_INSTANCES>'];
    insts.forEach((i, n) => {
      L.push('    <instance>');
      L.push('      <ID>' + (n + 1) + '</ID>');
      L.push('      <start>' + i.start.toFixed(3) + '</start>');
      L.push('      <end>' + i.end.toFixed(3) + '</end>');
      if (i.t != null) L.push('      <moment>' + (+i.t).toFixed(3) + '</moment>'); // momento do clique (o Sportscode ignora o campo)
      L.push('      <code>' + xesc(i.code) + '</code>');
      if (i.team) L.push('      <label><group>Equipe</group><text>' + xesc(teamName(i.team)) + '</text></label>');
      if (i.player) L.push('      <label><group>Jogador</group><text>' + xesc(pName(i.player)) + '</text></label>');
      if (i.player2) L.push('      <label><group>Receptor</group><text>' + xesc(pName(i.player2)) + '</text></label>');
      for (const l of i.labels || []) L.push('      <label>' + (l.group ? '<group>' + xesc(l.group) + '</group>' : '') + '<text>' + xesc(l.text) + '</text></label>');
      if (i.note) L.push('      <free_text>' + xesc(i.note) + '</free_text>');
      if (i.loc) {
        L.push('      <pos_x>' + (i.loc.x * 105).toFixed(2) + '</pos_x><pos_y>' + (i.loc.y * 68).toFixed(2) + '</pos_y>');
        if (i.loc.x2 != null) L.push('      <pos_x2>' + (i.loc.x2 * 105).toFixed(2) + '</pos_x2><pos_y2>' + (i.loc.y2 * 68).toFixed(2) + '</pos_y2>');
      }
      L.push('    </instance>');
    });
    L.push('  </ALL_INSTANCES>', '  <ROWS>');
    const codes = [...new Set(insts.map(i => i.code))];
    for (const c of codes) {
      const row = (project.rows || []).find(r => r.code === c);
      const { r, g, b } = U.hexToRgb(row ? row.color : '#888888');
      L.push('    <row><code>' + xesc(c) + '</code><R>' + r * 257 + '</R><G>' + g * 257 + '</G><B>' + b * 257 + '</B></row>');
    }
    L.push('  </ROWS>', '</file>', '');
    return L.join('\n');
  }

  /** importa XML do Sportscode/LongoMatch/Wyscout-like. opts.resolvePlayer(texto) -> id|'' ; opts.homeName/awayName */
  function fromSportscodeXML(text, opts) {
    opts = opts || {};
    const tree = parseXML(text);
    const rowsOut = [], instances = [];
    for (const row of findAll(tree, 'row')) {
      const code = txt(row, 'code'); if (!code) continue;
      const R = +txt(row, 'R'), G = +txt(row, 'G'), B = +txt(row, 'B');
      const scale = Math.max(R, G, B) > 255 ? 257 : 1;
      rowsOut.push({ code, color: U.rgbToHex((R || 0) / scale, (G || 0) / scale, (B || 0) / scale) });
    }
    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (const n of findAll(tree, 'instance')) {
      const start = parseFloat(txt(n, 'start')), end = parseFloat(txt(n, 'end'));
      const code = txt(n, 'code');
      if (!code || isNaN(start) || isNaN(end)) continue;
      const inst = { id: U.uid('in'), code, start: Math.min(start, end), end: Math.max(start, end), t: null, team: '', player: '', player2: '', labels: [], note: '', loc: null, timeline: '', drawings: [], created: Date.now() };
      for (const l of kids(n, 'label')) {
        const group = txt(l, 'group'), t = txt(l, 'text');
        if (!t) continue;
        const ng = norm(group);
        if (ng === 'equipe' || ng === 'team' || ng === 'time') {
          const nt = norm(t);
          if (nt === norm(opts.homeName || 'casa') || nt === 'casa' || nt === 'home') { inst.team = 'home'; continue; }
          if (nt === norm(opts.awayName || 'visitante') || nt === 'visitante' || nt === 'away') { inst.team = 'away'; continue; }
        }
        if ((ng === 'jogador' || ng === 'player') && opts.resolvePlayer) { const id = opts.resolvePlayer(t); if (id) { inst.player = id; continue; } }
        if ((ng === 'receptor' || ng === 'receiver') && opts.resolvePlayer) { const id = opts.resolvePlayer(t); if (id) { inst.player2 = id; continue; } }
        inst.labels.push(group ? { group, text: t } : { group: '', text: t });
      }
      inst.note = txt(n, 'free_text') || txt(n, 'note') || '';
      const px = txt(n, 'pos_x'), py = txt(n, 'pos_y');
      if (px && py) {
        inst.loc = { x: U.clamp(parseFloat(px) / 105, 0, 1), y: U.clamp(parseFloat(py) / 68, 0, 1) };
        const px2 = txt(n, 'pos_x2'), py2 = txt(n, 'pos_y2');
        if (px2 && py2) { inst.loc.x2 = U.clamp(parseFloat(px2) / 105, 0, 1); inst.loc.y2 = U.clamp(parseFloat(py2) / 68, 0, 1); }
      }
      const mo = parseFloat(txt(n, 'moment'));
      inst.t = !isNaN(mo) && mo >= inst.start && mo <= inst.end ? mo : inst.start + (inst.end - inst.start) / 2;
      instances.push(inst);
    }
    for (const i of instances) if (!rowsOut.find(r => r.code === i.code)) rowsOut.push({ code: i.code, color: '' });
    return { instances, rows: rowsOut };
  }

  /* ---------- XLSX (zip sem compressão, gerado à mão) ---------- */
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0;
    for (const p of all) { out.set(p, o); o += p.length; }
    return out;
  }
  function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  /** sheets: [{name, rows:[[...]]}] ; primeira linha em negrito */
  function toXLSX(sheets) {
    const files = [];
    const sheetXml = sh => {
      const rows = sh.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : '';
        if (v == null || v === '') return '';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + st + '><v>' + Math.round(v * 1000) / 1000 + '</v></c>';
        return '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + xesc(v) + '</t></is></c>';
      }).join('') + '</row>').join('');
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rows + '</sheetData></worksheet>';
    };
    const safe = n => String(n || 'Planilha').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31);
    files.push({ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' });
    files.push({ name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
    files.push({ name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + xesc(safe(s.name)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>' });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' });
    files.push({ name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>' });
    sheets.forEach((s, i) => files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) }));
    return zipStore(files);
  }

  return { toCSV, csvCell, xesc, xunesc, parseXML, toSportscodeXML, fromSportscodeXML, crc32, zipStore, toXLSX };
});
