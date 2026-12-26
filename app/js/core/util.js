/* OzzySportsAnalysis — utilidades gerais (UMD: navegador e Node) */
(function (root, factory) {
  const m = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = m;
  else { root.Ozzy = root.Ozzy || {}; root.Ozzy.util = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  let counter = 0;
  function uid(prefix) {
    counter = (counter + 1) % 1e6;
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + counter.toString(36);
  }
  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  /** 83.4 -> "01:23.4" ; com horas -> "1:02:03.4" */
  function fmtTime(s, opts) {
    if (s == null || isNaN(s)) return '--:--';
    const neg = s < 0; s = Math.abs(s);
    const dec = opts && opts.noDec ? 0 : 1;
    let tenths = Math.floor(s * 10 + 1e-6) % 10;
    let whole = Math.floor(s + 1e-6);
    const h = Math.floor(whole / 3600), mi = Math.floor((whole % 3600) / 60), se = whole % 60;
    let out = (h ? h + ':' + pad(mi) : pad(mi)) + ':' + pad(se);
    if (dec) out += '.' + tenths;
    return (neg ? '-' : '') + out;
  }
  /** "1:23" "01:23.5" "1:02:03" "83.5" -> segundos */
  function parseTime(str) {
    if (typeof str === 'number') return str;
    str = String(str || '').trim().replace(',', '.');
    if (!str) return NaN;
    const parts = str.split(':').map(Number);
    if (parts.some(isNaN)) return NaN;
    return parts.reduce((acc, p) => acc * 60 + p, 0);
  }
  /** minuto de jogo: 125 -> "2'"  ; 2830 -> "47'" */
  function fmtMinute(s) { return Math.floor(s / 60) + 1 + "'"; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function deepClone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function fmtNum(n, dec) {
    if (n == null || isNaN(n)) return '–';
    return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec == null ? 2 : dec });
  }
  function hexToRgb(hex) {
    hex = String(hex || '#888888').replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => pad(Math.round(clamp(v, 0, 255)).toString(16))).join(''); }
  /** cor do texto legível sobre um fundo */
  function textOn(hex) { const { r, g, b } = hexToRgb(hex); return (r * 0.299 + g * 0.587 + b * 0.114) > 150 ? '#0B1410' : '#FFFFFF'; }
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); const a = arguments; t = setTimeout(() => fn.apply(this, a), ms); }; }
  function groupBy(list, fn) { const m = new Map(); for (const x of list) { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }
  function sum(list, fn) { let s = 0; for (const x of list) s += fn ? fn(x) : x; return s; }
  /** cor segura para usar em HTML/CSS: só #rgb, #rrggbb ou #rrggbbaa */
  function safeColor(c, fallback) { return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(c || '')) ? c : (fallback || '#888888'); }
  /** imagem segura: só data:image (png, jpeg, webp, gif) em base64 */
  function safeImage(src) { return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=\s]+$/.test(String(src || '')) ? src : ''; }
  /** passo de um quadro: cai no meio do quadro de destino, para o vídeo mostrar exatamente aquele quadro */
  function frameStep(t, dir, fps) { fps = fps > 0 ? fps : 30; const f = Math.floor(t * fps + 1e-6) + dir; return Math.max(0, (f + 0.5) / fps); }
  /** identificador seguro (vai em atributos data-id e seletores): só letras, números, _ e - */
  function safeId(v, prefix) { const s = String(v == null ? '' : v).replace(/[^\w-]/g, ''); return s || uid(prefix || 'id'); }
  /** referência a outro id: vazia continua vazia */
  function safeRef(v) { return String(v == null ? '' : v).replace(/[^\w-]/g, ''); }
  function slug(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'arquivo'; }
  /** data de hoje no horário do computador (AAAA-MM-DD); toISOString daria a de Londres, que à noite já é amanhã */
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  return { today, safeId, safeRef, safeColor, safeImage, frameStep, uid, pad, fmtTime, parseTime, fmtMinute, clamp, esc, deepClone, fmtNum, hexToRgb, rgbToHex, textOn, debounce, groupBy, sum, slug };
});
