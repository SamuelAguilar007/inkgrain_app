/* =====================================================================
   INKGRAIN v2.0 · plumones y acuarela para lápiz digital
   © 2026 Samuel Alejandro Aguilar Martínez. Todos los derechos reservados.
   Prohibida su copia, modificación o distribución sin autorización escrita del autor.
   Motor WebGL2 con mezcla espectral (12 bandas): la tinta se guarda como
   densidad óptica por longitud de onda, así amarillo + azul = verde.
   Acuarela con papel húmedo que se seca, escurrimientos, borrador con
   boronas, texto, transformar, sonido, español/inglés y tema claro/oscuro.
   ===================================================================== */
{
'use strict';

/* ---------------------------------------------------------------------
   0. IDIOMA (las frases en español son la clave; lang.js trae el inglés)
   --------------------------------------------------------------------- */
const EN = window.IG_EN || {};
const store = {
  get(k, d) { try { const v = localStorage.getItem('inkgrain.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('inkgrain.' + k, JSON.stringify(v)); } catch { } },
};
let LANG = store.get('lang', /^es\b/i.test(navigator.language || 'es') ? 'es' : 'en');
const t = s => (LANG === 'en' && EN[s] != null) ? EN[s] : s;
const tf = (s, ...a) => t(s).replace(/\{(\d)\}/g, (_, i) => a[i]);

/* ---------------------------------------------------------------------
   1. COLOR: utilidades y modelo espectral
   --------------------------------------------------------------------- */
const CURVES = [
  [1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0.99997,0.99982,0.99875,0.99132,0.94225,0.7017,0.2657,0.07244,0.03629,0.0309,0.03013],
  [0.99788,0.98171,0.90099,0.66321,0.28037,0.034,0.18539,0.56845,0.85638,0.96997,0.99606,0.99967],
  [0.03054,0.03375,0.0557,0.18551,0.58536,0.90669,0.9855,0.99791,0.9997,0.99996,0.99999,1],
  [0.12622,0.07651,0.03231,0.03031,0.03209,0.0445,0.12331,0.44464,0.84449,0.9743,0.99625,0.99946],
  [0.03273,0.05459,0.1623,0.45523,0.84654,0.96677,0.67207,0.29292,0.09432,0.0394,0.03082,0.03004],
  [0.9775,0.96641,0.9098,0.6903,0.30838,0.09659,0.04285,0.03236,0.03043,0.03008,0.03001,0.03]];
const PROJ = [
  [0.060067,-0.044496,-0.269721,0.281515,0.138357,-0.595505,0.613516,-0.277636,0.110928,0.366276,0.326285,0.290413],
  [-0.342856,0.422417,0.088706,-0.655195,0.905966,-0.212485,1.335548,-0.324458,-1.334729,-0.011497,0.529771,0.598812],
  [0.067146,0.543882,0.544768,-0.101111,0.003294,-0.306165,0.293217,0.17307,-0.338457,-0.06273,0.082096,0.100992]];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const s2l = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const l2s = c => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const hexToRgb = h => { h = h.replace('#', '').trim(); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const hexToLin = h => hexToRgb(h).map(s2l);
const linToHex = l => rgbToHex(...l.map(v => l2s(clamp(v))));
const validHex = h => /^#?[0-9a-f]{6}$/i.test(h);

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const hexToHsv = h => rgbToHsv(...hexToRgb(h));
const hsvToHex = (h, s, v) => rgbToHex(...hsvToRgb(h, s, v));

function reflLin([r, g, b]) {
  const w = Math.min(r, g, b); r -= w; g -= w; b -= w;
  const c = Math.min(g, b), m = Math.min(r, b), y = Math.min(r, g);
  const k = [w, c, m, y, Math.max(0, r - m - y), Math.max(0, g - c - y), Math.max(0, b - c - m)], out = new Array(12).fill(0);
  for (let i = 0; i < 7; i++) if (k[i]) for (let j = 0; j < 12; j++) out[j] += k[i] * CURVES[i][j];
  return out.map(v => clamp(v, 1e-4, 1));
}
const reflHex = h => reflLin(hexToLin(h));
const projHex = R => linToHex(PROJ.map(row => row.reduce((s, p, i) => s + p * R[i], 0)));
const odOf = h => reflHex(h).map(v => -Math.log10(v));
const mixWet = (a, b, k) => { const A = reflHex(a), B = reflHex(b); return projHex(A.map((v, i) => v ** (1 - k) * B[i] ** k)); };
const mixGlaze = (a, b) => { const A = reflHex(a), B = reflHex(b); return projHex(A.map((v, i) => v * B[i])); };

const RYB_PRIM = ['#e0302a', '#f7d52a', '#2a5bd7'];
const rybRing = [];
for (let a = 0; a < 360; a++) {
  const seg = Math.floor(a / 120), k = (a % 120) / 120, A = RYB_PRIM[seg], B = RYB_PRIM[(seg + 1) % 3];
  const mix = mixWet(A, B, k), [h, ms] = hexToHsv(mix), sa = hexToHsv(A), sb = hexToHsv(B);
  rybRing.push(hsvToHex(h, Math.max(ms, lerp(sa[1], sb[1], k)), lerp(sa[2], sb[2], k)));
}
const rybHueOf = a => hexToHsv(rybRing[((Math.round(a) % 360) + 360) % 360])[0];
function rybAngleOfHue(h) { let best = 0, bd = 1e9; for (let a = 0; a < 360; a++) { const d = Math.abs(((rybHueOf(a) - h + 540) % 360) - 180); if (d < bd) { bd = d; best = a; } } return best; }

/* ---------------------------------------------------------------------
   2. DATOS: herramientas, papeles, paletas, tamaños, letras
   --------------------------------------------------------------------- */
const TOOLS = {
  chisel: { name: 'Biselada', title: 'Punta biselada', desc: 'Plumón de alcohol. Cada pasada se suma a la anterior; dentro de un mismo trazo la tinta no se encima.', layer: 'color', shape: 0, mode: 0, size: 26, op: 34, color: '#8a929d', key: 'b', ic: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/><path d="M4 20l1-4"/>' },
  brush: { name: 'Pincel', title: 'Punta pincel', desc: 'Plumón de punta pincel: el grosor responde a la presión del lápiz.', layer: 'color', shape: 1, mode: 0, size: 18, op: 34, hard: 0.6, color: '#7fa8c9', key: 'p', ic: '<path d="M19 4c-3 1-8 6-10 9l2 2c3-2 8-7 9-10z"/><path d="M9 13c-2 0-4 1-4 4 0 1-1 2-2 2 2 1 6 1 7-2 .3-1 .2-2-1-4z"/>' },
  water: { name: 'Acuarela', title: 'Acuarela', desc: 'Pigmento transparente con borde oscuro al secar y textura del papel. Sobre papel húmedo se funde; con mucha agua escurre.', layer: 'color', shape: 3, mode: 1, size: 46, op: 42, wet: 50, drip: 40, dry: 40, color: '#4f86c6', key: 'w', ic: '<path d="M12 3c3 4 6 7 6 11a6 6 0 01-12 0c0-4 3-7 6-11z"/><path d="M9 14a3 3 0 003 3"/>' },
  blend: { name: 'Agua', title: 'Agua / difuminador', desc: 'Moja el papel y mueve la tinta de la capa activa: los colores vecinos se mezclan como pigmento (azul junto a amarillo da verde).', layer: null, shape: 1, mode: 3, size: 40, op: 60, hard: 0.15, color: null, key: 'a', ic: '<path d="M7 16c-2-3 0-6 3-8M14 6c3 1 5 4 4 8M9 20c3 1 7 0 9-3"/><circle cx="12" cy="12" r="1.5"/>' },
  fine03: { name: '0.3 mm', title: 'Estilógrafo 0.3 mm', desc: 'Línea de construcción y detalle.', layer: 'line', shape: 2, mode: 0, size: 2.4, op: 95, color: '#1d2128', key: 'l', ic: '<path d="M5 19L17 7M15 5l4 4M5 19l-1 1"/>' },
  fine05: { name: '0.5 mm', title: 'Estilógrafo 0.5 mm', desc: 'Contorno firme de volúmenes y aristas.', layer: 'line', shape: 2, mode: 0, size: 4.2, op: 97, color: '#1d2128', key: 'k', ic: '<path d="M5 19L17 7M15 5l4 4" stroke-width="2.6"/>' },
  opaque: { name: 'Opaco', title: 'Marcador opaco / gel', desc: 'Cubre lo de abajo: luces, brillos y remates con blanco o color.', layer: 'opq', size: 6, op: 100, color: '#ffffff', key: 'o', ic: '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>' },
  text: { name: 'Texto', title: 'Texto', desc: 'Notas y rótulos con tinta. Toca la hoja, escribe y confirma con ✓ o Ctrl+Enter.', layer: 'line', shape: 2, mode: 0, size: 30, op: 95, color: '#1d2128', font: 'tech', upper: true, key: 't', ic: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>' },
  eraser: { name: 'Goma', title: 'Borrador', desc: 'Goma suave: quita tinta de la capa activa, deja rastros en el grano y suelta boronas que puedes sacudir.', layer: null, shape: 1, mode: 2, size: 34, op: 92, hard: 0.6, color: null, crumbs: true, key: 'e', ic: '<path d="M20 20H9L4 15l9-10 7 7-6 7"/><path d="M9 9l7 7"/>' },
  select: { name: 'Transformar', title: 'Seleccionar y transformar', desc: 'Encierra una zona para moverla, escalarla, girarla o voltearla. Con "Todo" transformas todas las capas a la vez.', key: 'v', ic: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path d="M9 9h6v6H9z"/>' },
  picker: { name: 'Gotero', title: 'Cuentagotas', desc: 'Toma un color del dibujo.', key: 'i', ic: '<path d="M19 5a2 2 0 00-3-1l-3 3-1-1-2 2 1 1-7 7v3h3l7-7 1 1 2-2-1-1 3-3a2 2 0 000-2z"/>' },
  hand: { name: 'Mover', title: 'Mover lienzo', desc: 'Arrastra para mover. También: barra espaciadora o dos dedos.', key: 'h', ic: '<path d="M8 13V5a1.5 1.5 0 013 0v6M11 11V4a1.5 1.5 0 013 0v7M14 11V5.5a1.5 1.5 0 013 0V14c0 4-3 7-6 7s-4-1-6-4l-2-4a1.5 1.5 0 012.5-1.5L8 13"/>' },
  drip: { hidden: true, layer: 'color', shape: 1, mode: 1, size: 8, op: 50, hard: 0.25, wet: 0, color: null },
};
const TOOL_ORDER = ['chisel', 'brush', 'water', 'blend', '|', 'fine03', 'fine05', 'opaque', 'text', '|', 'eraser', 'select', 'picker', 'hand'];

const FONTS = {
  tech: { name: 'Rotulado técnico', css: s => `600 ${s}px "Bahnschrift","DIN Alternate","Arial Narrow","Roboto Condensed",system-ui,sans-serif`, ls: 0.07 },
  hand: { name: 'A mano', css: s => `${s}px "Segoe Print","Bradley Hand","Chalkboard SE","Comic Sans MS",cursive`, ls: 0 },
  sans: { name: 'Sans', css: s => `500 ${s}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`, ls: 0 },
  serif: { name: 'Serif', css: s => `${s}px Georgia,"Times New Roman",serif`, ls: 0 },
  mono: { name: 'Monoespaciada', css: s => `${s}px ui-monospace,"SF Mono",Menlo,Consolas,monospace`, ls: 0 },
};

const PAPERS = {
  bone: { name: 'Hueso para marcador', desc: 'Semi liso, evita que la tinta se corra y permite capas limpias.', tint: 'bone', grain: 26, tooth: 0.15 },
  layout: { name: 'Layout liso', desc: 'Muy satinado, típico de taller para trazos rápidos.', tint: 'white', grain: 8, tooth: 0.05 },
  bond: { name: 'Bond / sketchbook', desc: 'Uso diario con ligera porosidad.', tint: 'white', grain: 36, tooth: 0.3 },
  board: { name: 'Cartulina texturizada', desc: 'Grano marcado que rompe las pasadas ligeras.', tint: 'cream', grain: 62, tooth: 0.55 },
  cotton: { name: 'Algodón para acuarela', desc: 'Fibra visible; la acuarela granula y se asienta en el grano.', tint: 'bone', grain: 70, tooth: 0.75 },
};
const TINTS = { bone: ['Hueso', '#f2ece0'], white: ['Blanco', '#fbfbfd'], cream: ['Crema', '#f6ead2'], kraft: ['Gris claro', '#e2ddd3'] };

// tamaños de papel en milímetros (se convierten con los ppp elegidos) y formatos de pantalla en píxeles
const SIZES = [
  ['A4_L', 'A4 horizontal', 297, 210, 'mm'], ['A4', 'A4 vertical', 210, 297, 'mm'], ['A3_L', 'A3 horizontal', 420, 297, 'mm'],
  ['A5_L', 'A5 horizontal', 210, 148, 'mm'], ['LET_L', 'Carta horizontal', 279.4, 215.9, 'mm'], ['TAB_L', 'Tabloide horizontal', 431.8, 279.4, 'mm'],
  ['SQ', 'Cuadrado', 1600, 1600, 'px'], ['W16', 'Panorámico 16:9', 1920, 1080, 'px'], ['IG', 'Vertical 4:5', 1080, 1350, 'px'],
  ['SCREEN', 'Pantalla de este dispositivo', 0, 0, 'px'], ['CUSTOM', 'Personalizado', 0, 0, 'px']];
const UNIT_MM = { mm: 25.4, cm: 2.54, in: 1 };
const MAX_SIDE = () => Math.min(4096, MAX_TEX);

const BUILTIN_PALETTES = [
  { id: 'cg', name: 'Grises fríos', colors: ['#eceff2', '#dde1e6', '#cdd2d9', '#b9bfc8', '#a2a9b3', '#8a929d', '#717a86', '#5a626d', '#434a54', '#2d323a'] },
  { id: 'wg', name: 'Grises cálidos', colors: ['#eeeae4', '#e1dbd2', '#d2cabe', '#bfb5a7', '#a99e8f', '#918677', '#786e61', '#60574c', '#484138', '#322d26'] },
  { id: 'arq', name: 'Arquitectura', colors: ['#c9c5bd', '#a79f91', '#c9a27a', '#8a5a3b', '#b35c44', '#c86446', '#8fb3c9', '#6f7b86', '#7c9a5a', '#4f6b3a', '#a9cbe6', '#5f9fb5', '#1d2128'] },
  { id: 'pai', name: 'Paisaje', colors: ['#d9e8c4', '#a9cc7e', '#6fa356', '#3f6e3a', '#e9d7a7', '#c9a86a', '#8f6b45', '#b7d6ea', '#6aa5cf', '#3d6f99'] },
  { id: 'acu', name: 'Acuarela · pigmentos', colors: ['#f5d90a', '#f2b705', '#e8742a', '#d1302a', '#a6192e', '#c2185b', '#6b3fa0', '#2a3c9c', '#0f4c81', '#2a8fc1', '#5f7f2a', '#c58b2b', '#8a4a2a', '#5a3a2a', '#3b4652'] },
  { id: 'pri', name: 'Primarios de mezcla', colors: ['#00a0c8', '#c2185b', '#f5d90a', '#e0302a', '#f7d52a', '#2a5bd7'] },
  { id: 'ink', name: 'Inkgrain', colors: ['#2b3fbf', '#1d2c8f', '#f5a524', '#d9821a', '#f2ece0', '#1d2128'] },
];

/* ---------------------------------------------------------------------
   3. ESTADO y preferencias
   --------------------------------------------------------------------- */
const $ = id => document.getElementById(id);
const S = {
  tool: 'chisel', prevTool: 'chisel', colorTool: 'chisel',
  activeLayer: 'color',
  doc: { w: 1754, h: 1240 },
  paper: 'bone', tint: 'bone', grain: 26,
  view: { s: 1, r: 0, tx: 0, ty: 0 },
  pr: { curve: 1, min: 0.15, size: true, op: true, tilt: true, stab: 0.25, finger: false },
  guides: { on: false, mode: '2pt', op: 0.4, snap: true, edit: false, vp: null },
  layers: { color: { vis: true, op: 1 }, line: { vis: true, op: 1 }, opq: { vis: true, op: 1 } },
  ref: { op: 0.35, has: false },
  recent: ['#8a929d', '#5a626d', '#c9a27a', '#7fa8c9', '#7c9a5a', '#1d2128'],
  palettes: [],
  wheelMode: 'ryb', harm: 'comp', mixSlot: 'A', mixA: '#f5d90a', mixB: '#2a5bd7',
  selScope: 'all', straight: false, penSeen: false,
  unit: store.get('unit', 'px'), dpi: store.get('dpi', 150),
  theme: store.get('theme', 'dark'),
  snd: { on: store.get('sound', true), vol: store.get('vol', 0.6) },
};
(function loadPrefs() {
  const p = store.get('prefs', null);
  if (p) {
    for (const k of ['tool', 'paper', 'tint', 'grain', 'recent', 'wheelMode', 'harm', 'mixA', 'mixB', 'selScope', 'colorTool']) if (p[k] != null) S[k] = p[k];
    if (p.pr) Object.assign(S.pr, p.pr);
    if (p.guides) Object.assign(S.guides, p.guides, { edit: false });
    if (p.tools) for (const id in p.tools) if (TOOLS[id]) for (const k in p.tools[id]) if (p.tools[id][k] != null) TOOLS[id][k] = p.tools[id][k];
  }
  // Seguridad: todo lo que viene del almacenamiento local se valida antes de usarse en la interfaz
  const hex6 = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  S.recent = (Array.isArray(S.recent) ? S.recent : []).filter(hex6).slice(0, 8);
  for (const k of ['mixA', 'mixB']) if (!hex6(S[k])) S[k] = k === 'mixA' ? '#f5d90a' : '#2a5bd7';
  for (const id in TOOLS) if (TOOLS[id].color != null && !hex6(TOOLS[id].color)) TOOLS[id].color = '#1d2128';
  for (const id in TOOLS) for (const k of ['size', 'op', 'ang', 'wet', 'drip', 'dry']) if (TOOLS[id][k] != null && !Number.isFinite(+TOOLS[id][k])) delete TOOLS[id][k];
  if (!PAPERS[S.paper]) S.paper = 'bone'; if (!TINTS[S.tint]) S.tint = 'bone';
  if (!FONTS[TOOLS.text.font]) TOOLS.text.font = 'tech';
  S.palettes = (Array.isArray(store.get('palettes', [])) ? store.get('palettes', []) : [])
    .filter(p => p && typeof p === 'object')
    .map(p => ({ id: 'u' + String(p.id || '').replace(/^u/, '').replace(/[^0-9a-z]/gi, '').slice(0, 20), name: String(p.name || '').slice(0, 40), colors: (Array.isArray(p.colors) ? p.colors : []).filter(hex6).slice(0, 40) }));
  if (!TOOLS[S.tool] || TOOLS[S.tool].hidden || ['picker', 'hand', 'select', 'place', 'material'].includes(S.tool)) S.tool = 'chisel';
  if (!TOOLS[S.colorTool] || TOOLS[S.colorTool].color == null) S.colorTool = 'chisel';
})();
let prefTimer = 0;
const TOOL_KEYS = ['size', 'op', 'color', 'ang', 'wet', 'drip', 'dry', 'crumbs', 'font', 'upper'];
function savePrefs() {
  clearTimeout(prefTimer);
  prefTimer = setTimeout(() => {
    const tools = {};
    for (const id in TOOLS) { tools[id] = {}; for (const k of TOOL_KEYS) if (TOOLS[id][k] !== undefined) tools[id][k] = TOOLS[id][k]; }
    store.set('prefs', { tool: S.tool, colorTool: S.colorTool, paper: S.paper, tint: S.tint, grain: S.grain, pr: S.pr, guides: { ...S.guides, edit: false }, recent: S.recent, wheelMode: S.wheelMode, harm: S.harm, mixA: S.mixA, mixB: S.mixB, selScope: S.selScope, tools });
  }, 400);
}
for (const id in TOOLS) if (TOOLS[id].ang == null) TOOLS[id].ang = -30;

/* ---------------------------------------------------------------------
   4. MOTOR WebGL2
   --------------------------------------------------------------------- */
const glc = $('gl'), ovc = $('ov'), ovx = ovc.getContext('2d');
const gl = glc.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, desynchronized: true });
if (!gl) { $('fatal').style.display = 'flex'; throw new Error('WebGL2'); }
const FLOAT_OK = !!gl.getExtension('EXT_color_buffer_float');
gl.getExtension('OES_texture_float_linear');
const OD_SCALE = FLOAT_OK ? 1 : 4;
const IFMT = FLOAT_OK ? gl.RGBA16F : gl.RGBA8, TYPE = FLOAT_OK ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
const MAX_TEX = gl.getParameter(gl.MAX_TEXTURE_SIZE);

const VS_FULL = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos,0.,1.); }`;

const VS_STAMP = `#version 300 es
in vec2 aCorner; in vec4 iA; in vec4 iB;
uniform vec2 uDoc;
out vec2 vLocal; out vec2 vHalf; out float vAlpha; out vec2 vDoc;
void main(){
  vec2 h=iA.zw; vec2 l=aCorner*(h+2.0);
  float c=cos(iB.x), s=sin(iB.x);
  vec2 p=iA.xy+vec2(c*l.x-s*l.y, s*l.x+c*l.y);
  vLocal=l; vHalf=h; vAlpha=iB.y; vDoc=p;
  gl_Position=vec4(p/uDoc*2.0-1.0,0.,1.);
}`;

const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }`;

const FS_STAMP = `#version 300 es
precision highp float;
in vec2 vLocal; in vec2 vHalf; in float vAlpha; in vec2 vDoc;
uniform int uShape; uniform float uHard, uSeed;
out vec4 o;
${NOISE}
void main(){
  float m;
  if(uShape==0){
    vec2 d=abs(vLocal)-vHalf; float sd=length(max(d,0.))+min(max(d.x,d.y),0.);
    m=clamp(0.6-sd,0.,1.);
    float st=vnoise(vec2(vLocal.x*0.85+uSeed*37.0, uSeed*11.0))*0.6+vnoise(vec2(vLocal.x*2.2+uSeed*13.0,7.0))*0.4;
    m*=0.72+0.28*smoothstep(0.15,0.85,st);                       // vetas a lo largo del trazo
    m*=1.0+0.24*smoothstep(0.55,1.0,abs(vLocal.x)/max(vHalf.x,0.5)); // la tinta se carga en los bordes
  } else if(uShape==1){
    float r=length(vLocal)/max(vHalf.x,0.5); m=1.0-smoothstep(uHard,1.0,r);
  } else if(uShape==2){
    float sd=length(vLocal)-vHalf.x; m=clamp(0.5-sd,0.,1.);
  } else {
    float r=length(vLocal)/max(vHalf.x,0.5);
    float n=vnoise(vDoc*0.045)*0.6+vnoise(vDoc*0.16)*0.4;
    r+=(n-0.5)*0.42; m=1.0-smoothstep(0.62,1.0,r);
  }
  o=vec4(m*vAlpha,0.,0.,1.);
}`;

const FS_COMMIT = `#version 300 es
precision highp float;
uniform sampler2D uS0,uS1,uS2,uCov,uGrain,uWetMap;
uniform vec4 uC0,uC1,uC2;
uniform int uMode; uniform float uOp,uTooth,uRad,uWet,uScale; uniform vec2 uDoc;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
const float TAU=6.2831853;
void main(){
  vec2 uv=gl_FragCoord.xy/uDoc;
  vec4 a0=texture(uS0,uv)*uScale, a1=texture(uS1,uv)*uScale, a2=texture(uS2,uv)*uScale;
  float cov=texture(uCov,uv).r;
  float g=texture(uGrain,gl_FragCoord.xy/512.).r;
  float wb=texture(uWetMap,uv).r;
  if(cov<=0.0005 && uMode!=1){ o0=a0/uScale; o1=a1/uScale; o2=a2/uScale; return; }
  if(uMode==0){                                       // plumón / estilógrafo: capas transparentes
    float c=cov*mix(1.0, smoothstep(0.08,0.75,g*0.9+cov*0.55), uTooth);
    float k=c*uOp; a0+=uC0*k; a1+=uC1*k; a2+=uC2*k;
  } else if(uMode==1){                                // acuarela sobre papel seco o húmedo
    float R=uRad*(1.0+1.5*wb);
    float cb=0.0; vec4 b0=vec4(0),b1=vec4(0),b2=vec4(0);
    for(int i=0;i<12;i++){ float an=float(i)/12.*TAU; vec2 o=vec2(cos(an),sin(an))*R/uDoc;
      cb+=texture(uCov,uv+o).r; b0+=texture(uS0,uv+o); b1+=texture(uS1,uv+o); b2+=texture(uS2,uv+o); }
    cb/=12.; b0*=uScale/12.; b1*=uScale/12.; b2*=uScale/12.;
    if(cov<=0.0005 && cb<=0.0005){ o0=a0/uScale; o1=a1/uScale; o2=a2/uScale; return; }
    float wetMix=clamp(max(cov,cb)*max(uWet,wb*0.95),0.,1.);   // el pigmento de abajo se corre y se mezcla
    a0=mix(a0,b0,wetMix*0.8); a1=mix(a1,b1,wetMix*0.8); a2=mix(a2,b2,wetMix*0.8);
    float edge=max(cov-cb,0.)*2.4*(1.0-0.8*wb);       // borde oscuro al secar (se pierde si el papel está mojado)
    float bleed=cb*wb*0.6*(1.0-cov);                  // sobre papel húmedo la tinta se abre hacia afuera
    float gran=mix(1.0,0.55+0.9*g,uTooth);            // granulación en el grano
    float k=(cov*0.78+edge+bleed)*gran*uOp; a0+=uC0*k; a1+=uC1*k; a2+=uC2*k;
  } else if(uMode==2){                                // goma: deja rastro en los valles del grano
    float res=mix(1.0, 0.72+0.28*smoothstep(0.25,0.75,g), clamp(uTooth+0.4,0.,1.));
    float k=1.0-cov*uOp*res; a0*=k; a1*=k; a2*=k;
  } else {                                            // agua: difumina la densidad (mezcla de pigmento)
    vec4 b0=a0,b1=a1,b2=a2; float n=1.0;
    for(int r=1;r<=2;r++) for(int i=0;i<10;i++){ float an=(float(i)+float(r)*0.5)/10.*TAU;
      vec2 o=vec2(cos(an),sin(an))*uRad*float(r)*0.5*(1.0+wb)/uDoc;
      b0+=texture(uS0,uv+o)*uScale; b1+=texture(uS1,uv+o)*uScale; b2+=texture(uS2,uv+o)*uScale; n+=1.0; }
    b0/=n; b1/=n; b2/=n; float k=clamp(cov*uOp,0.,1.);
    a0=mix(a0,b0,k)*(1.0-0.05*k); a1=mix(a1,b1,k)*(1.0-0.05*k); a2=mix(a2,b2,k)*(1.0-0.05*k);
  }
  o0=a0/uScale; o1=a1/uScale; o2=a2/uScale;
}`;

const FS_DISPLAY = `#version 300 es
precision highp float;
uniform sampler2D uA0,uA1,uA2,uB0,uB1,uB2,uOpq,uRef,uGrain,uWet;
uniform vec4 uCurve[21]; uniform vec4 uPr[3]; uniform vec4 uPg[3]; uniform vec4 uPb[3];
uniform mat3 uInv; uniform vec2 uScreen,uDoc; uniform int uFlip;
uniform vec3 uPaper,uDesk,uShade; uniform float uGrainAmt,uOpA,uOpB,uOpQ,uRefOp,uScale; uniform int uExport,uHasRef;
out vec4 o;
float l2s(float c){ c=clamp(c,0.,1.); return c<=0.0031308? c*12.92 : 1.055*pow(c,1./2.4)-0.055; }
void refl(vec3 c, out vec4 r0, out vec4 r1, out vec4 r2){
  float w=min(c.r,min(c.g,c.b)); c-=w;
  float cy=min(c.g,c.b), mg=min(c.r,c.b), ye=min(c.r,c.g);
  float k[7]; k[0]=w; k[1]=cy; k[2]=mg; k[3]=ye; k[4]=max(0.,c.r-mg-ye); k[5]=max(0.,c.g-cy-ye); k[6]=max(0.,c.b-cy-mg);
  r0=vec4(0); r1=vec4(0); r2=vec4(0);
  for(int i=0;i<7;i++){ r0+=k[i]*uCurve[i*3]; r1+=k[i]*uCurve[i*3+1]; r2+=k[i]*uCurve[i*3+2]; }
  r0=clamp(r0,1e-4,1.); r1=clamp(r1,1e-4,1.); r2=clamp(r2,1e-4,1.);
}
void main(){
  vec2 dev = uFlip==1 ? vec2(gl_FragCoord.x, uScreen.y-gl_FragCoord.y) : gl_FragCoord.xy;
  vec2 d=(uInv*vec3(dev,1.)).xy;
  if(d.x<0.||d.y<0.||d.x>uDoc.x||d.y>uDoc.y){
    vec2 q=max(max(-d,d-uDoc),0.); float k=length(vec2(uInv[0][0],uInv[0][1]));
    float sh=1.0-smoothstep(0.,26.,length(q)/max(k,1e-6));
    o=vec4(mix(uDesk,uShade,sh*0.85),1.); return;
  }
  vec2 uv=d/uDoc;
  float g=texture(uGrain,d/512.).r;
  vec3 base=uPaper*(1.0-(0.5-g)*uGrainAmt*0.16);
  if(uHasRef==1 && uExport==0){ vec4 rf=texture(uRef,uv); base=mix(base,pow(rf.rgb,vec3(2.2)),rf.a*uRefOp); }
  vec4 r0,r1,r2; refl(base,r0,r1,r2);
  vec4 d0=(texture(uA0,uv)*uOpA+texture(uB0,uv)*uOpB)*uScale;
  vec4 d1=(texture(uA1,uv)*uOpA+texture(uB1,uv)*uOpB)*uScale;
  vec4 d2=(texture(uA2,uv)*uOpA+texture(uB2,uv)*uOpB)*uScale;
  r0*=exp2(-d0*3.321928); r1*=exp2(-d1*3.321928); r2*=exp2(-d2*3.321928);
  vec3 lin=vec3(dot(uPr[0],r0)+dot(uPr[1],r1)+dot(uPr[2],r2),
                dot(uPg[0],r0)+dot(uPg[1],r1)+dot(uPg[2],r2),
                dot(uPb[0],r0)+dot(uPb[1],r1)+dot(uPb[2],r2));
  lin=clamp(lin,0.,1.);
  if(uExport==0){ float w=texture(uWet,uv).r; lin*=1.0-0.09*w; lin+=vec3(0.035)*w*smoothstep(0.55,0.8,g); }  // brillo del papel mojado
  vec4 q=texture(uOpq,uv); lin=mix(lin,pow(q.rgb,vec3(2.2)),q.a*uOpQ);
  o=vec4(l2s(lin.r),l2s(lin.g),l2s(lin.b),1.);
}`;

// Copia una zona transformada (mover / escalar / girar) dentro de la capa
const FS_PASTE = `#version 300 es
precision highp float;
uniform sampler2D uS0,uS1,uS2; uniform vec4 uRect; uniform mat3 uInvT; uniform vec2 uDoc;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
bool inR(vec2 p){ return p.x>=uRect.x && p.y>=uRect.y && p.x<uRect.z && p.y<uRect.w; }
void main(){
  vec2 p=gl_FragCoord.xy, uv=p/uDoc;
  vec4 a0=texture(uS0,uv), a1=texture(uS1,uv), a2=texture(uS2,uv);
  if(inR(p)){ a0=vec4(0); a1=vec4(0); a2=vec4(0); }
  vec2 q=(uInvT*vec3(p,1.)).xy;
  if(inR(q)){ vec2 qv=q/uDoc; a0+=texture(uS0,qv); a1+=texture(uS1,qv); a2+=texture(uS2,qv); }
  o0=a0; o1=a1; o2=a2;
}`;
const FS_WETW = `#version 300 es
precision highp float;
uniform sampler2D uCov; uniform vec2 uDoc; uniform float uAmt; out vec4 o;
void main(){ float c=texture(uCov,gl_FragCoord.xy/uDoc).r; o=vec4(clamp(c*1.6,0.,1.)*uAmt); }`;
const FS_SOLID = `#version 300 es
precision highp float; uniform vec4 uC; out vec4 o; void main(){ o=uC; }`;

function shader(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(vs, fs, attribs) {
  const p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i); u[inf.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, inf.name); }
  return { p, u };
}
const P_STAMP = program(VS_STAMP, FS_STAMP, ['aCorner', 'iA', 'iB']);
const P_COMMIT = program(VS_FULL, FS_COMMIT, ['aPos']);
const P_DISP = program(VS_FULL, FS_DISPLAY, ['aPos']);
const P_PASTE = program(VS_FULL, FS_PASTE, ['aPos']);
const P_WETW = program(VS_FULL, FS_WETW, ['aPos']);
const P_SOLID = program(VS_FULL, FS_SOLID, ['aPos']);

const quadBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const vaoFull = gl.createVertexArray();
gl.bindVertexArray(vaoFull); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const MAX_STAMPS = 4096, stampData = new Float32Array(MAX_STAMPS * 8);
const instBuf = gl.createBuffer();
const vaoStamp = gl.createVertexArray();
gl.bindVertexArray(vaoStamp);
gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, stampData.byteLength, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
gl.bindVertexArray(null);
const drawQuad = () => { gl.bindVertexArray(vaoFull); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); };

function tex(w, h, ifmt, fmt, type, filter, data = null, wrap = gl.CLAMP_TO_EDGE) {
  const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return x;
}
function fbo(texs) {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  texs.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0));
  gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('FBO');
  return f;
}
function makeSet(w, h) {
  const x = [0, 1, 2].map(() => tex(w, h, IFMT, gl.RGBA, TYPE, gl.LINEAR));
  const set = { t: x, w, h, mrt: fbo(x), one: x.map(y => fbo([y])) };
  clearSet(set); return set;
}
function clearSet(set) { gl.bindFramebuffer(gl.FRAMEBUFFER, set.mrt); gl.viewport(0, 0, set.w, set.h); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
function freeSet(set) { if (!set) return; set.t.forEach(x => gl.deleteTexture(x)); gl.deleteFramebuffer(set.mrt); set.one.forEach(f => gl.deleteFramebuffer(f)); }
function blit(srcF, dstF, sx, sy, w, h, dx, dy) {
  gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstF);
  gl.blitFramebuffer(sx, sy, sx + w, sy + h, dx, dy, dx + w, dy + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
}
const copySetRegion = (a, b, x, y, w, h, dx = x, dy = y) => { for (let i = 0; i < 3; i++) blit(a.one[i], b.one[i], x, y, w, h, dx, dy); };

const grainTex = (() => {
  const N = 512, d = new Uint8Array(N * N), R = [];
  for (let i = 0; i < 4096; i++) R.push(Math.random());
  const h = (x, y) => R[((x * 73856093) ^ (y * 19349663)) & 4095];
  const vn = (x, y, p) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = a => ((a % p) + p) % p;
    return lerp(lerp(h(w(X), w(Y)), h(w(X + 1), w(Y)), u), lerp(h(w(X), w(Y + 1)), h(w(X + 1), w(Y + 1)), u), v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
    d[y * N + x] = clamp(vn(x / 2, y / 2, 256) * 0.45 + vn(x / 6, y / 6, 85) * 0.3 + vn(x / 18, y / 18, 28) * 0.25) * 255;
  return tex(N, N, gl.R8, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR, d, gl.REPEAT);
})();

const E = {
  sets: { color: null, line: null }, spare: null,
  cov: null, covF: null, wet: null, wetF: null, wetLevel: 0, wetAcc: 0,
  opqC: document.createElement('canvas'), opqX: null, opqT: null,
  textC: document.createElement('canvas'),
  refT: tex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, new Uint8Array(4)),
  stroke: null, dirty: true,
};
E.opqX = E.opqC.getContext('2d', { willReadFrequently: true });

function freeDoc() {
  for (const k of ['color', 'line']) { freeSet(E.sets[k]); E.sets[k] = null; }
  freeSet(E.spare); E.spare = null;
  for (const [x, f] of [['cov', 'covF'], ['wet', 'wetF']]) if (E[x]) { gl.deleteTexture(E[x]); gl.deleteFramebuffer(E[f]); E[x] = E[f] = null; }
  if (E.opqT) { gl.deleteTexture(E.opqT); E.opqT = null; }
}
function allocDoc(w, h) {   // reserva todas las texturas del documento (no libera las anteriores)
  E.sets.color = makeSet(w, h); E.sets.line = makeSet(w, h); E.spare = makeSet(w, h);
  E.cov = tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); E.covF = fbo([E.cov]);
  E.wet = tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); E.wetF = fbo([E.wet]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, E.wetF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  E.wetLevel = 0; E.wetAcc = 0;
  E.opqC.width = w; E.opqC.height = h;
  E.opqT = tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
  S.doc = { w, h }; E.dirty = true;
}
function uploadOpq(x = 0, y = 0, w = S.doc.w, h = S.doc.h) {
  x = Math.max(0, x | 0); y = Math.max(0, y | 0); w = Math.min(S.doc.w - x, Math.ceil(w)); h = Math.min(S.doc.h - y, Math.ceil(h));
  if (w <= 0 || h <= 0) return;
  const img = E.opqX.getImageData(x, y, w, h);
  gl.bindTexture(gl.TEXTURE_2D, E.opqT);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
}

// --- Sellos del trazo hacia la textura de cobertura ---
let stampN = 0;
function pushStamp(x, y, hx, hy, ang, a) {
  if (stampN >= MAX_STAMPS) flushStamps();
  stampData.set([x, y, hx, hy, ang, a, 0, 0], stampN * 8); stampN++;
}
function flushStamps() {
  if (!stampN || !E.stroke) { stampN = 0; return; }
  const tl = TOOLS[E.stroke.tool];
  gl.useProgram(P_STAMP.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, E.covF); gl.viewport(0, 0, S.doc.w, S.doc.h); gl.disable(gl.SCISSOR_TEST);
  gl.uniform2f(P_STAMP.u.uDoc, S.doc.w, S.doc.h);
  gl.uniform1i(P_STAMP.u.uShape, tl.shape ?? 1); gl.uniform1f(P_STAMP.u.uHard, tl.hard ?? 0.6); gl.uniform1f(P_STAMP.u.uSeed, E.stroke.seed ?? 0.5);
  gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
  gl.bindVertexArray(vaoStamp);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stampData, 0, stampN * 8);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, stampN);
  gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.bindVertexArray(null);
  stampN = 0;
}
function clearCov() { gl.bindFramebuffer(gl.FRAMEBUFFER, E.covF); gl.viewport(0, 0, S.doc.w, S.doc.h); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

function strokeBox(st, extra = 4) {
  const bb = st.bb, pad = Math.ceil(st.rad * 2.6 + extra);
  const x0 = clamp(Math.floor(bb.x0 - pad), 0, S.doc.w), y0 = clamp(Math.floor(bb.y0 - pad), 0, S.doc.h);
  const x1 = clamp(Math.ceil(bb.x1 + pad), 0, S.doc.w), y1 = clamp(Math.ceil(bb.y1 + pad), 0, S.doc.h);
  return [x0, y0, x1 - x0, y1 - y0];
}
function commitStroke() {
  const st = E.stroke; if (!st || st.kind !== 'spec') return;
  const tl = TOOLS[st.tool], src = E.sets[st.layer];
  const [x0, y0, w, h] = strokeBox(st);
  if (w <= 0 || h <= 0) return;
  gl.useProgram(P_COMMIT.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, E.spare.mrt); gl.viewport(0, 0, S.doc.w, S.doc.h);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, w, h);
  const u = P_COMMIT.u;
  [src.t[0], src.t[1], src.t[2], E.cov, grainTex, E.wet].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
  gl.uniform1i(u.uS0, 0); gl.uniform1i(u.uS1, 1); gl.uniform1i(u.uS2, 2); gl.uniform1i(u.uCov, 3); gl.uniform1i(u.uGrain, 4); gl.uniform1i(u.uWetMap, 5);
  const od = st.od || new Array(12).fill(0);
  gl.uniform4f(u.uC0, od[0], od[1], od[2], od[3]); gl.uniform4f(u.uC1, od[4], od[5], od[6], od[7]); gl.uniform4f(u.uC2, od[8], od[9], od[10], od[11]);
  gl.uniform1i(u.uMode, tl.mode); gl.uniform1f(u.uOp, st.op);
  gl.uniform1f(u.uTooth, PAPERS[S.paper].tooth * (tl.mode === 1 ? 1 : 0.6));
  gl.uniform1f(u.uRad, st.rad * (tl.mode === 1 ? 0.35 : 0.5)); gl.uniform1f(u.uWet, (tl.wet ?? 0) / 100);
  gl.uniform1f(u.uScale, OD_SCALE); gl.uniform2f(u.uDoc, S.doc.w, S.doc.h);
  drawQuad();
  gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0);
}

// --- Papel húmedo: se moja con la acuarela y el agua, y se seca con el tiempo ---
function writeWet(x, y, w, h, amt) {
  if (w <= 0 || h <= 0) return;
  gl.useProgram(P_WETW.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, E.wetF); gl.viewport(0, 0, S.doc.w, S.doc.h);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, E.cov);
  gl.uniform1i(P_WETW.u.uCov, 0); gl.uniform2f(P_WETW.u.uDoc, S.doc.w, S.doc.h); gl.uniform1f(P_WETW.u.uAmt, amt);
  gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
  drawQuad();
  gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.SCISSOR_TEST);
  E.wetLevel = Math.max(E.wetLevel, amt); E.dirty = true;
}
function dryTick(dt) {
  if (E.wetLevel <= 0 || !E.wetF) return;
  const secs = lerp(2.5, 45, ((TOOLS.water.dry ?? 40) / 100) ** 1.3);
  E.wetAcc += dt / secs;
  if (E.wetAcc < 2 / 255) return;
  const d = E.wetAcc; E.wetAcc = 0;
  gl.useProgram(P_SOLID.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, E.wetF); gl.viewport(0, 0, S.doc.w, S.doc.h); gl.disable(gl.SCISSOR_TEST);
  gl.uniform4f(P_SOLID.u.uC, d, d, d, d);
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFunc(gl.ONE, gl.ONE);
  drawQuad();
  gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
  E.wetLevel -= d;
  if (E.wetLevel <= 0) { E.wetLevel = 0; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  E.dirty = true;
}

// --- Pantalla / exportación ---
let DESK = [0.071, 0.082, 0.102], SHADE = [0.03, 0.035, 0.045];
const CURVE_FLAT = new Float32Array(CURVES.flat());
const PROJ_FLAT = PROJ.map(r => new Float32Array(r));
function drawDisplay(target) {
  const u = P_DISP.u; gl.useProgram(P_DISP.p);
  const st = E.stroke;
  const setFor = k => (TR && TR.live[k]) ? TR.live[k] : (st && st.kind === 'spec' && st.layer === k) ? E.spare : E.sets[k];
  const A = setFor('color'), B = setFor('line');
  [A.t[0], A.t[1], A.t[2], B.t[0], B.t[1], B.t[2], E.opqT, E.refT, grainTex, E.wet].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
  ['uA0', 'uA1', 'uA2', 'uB0', 'uB1', 'uB2', 'uOpq', 'uRef', 'uGrain', 'uWet'].forEach((n, i) => gl.uniform1i(u[n], i));
  gl.uniform4fv(u.uCurve, CURVE_FLAT); gl.uniform4fv(u.uPr, PROJ_FLAT[0]); gl.uniform4fv(u.uPg, PROJ_FLAT[1]); gl.uniform4fv(u.uPb, PROJ_FLAT[2]);
  const pl = hexToLin(TINTS[S.tint][1]);
  gl.uniform3f(u.uPaper, pl[0], pl[1], pl[2]); gl.uniform3f(u.uDesk, ...DESK); gl.uniform3f(u.uShade, ...SHADE);
  gl.uniform1f(u.uGrainAmt, S.grain / 100); gl.uniform1f(u.uScale, OD_SCALE);
  const L = S.layers;
  gl.uniform1f(u.uOpA, L.color.vis ? L.color.op : 0); gl.uniform1f(u.uOpB, L.line.vis ? L.line.op : 0); gl.uniform1f(u.uOpQ, L.opq.vis ? L.opq.op : 0);
  gl.uniform1f(u.uRefOp, S.ref.op); gl.uniform1i(u.uHasRef, S.ref.has ? 1 : 0);
  gl.uniform2f(u.uDoc, S.doc.w, S.doc.h);
  if (!target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, glc.width, glc.height);
    gl.uniform2f(u.uScreen, glc.width, glc.height); gl.uniform1i(u.uFlip, 1); gl.uniform1i(u.uExport, 0);
    gl.uniformMatrix3fv(u.uInv, false, invMatrix());
  } else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.f); gl.viewport(0, 0, target.w, target.h);
    gl.uniform2f(u.uScreen, target.w, target.h); gl.uniform1i(u.uFlip, 0); gl.uniform1i(u.uExport, 1);
    gl.uniformMatrix3fv(u.uInv, false, target.inv);
  }
  drawQuad(); gl.activeTexture(gl.TEXTURE0);
}
function renderDoc(w = S.doc.w, h = S.doc.h, inv = [1, 0, 0, 0, 1, 0, 0, 0, 1]) {
  const x = tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST), f = fbo([x]);
  drawDisplay({ f, w, h, inv });
  const px = new Uint8Array(w * h * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(x);
  return px;
}
const pickAt = (dx, dy) => { const px = renderDoc(1, 1, [1, 0, 0, 0, 1, 0, dx, dy, 1]); return rgbToHex(px[0], px[1], px[2]); };

/* ---------------------------------------------------------------------
   5. HISTORIAL
   --------------------------------------------------------------------- */
const H = { list: [], idx: -1, MAX: 40, BUDGET: 36e6 };
function regionTex(w, h) { const x = [0, 1, 2].map(() => tex(w, h, IFMT, gl.RGBA, TYPE, gl.NEAREST)); return { t: x, one: x.map(y => fbo([y])), w, h }; }
function freeEntry(e) {
  if (e.kind === 'spec') for (const r of [e.before, e.after]) if (r) { r.t.forEach(x => gl.deleteTexture(x)); r.one.forEach(x => gl.deleteFramebuffer(x)); }
  if (e.kind === 'multi') e.items.forEach(freeEntry);
}
function pushHistory(e, parent) {
  if (parent && H.idx === H.list.length - 1 && H.list[H.idx] === parent) {   // el escurrimiento se deshace junto con su trazo
    const m = { kind: 'multi', items: [parent, e], px: (parent.px || 0) + (e.px || 0) };
    H.list[H.idx] = m; updUndo(); scheduleSave(); return m;
  }
  while (H.list.length - 1 > H.idx) freeEntry(H.list.pop());
  H.list.push(e); H.idx++;
  let px = H.list.reduce((s, x) => s + (x.px || 0), 0);
  while (H.list.length > H.MAX || (px > H.BUDGET && H.list.length > 1)) { const x = H.list.shift(); px -= x.px || 0; freeEntry(x); H.idx--; }
  updUndo(); scheduleSave(); return e;
}
function specEntry(layer, a, b, x, y, w, h) {
  const before = regionTex(w, h), after = regionTex(w, h);
  for (let i = 0; i < 3; i++) { blit(a.one[i], before.one[i], x, y, w, h, 0, 0); blit(b.one[i], after.one[i], x, y, w, h, 0, 0); }
  return { kind: 'spec', layer, x, y, w, h, before, after, px: w * h * 2 };
}
function cropImage(img, x, y, w, h) {
  const out = new ImageData(w, h);
  for (let r = 0; r < h; r++) out.data.set(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4), r * w * 4);
  return out;
}
function applyEntry(e, after) {
  if (e.kind === 'multi') { (after ? e.items : [...e.items].reverse()).forEach(x => applyEntry(x, after)); return; }
  if (e.kind === 'spec') { const r = after ? e.after : e.before, set = E.sets[e.layer]; for (let i = 0; i < 3; i++) blit(r.one[i], set.one[i], 0, 0, e.w, e.h, e.x, e.y); }
  if (e.kind === 'opq') { E.opqX.putImageData(after ? e.after : e.before, e.x, e.y); uploadOpq(e.x, e.y, e.w, e.h); }
}
function settle() { finishDrips(); if (TXT.open) commitText(); }
function undo() {
  if (E.stroke && !E.stroke.synthetic) return;
  if (TR) { trCancel(); return; }
  settle();
  if (H.idx < 0) return;
  applyEntry(H.list[H.idx--], false); E.dirty = true; updUndo(); scheduleSave(); toast(t('Deshacer'));
}
function redo() {
  if (E.stroke && !E.stroke.synthetic) return;
  if (TR) return;
  settle();
  if (H.idx >= H.list.length - 1) return;
  applyEntry(H.list[++H.idx], true); E.dirty = true; updUndo(); scheduleSave(); toast(t('Rehacer'));
}
function clearHistory() { H.list.forEach(freeEntry); H.list = []; H.idx = -1; updUndo(); }
function updUndo() {
  const u = H.idx < 0 && !TR, r = H.idx >= H.list.length - 1;
  $('btnUndo').disabled = $('fUndo').disabled = u; $('btnRedo').disabled = $('fRedo').disabled = r;
  $('histN').textContent = (H.idx + 1) + ' / ' + H.list.length;
}
function repeatBtn(el, fn) {   // mantener presionado = varios pasos seguidos
  let t1 = 0, t2 = 0;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); fn(); t1 = setTimeout(() => { t2 = setInterval(fn, 110); }, 450); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => el.addEventListener(k, stop));
  el.addEventListener('click', e => { if (e.detail === 0) fn(); });
}

/* ---------------------------------------------------------------------
   6. VISTA
   --------------------------------------------------------------------- */
let DPR = 1, SW = 1, SH = 1;
function resizeCanvas() {
  const r = $('stage').getBoundingClientRect();
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  SW = r.width; SH = r.height;
  for (const c of [glc, ovc]) { c.width = Math.max(1, Math.round(SW * DPR)); c.height = Math.max(1, Math.round(SH * DPR)); }
  CR.dirty = true; E.dirty = true; drawOverlay(); placeTextBox();
}
const docToScreen = (x, y) => { const v = S.view, c = Math.cos(v.r), s = Math.sin(v.r); return [(c * x - s * y) * v.s + v.tx, (s * x + c * y) * v.s + v.ty]; };
const screenToDoc = (x, y) => { const v = S.view, c = Math.cos(v.r), s = Math.sin(v.r), X = (x - v.tx) / v.s, Y = (y - v.ty) / v.s; return [c * X + s * Y, -s * X + c * Y]; };
function invMatrix() {
  const v = S.view, c = Math.cos(v.r), s = Math.sin(v.r), k = 1 / (v.s * DPR);
  return [c * k, -s * k, 0, s * k, c * k, 0, -(c * v.tx + s * v.ty) / v.s, (s * v.tx - c * v.ty) / v.s, 1];
}
function fitView() {
  const pad = 28, bottom = 76;
  const s = Math.min((SW - pad * 2) / S.doc.w, (SH - pad - bottom) / S.doc.h);
  S.view = { s, r: 0, tx: (SW - S.doc.w * s) / 2, ty: pad + (SH - pad - bottom - S.doc.h * s) / 2 };
  viewChanged();
}
function zoomAt(f, sx, sy) {
  const v = S.view, ns = clamp(v.s * f, 0.05, 16), k = ns / v.s;
  v.tx = sx - (sx - v.tx) * k; v.ty = sy - (sy - v.ty) * k; v.s = ns; viewChanged();
}
function viewChanged() { $('zoomLbl').textContent = Math.round(S.view.s * 100) + '%'; E.dirty = true; CR.dirty = true; drawOverlay(); placeTextBox(); }
const gravityDoc = () => [Math.sin(S.view.r), Math.cos(S.view.r)];   // "hacia abajo de la pantalla", en coordenadas de la hoja

/* ---------------------------------------------------------------------
   7. SONIDO: roce de la punta sobre el papel (sintetizado)
   --------------------------------------------------------------------- */
const SOUND = {
  chisel: { hp: 380, bp: 2100, q: 0.7, lp: 7000, lvl: 0.5, sq: 0.07, sqf: 1850 },
  brush: { hp: 300, bp: 1500, q: 0.6, lp: 5200, lvl: 0.36, sq: 0.035, sqf: 1500 },
  water: { hp: 90, bp: 520, q: 0.45, lp: 1500, lvl: 0.55, sq: 0 },
  blend: { hp: 90, bp: 460, q: 0.45, lp: 1200, lvl: 0.4, sq: 0 },
  fine03: { hp: 1600, bp: 5200, q: 1.3, lp: 11000, lvl: 0.3, sq: 0 },
  fine05: { hp: 1300, bp: 4300, q: 1.1, lp: 10000, lvl: 0.36, sq: 0 },
  opaque: { hp: 700, bp: 2700, q: 0.9, lp: 8000, lvl: 0.32, sq: 0.03, sqf: 2300 },
  eraser: { hp: 140, bp: 850, q: 0.75, lp: 3200, lvl: 0.85, sq: 0 },
};
const SND = { ctx: null, spd: 0, last: null, prof: null };
function sndInit() {
  if (SND.ctx || !S.snd.on) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    const c = new AC(); SND.ctx = c;
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {        // ruido rosado + chasquidos del grano
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18 + (Math.random() < 0.0025 ? (Math.random() - 0.5) * 1.4 : 0);
    }
    SND.buf = buf;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass';
    const bp = c.createBiquadFilter(); bp.type = 'peaking'; bp.gain.value = 9;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass';
    const g = c.createGain(); g.gain.value = 0;
    const master = c.createGain(); master.gain.value = S.snd.vol;
    src.connect(hp); hp.connect(bp); bp.connect(lp); lp.connect(g); g.connect(master); master.connect(c.destination);
    const osc = c.createOscillator(); osc.type = 'triangle'; osc.frequency.value = 1800;
    const sg = c.createGain(); sg.gain.value = 0;
    osc.connect(sg); sg.connect(master);
    src.start(); osc.start();
    Object.assign(SND, { hp, bp, lp, g, master, osc, sg });
  } catch { SND.ctx = null; }
}
function sndStart(tool) {
  if (!S.snd.on) return;
  sndInit(); if (!SND.ctx) return;
  if (SND.ctx.state === 'suspended') SND.ctx.resume();
  const p = SOUND[tool]; SND.prof = p; SND.spd = 0; SND.last = null;
  if (!p) return;
  const tooth = PAPERS[S.paper].tooth, now = SND.ctx.currentTime;
  SND.hp.frequency.setValueAtTime(p.hp, now);
  SND.bp.frequency.setValueAtTime(p.bp * (1 - 0.25 * tooth), now); SND.bp.Q.setValueAtTime(p.q, now);
  SND.lp.frequency.setValueAtTime(p.lp * (1 - 0.2 * tooth), now);
}
function sndMove(e, p) {
  if (!SND.ctx || !SND.prof) return;
  const now = performance.now(), pos = [e.clientX, e.clientY];
  if (SND.last) {
    const dt = Math.max(1, now - SND.last[2]), v = Math.hypot(pos[0] - SND.last[0], pos[1] - SND.last[1]) / dt;
    SND.spd = SND.spd * 0.6 + v * 0.4;
  }
  SND.last = [pos[0], pos[1], now];
  const pr = SND.prof, tooth = PAPERS[S.paper].tooth, ct = SND.ctx.currentTime;
  const sp = clamp(SND.spd / 1.4);
  const lvl = pr.lvl * Math.pow(sp, 0.75) * (0.35 + 0.65 * p) * (0.75 + 0.5 * tooth) * (0.85 + Math.random() * 0.3);
  SND.g.gain.setTargetAtTime(lvl, ct, 0.025);
  SND.bp.frequency.setTargetAtTime(pr.bp * (1 - 0.25 * tooth) * (0.85 + 0.35 * sp), ct, 0.05);
  if (pr.sq) {      // chirrido del fieltro sobre papel liso, a velocidad alta
    const on = SND.spd > 0.7 && Math.random() < 0.35 ? 1 : 0.15;
    SND.sg.gain.setTargetAtTime(pr.sq * clamp((SND.spd - 0.7) / 1.6) * on * (1 - tooth), ct, 0.04);
    SND.osc.frequency.setTargetAtTime(pr.sqf * (0.92 + 0.25 * sp), ct, 0.03);
  }
}
function sndEnd() {
  if (!SND.ctx) return;
  const ct = SND.ctx.currentTime;
  SND.g.gain.setTargetAtTime(0, ct, 0.04); SND.sg.gain.setTargetAtTime(0, ct, 0.03); SND.prof = null;
}
function sndBurst(kind) {   // sacudir boronas o gota que cae
  if (!S.snd.on) return; sndInit(); if (!SND.ctx) return;
  const c = SND.ctx, now = c.currentTime, s = c.createBufferSource(); s.buffer = SND.buf;
  const f = c.createBiquadFilter(), g = c.createGain();
  if (kind === 'shake') { f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(900, now); f.frequency.exponentialRampToValueAtTime(3800, now + 0.35); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.55, now + 0.05); g.gain.exponentialRampToValueAtTime(0.001, now + 0.45); }
  else { f.type = 'lowpass'; f.frequency.value = 700; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.18, now + 0.08); g.gain.exponentialRampToValueAtTime(0.001, now + 0.9); }
  s.connect(f); f.connect(g); g.connect(SND.master); s.start(now, Math.random()); s.stop(now + 1);
}
function setSound(on) {
  S.snd.on = on; store.set('sound', on);
  if (on) sndInit(); else if (SND.ctx) sndEnd();
  syncSoundUI();
}

/* ---------------------------------------------------------------------
   8. BORONAS DE GOMA
   --------------------------------------------------------------------- */
const CR = { list: [], cache: document.createElement('canvas'), dirty: true, anim: null, acc: 0 };
function crumbColor() {
  const k = Math.random() * Math.random() * 0.55, a = [240, 237, 232], b = [172, 168, 162];
  return rgbToHex(...a.map((v, i) => lerp(v, b[i], k)));
}
function spawnCrumbs(x, y, dx, dy, size) {
  const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, r = size / 2;
  const n = 1 + (Math.random() < 0.5) + (Math.random() < 0.18);
  for (let i = 0; i < n; i++) {
    const side = Math.random() * 2 - 1, ahead = rnd(0.1, 0.9);
    const l = clamp(size * rnd(0.07, 0.22), 2.5, 26);
    CR.list.push({ x: x - uy * side * r * 1.15 + ux * r * ahead, y: y + ux * side * r * 1.15 + uy * r * ahead,
      a: Math.atan2(uy, ux) + rnd(-0.8, 0.8), l, w: l * rnd(0.3, 0.46), c: crumbColor(), k: rnd(-0.45, 0.45) });
  }
  if (CR.list.length > 1800) CR.list.splice(0, CR.list.length - 1800);
  CR.dirty = true; updShake();
}
function drawCrumb(c, k, alpha = 1) {
  const [sx, sy] = docToScreen(c.x, c.y), s = S.view.s;
  if (sx < -40 || sy < -40 || sx > SW + 40 || sy > SH + 40) return;
  const L = c.l * s, W = Math.max(1, c.w * s), a = c.a + S.view.r, cx = Math.cos(a) * L / 2, cy = Math.sin(a) * L / 2;
  const mx = -Math.sin(a) * c.k * L, my = Math.cos(a) * c.k * L;
  k.globalAlpha = alpha;
  k.lineCap = 'round';
  // sombra
  k.strokeStyle = 'rgba(40,32,22,.22)'; k.lineWidth = W * 1.05;
  k.beginPath(); k.moveTo(sx - cx + 0.6 * s + 0.5, sy - cy + 1.1 * s + 0.6); k.quadraticCurveTo(sx + mx + 0.6 * s + 0.5, sy + my + 1.1 * s + 0.6, sx + cx + 0.6 * s + 0.5, sy + cy + 1.1 * s + 0.6); k.stroke();
  // cuerpo de caucho
  k.strokeStyle = c.c; k.lineWidth = W;
  k.beginPath(); k.moveTo(sx - cx, sy - cy); k.quadraticCurveTo(sx + mx, sy + my, sx + cx, sy + cy); k.stroke();
  // brillo
  if (W > 2) { k.strokeStyle = 'rgba(255,255,255,.55)'; k.lineWidth = W * 0.32;
    k.beginPath(); k.moveTo(sx - cx * 0.7, sy - cy * 0.7 - W * 0.18); k.quadraticCurveTo(sx + mx * 0.7, sy + my * 0.7 - W * 0.18, sx + cx * 0.7, sy + cy * 0.7 - W * 0.18); k.stroke(); }
  k.globalAlpha = 1;
}
function renderCrumbCache() {
  const c = CR.cache; if (c.width !== ovc.width || c.height !== ovc.height) { c.width = ovc.width; c.height = ovc.height; }
  const k = c.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); k.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const cr of CR.list) drawCrumb(cr, k);
  CR.dirty = false;
}
function updShake() { const n = CR.list.length; $('btnShake').classList.toggle('on', n > 0); $('shakeN').textContent = n > 99 ? '99+' : n || ''; }
function shakeCrumbs() {
  if (!CR.list.length || CR.anim) return;
  sndBurst('shake');
  const [gx, gy] = gravityDoc();
  for (const c of CR.list) { const sp = rnd(300, 900) / S.view.s; const a = rnd(-0.9, 0.9); c.vx = (gx * Math.cos(a) - gy * Math.sin(a)) * sp + rnd(-80, 80) / S.view.s; c.vy = (gy * Math.cos(a) + gx * Math.sin(a)) * sp; c.va = rnd(-8, 8); }
  const t0 = performance.now(); let last = t0;
  CR.anim = true;
  (function step(now) {
    const p = (now - t0) / 480, dt = (now - last) / 1000; last = now;
    for (const c of CR.list) { c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; }
    CR.alpha = clamp(1 - p);
    drawOverlay();
    if (p < 1) requestAnimationFrame(step);
    else { CR.list = []; CR.anim = null; CR.alpha = 1; CR.dirty = true; updShake(); drawOverlay(); scheduleSave(); }
  })(t0);
}

/* ---------------------------------------------------------------------
   9. ESCURRIMIENTOS DE ACUARELA
   --------------------------------------------------------------------- */
const DR = { queue: [], batch: null };
function spawnDrips(st, entry) {
  const tl = TOOLS.water, amt = (tl.drip ?? 0) / 100;
  if (amt < 0.02 || !st.trail || st.trail.length < 1) return;
  const water = 0.25 + 0.75 * (tl.wet ?? 0) / 100;
  const expected = amt * water * (0.7 + st.len / (tl.size * 3.5)) * 1.7;
  let n = Math.floor(expected + Math.random() * 0.9);
  n = Math.min(8, n); if (n <= 0) return;
  const [gx, gy] = gravityDoc(), drips = [];
  // el agua se junta en el borde inferior del trazo: se prefieren los puntos más "bajos"
  const pts = st.trail.slice().sort((a, b) => (b[0] * gx + b[1] * gy) - (a[0] * gx + a[1] * gy));
  for (let i = 0; i < n; i++) {
    const p = pts[Math.floor(Math.pow(Math.random(), 1.6) * pts.length)], r = p[2] / 2;
    drips.push({ x: p[0] + gx * r * 0.7 + rnd(-0.3, 0.3) * r * -gy, y: p[1] + gy * r * 0.7 + rnd(-0.3, 0.3) * r * gx,
      w: Math.max(2.4, p[2] * rnd(0.2, 0.34)), len: p[2] * rnd(1.2, 5.5) * (0.4 + amt * 1.2) * water,
      d: 0, v: rnd(70, 180), ph: rnd(0, 6.28), wob: rnd(0.15, 0.5), delay: rnd(0.05, 0.6) });
  }
  DR.queue.push({ drips, od: st.od, op: Math.min(1, st.op * 1.15), parent: entry });
}
function beginSynthetic(tool, layer, od, op) {
  const st = E.stroke = { tool, layer, kind: 'spec', synthetic: true, pid: null, bb: { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, rad: 2, op, od };
  copySetRegion(E.sets[layer], E.spare, 0, 0, S.doc.w, S.doc.h); clearCov();
  return st;
}
function dripStamp(x, y, r, a) {
  const st = E.stroke, bb = st.bb; pushStamp(x, y, r, r, 0, a);
  bb.x0 = Math.min(bb.x0, x - r - 2); bb.y0 = Math.min(bb.y0, y - r - 2); bb.x1 = Math.max(bb.x1, x + r + 2); bb.y1 = Math.max(bb.y1, y + r + 2);
  st.rad = Math.max(st.rad, r);
}
function advanceDrips(dt) {
  const b = DR.batch, [gx, gy] = gravityDoc(); let alive = 0;
  for (const d of b.drips) {
    if (d.done) continue;
    alive++;
    if (d.delay > 0) { d.delay -= dt; if (d.delay > 0) continue; }
    const left = d.len - d.d;
    if (left <= 0.5) { dripStamp(d.x, d.y, d.w * 0.62, 1); dripStamp(d.x - gx * d.w * 0.25, d.y - gy * d.w * 0.25, d.w * 0.5, 1); d.done = true; sndBurst('drip'); continue; }
    const v = d.v * Math.pow(left / d.len, 0.55) + 10;
    let step = Math.min(left, v * dt);
    while (step > 0) {
      const s = Math.min(step, Math.max(0.4, d.w * 0.1)); step -= s; d.d += s;
      const wob = Math.sin(d.ph + d.d * 0.07) * d.wob;
      d.x += gx * s - gy * wob * s * 0.35; d.y += gy * s + gx * wob * s * 0.35;
      const f = d.d / d.len, taper = 1.25 - 0.6 * Math.min(1, f / 0.3) + 0.12 * Math.sin(d.d * 0.05 + d.ph);   // sale ancho del charco y se adelgaza
      dripStamp(d.x, d.y, d.w * 0.5 * taper, 0.78);
    }
  }
  if (!alive) { DR.batch = null; endStroke(); }
}
function startDripBatch() {
  const b = DR.queue.shift(); if (!b) return;
  beginSynthetic('drip', 'color', b.od, b.op).parent = b.parent;
  DR.batch = b;
}
function finishDrips() {
  let guard = 0;
  while ((DR.batch || DR.queue.length) && guard++ < 40) {
    if (!DR.batch) { if (E.stroke) return; startDripBatch(); }
    let g2 = 0; while (DR.batch && g2++ < 400) advanceDrips(0.25);
  }
}

/* ---------------------------------------------------------------------
   10. TEXTO
   --------------------------------------------------------------------- */
const TXT = { open: false, doc: null, ang: 0 };
const tb = $('textBox');
function textFont(sz) { const f = FONTS[TOOLS.text.font] || FONTS.tech; return f.css(sz); }
function openText(sx, sy) {
  if (TXT.open) commitText();
  TXT.open = true; TXT.doc = screenToDoc(sx, sy); TXT.ang = -S.view.r;
  tb.value = ''; tb.classList.add('on'); $('textOk').classList.add('on');
  styleTextBox(); placeTextBox();
  tb.focus({ preventScroll: true }); setTimeout(() => tb.focus({ preventScroll: true }), 30);
}
function styleTextBox() {
  const tl = TOOLS.text, f = FONTS[tl.font] || FONTS.tech, fs = tl.size * S.view.s;
  tb.style.font = f.css(fs); tb.style.lineHeight = '1.2';
  tb.style.letterSpacing = (f.ls * fs) + 'px';
  tb.style.color = tl.color; tb.style.opacity = clamp(tl.op / 100 + 0.1);
  tb.style.textTransform = tl.upper ? 'uppercase' : 'none';
  sizeTextBox();
}
function sizeTextBox() {
  const tl = TOOLS.text, fs = tl.size * S.view.s, k = ovx;
  k.save(); k.font = textFont(fs);
  const lines = (tb.value || ' ').split('\n');
  const w = Math.max(...lines.map(l => k.measureText((tl.upper ? l.toUpperCase() : l) || ' ').width)) * (1 + (FONTS[tl.font]?.ls || 0)) + fs * 0.6;
  k.restore();
  tb.style.width = Math.max(fs * 2, w) + 'px'; tb.style.height = (lines.length * fs * 1.2 + 4) + 'px';
}
function placeTextBox() {
  if (!TXT.open) return;
  const [x, y] = docToScreen(...TXT.doc);
  tb.style.left = x + 'px'; tb.style.top = y + 'px';
  styleTextBox();
  const ok = $('textOk'), h = tb.offsetHeight;
  ok.style.left = x + 'px'; ok.style.top = (y + h + 12) + 'px';
}
function closeText() { TXT.open = false; tb.classList.remove('on'); $('textOk').classList.remove('on'); tb.blur(); }
function commitText() {
  if (!TXT.open) return;
  const tl = TOOLS.text, raw = tb.value.replace(/\s+$/, ''); closeText();
  if (!raw.trim()) return;
  const lines = (tl.upper ? raw.toUpperCase() : raw).split('\n'), fs = tl.size, f = FONTS[tl.font] || FONTS.tech;
  const c = E.textC; if (c.width !== S.doc.w || c.height !== S.doc.h) { c.width = S.doc.w; c.height = S.doc.h; }
  const k = c.getContext('2d');
  k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height);
  k.translate(TXT.doc[0], TXT.doc[1]); k.rotate(TXT.ang);
  k.font = f.css(fs); k.textBaseline = 'top'; k.fillStyle = '#fff';
  if ('letterSpacing' in k) k.letterSpacing = (f.ls * fs) + 'px';
  let wMax = 0;
  lines.forEach((l, i) => { k.fillText(l, 0, i * fs * 1.2 + fs * 0.1); wMax = Math.max(wMax, k.measureText(l).width); });
  k.setTransform(1, 0, 0, 1, 0, 0);
  const hT = lines.length * fs * 1.2 + fs * 0.3, ca = Math.cos(TXT.ang), sa = Math.sin(TXT.ang);
  const cs = [[0, 0], [wMax * 1.15, 0], [0, hT], [wMax * 1.15, hT]].map(([x, y]) => [TXT.doc[0] + ca * x - sa * y, TXT.doc[1] + sa * x + ca * y]);
  const st = beginSynthetic('text', 'line', odOf(tl.color), tl.op / 100);
  gl.bindTexture(gl.TEXTURE_2D, E.cov);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  st.bb = { x0: Math.min(...cs.map(p => p[0])), y0: Math.min(...cs.map(p => p[1])), x1: Math.max(...cs.map(p => p[0])), y1: Math.max(...cs.map(p => p[1])) };
  st.rad = 2;
  endStroke();
  addRecent(tl.color);
}
tb.addEventListener('input', sizeTextBox);
tb.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); closeText(); }
  else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitText(); }
});
$('textApply').onclick = commitText; $('textCancel').onclick = closeText;

/* ---------------------------------------------------------------------
   11. TRANSFORMAR (mover, escalar, girar, voltear)
   --------------------------------------------------------------------- */
let TR = null, MARQ = null;
function trMatrix(T = TR) {        // matriz de la zona transformada: p' = M p + e
  const [x0, y0, x1, y1] = T.rect, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const c = Math.cos(T.rot), s = Math.sin(T.rot), SX = T.sx * T.fx, SY = T.sy * T.fy;
  const a = c * SX, b = s * SX, cc = -s * SY, d = c * SY;
  return { a, b, c: cc, d, e: cx + T.tx - (a * cx + cc * cy), f: cy + T.ty - (b * cx + d * cy) };
}
const trApply = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
function trInv(m) { const det = m.a * m.d - m.b * m.c, ia = m.d / det, ib = -m.b / det, ic = -m.c / det, id = m.a / det; return { a: ia, b: ib, c: ic, d: id, e: -(ia * m.e + ic * m.f), f: -(ib * m.e + id * m.f) }; }
function trCorners() { const m = trMatrix(), [x0, y0, x1, y1] = TR.rect; return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => trApply(m, x, y)); }
function trStart(rect) {
  settle();
  if (TR) trCommit();
  const [x0, y0, x1, y1] = [clamp(Math.floor(rect[0]), 0, S.doc.w), clamp(Math.floor(rect[1]), 0, S.doc.h), clamp(Math.ceil(rect[2]), 0, S.doc.w), clamp(Math.ceil(rect[3]), 0, S.doc.h)];
  if (x1 - x0 < 4 || y1 - y0 < 4) return;
  const layers = S.selScope === 'all' ? ['color', 'line', 'opq'] : [S.activeLayer];
  const live = {};
  try { for (const k of layers) if (k !== 'opq') live[k] = makeSet(S.doc.w, S.doc.h); }
  catch { for (const k in live) freeSet(live[k]); toast(t('No hay memoria suficiente para transformar')); return; }
  TR = { rect: [x0, y0, x1, y1], layers, live, tx: 0, ty: 0, sx: 1, sy: 1, fx: 1, fy: 1, rot: 0, needs: true, drag: null };
  if (layers.includes('opq')) {
    TR.opqSnap = E.opqX.getImageData(0, 0, S.doc.w, S.doc.h);
    const f = document.createElement('canvas'); f.width = x1 - x0; f.height = y1 - y0;
    f.getContext('2d').drawImage(E.opqC, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
    TR.opqFloat = f;
  }
  $('selApply').disabled = false; updUndo(); drawOverlay();
}
function trUpdate() {
  if (!TR) return;
  const m = trMatrix(), iv = trInv(m), u = P_PASTE.u;
  for (const k in TR.live) {
    const src = E.sets[k];
    gl.useProgram(P_PASTE.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, TR.live[k].mrt); gl.viewport(0, 0, S.doc.w, S.doc.h); gl.disable(gl.SCISSOR_TEST);
    src.t.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.uniform1i(u.uS0, 0); gl.uniform1i(u.uS1, 1); gl.uniform1i(u.uS2, 2);
    gl.uniform4f(u.uRect, ...TR.rect); gl.uniform2f(u.uDoc, S.doc.w, S.doc.h);
    gl.uniformMatrix3fv(u.uInvT, false, [iv.a, iv.b, 0, iv.c, iv.d, 0, iv.e, iv.f, 1]);
    drawQuad(); gl.activeTexture(gl.TEXTURE0);
  }
  if (TR.opqSnap) {
    const k = E.opqX, [x0, y0, x1, y1] = TR.rect;
    k.putImageData(TR.opqSnap, 0, 0); k.clearRect(x0, y0, x1 - x0, y1 - y0);
    k.save(); k.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); k.imageSmoothingQuality = 'high'; k.drawImage(TR.opqFloat, x0, y0); k.restore();
    uploadOpq();
  }
  TR.needs = false; E.dirty = true;
}
const trIdentity = () => TR && !TR.tx && !TR.ty && TR.sx === 1 && TR.sy === 1 && TR.fx === 1 && TR.fy === 1 && !TR.rot;
function trCommit() {
  if (!TR) return;
  if (trIdentity()) { trCancel(); return; }
  if (TR.needs) trUpdate();
  const cs = trCorners(), [rx0, ry0, rx1, ry1] = TR.rect;
  const x0 = clamp(Math.floor(Math.min(rx0, ...cs.map(p => p[0])) - 3), 0, S.doc.w), y0 = clamp(Math.floor(Math.min(ry0, ...cs.map(p => p[1])) - 3), 0, S.doc.h);
  const x1 = clamp(Math.ceil(Math.max(rx1, ...cs.map(p => p[0])) + 3), 0, S.doc.w), y1 = clamp(Math.ceil(Math.max(ry1, ...cs.map(p => p[1])) + 3), 0, S.doc.h);
  const w = x1 - x0, h = y1 - y0, items = [];
  for (const k in TR.live) { items.push(specEntry(k, E.sets[k], TR.live[k], x0, y0, w, h)); freeSet(E.sets[k]); E.sets[k] = TR.live[k]; }
  if (TR.opqSnap && w > 0 && h > 0) items.push({ kind: 'opq', x: x0, y: y0, w, h, before: cropImage(TR.opqSnap, x0, y0, w, h), after: E.opqX.getImageData(x0, y0, w, h), px: w * h / 3 });
  TR = null;
  if (items.length) pushHistory({ kind: 'multi', items, px: items.reduce((s, i) => s + i.px, 0) });
  E.dirty = true; updUndo(); drawOverlay();
}
function trCancel() {
  if (!TR) return;
  for (const k in TR.live) freeSet(TR.live[k]);
  if (TR.opqSnap) { E.opqX.putImageData(TR.opqSnap, 0, 0); uploadOpq(); }
  TR = null; E.dirty = true; updUndo(); drawOverlay();
}
function trHandles() {
  const cs = trCorners().map(p => docToScreen(...p)), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ctr = mid(cs[0], cs[2]), top = mid(cs[0], cs[1]);
  const dv = [top[0] - ctr[0], top[1] - ctr[1]], dl = Math.hypot(...dv) || 1;
  return { cs, ctr, list: [
    ['rot', [top[0] + dv[0] / dl * 34, top[1] + dv[1] / dl * 34], 0, 0],
    ['nw', cs[0], -1, -1], ['ne', cs[1], 1, -1], ['se', cs[2], 1, 1], ['sw', cs[3], -1, 1],
    ['n', top, 0, -1], ['e', mid(cs[1], cs[2]), 1, 0], ['s', mid(cs[2], cs[3]), 0, 1], ['w', mid(cs[3], cs[0]), -1, 0]] };
}
function trHit(sx, sy) {
  const hs = trHandles();
  for (const [id, p, ux, uy] of hs.list) if (Math.hypot(p[0] - sx, p[1] - sy) < 22) return { id, ux, uy };
  const iv = trInv(trMatrix()), [dx, dy] = screenToDoc(sx, sy), [qx, qy] = trApply(iv, dx, dy), [x0, y0, x1, y1] = TR.rect;
  if (qx >= x0 && qx <= x1 && qy >= y0 && qy <= y1) return { id: 'move' };
  return null;
}
function trDrag(dx, dy, shift) {
  const D = TR.drag, o = D.o;
  if (D.id === 'move') { TR.tx = o.tx + dx - D.p0[0]; TR.ty = o.ty + dy - D.p0[1]; }
  else if (D.id === 'rot') {
    const c = D.c, a0 = Math.atan2(D.p0[1] - c[1], D.p0[0] - c[0]), a1 = Math.atan2(dy - c[1], dx - c[0]);
    let r = o.rot + a1 - a0; if (shift) r = Math.round(r / (Math.PI / 12)) * (Math.PI / 12);
    TR.rot = r;
  } else {
    const [x0, y0, x1, y1] = TR.rect, w0 = x1 - x0, h0 = y1 - y0, W = w0 * o.sx, Hh = h0 * o.sy;
    const cr = Math.cos(o.rot), sr = Math.sin(o.rot), C = [(x0 + x1) / 2 + o.tx, (y0 + y1) / 2 + o.ty];
    const ux = D.ux, uy = D.uy;
    const O = [C[0] + cr * (-ux * W / 2) - sr * (-uy * Hh / 2), C[1] + sr * (-ux * W / 2) + cr * (-uy * Hh / 2)];
    const vx = dx - O[0], vy = dy - O[1], lx = cr * vx + sr * vy, ly = -sr * vx + cr * vy;
    let nW = ux ? Math.max(4, ux * lx) : W, nH = uy ? Math.max(4, uy * ly) : Hh;
    if (ux && uy && !shift) { const k = Math.max(0.01, (ux * lx * W + uy * ly * Hh) / (W * W + Hh * Hh)); nW = W * k; nH = Hh * k; }
    TR.sx = nW / w0; TR.sy = nH / h0;
    const ox = ux * nW / 2, oy = uy * nH / 2;
    TR.tx = O[0] + cr * ox - sr * oy - (x0 + x1) / 2; TR.ty = O[1] + sr * ox + cr * oy - (y0 + y1) / 2;
  }
  TR.needs = true; drawOverlay();
}
function drawTransform(c) {
  if (MARQ) {
    const [x0, y0] = MARQ.a, [x1, y1] = MARQ.b, ps = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => docToScreen(...p));
    c.setLineDash([6, 5]); c.lineWidth = 1.5; c.strokeStyle = '#f5a524';
    c.beginPath(); ps.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); c.setLineDash([]);
  }
  if (!TR) return;
  const hs = trHandles();
  c.lineWidth = 1.5; c.strokeStyle = '#f5a524'; c.setLineDash([7, 5]);
  c.beginPath(); hs.cs.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); c.setLineDash([]);
  const rot = hs.list[0][1], top = hs.list[5][1];
  c.beginPath(); c.moveTo(...top); c.lineTo(...rot); c.stroke();
  for (const [id, p] of hs.list) {
    c.beginPath();
    if (id === 'rot') c.arc(p[0], p[1], 8, 0, 7); else c.rect(p[0] - 6, p[1] - 6, 12, 12);
    c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#d98a0b'; c.stroke();
  }
}

/* ---------------------------------------------------------------------
   12. ENTRADA: lápiz, mouse y dedos
   --------------------------------------------------------------------- */
const pointers = new Map();
let gesture = null, spaceDown = false, shiftDown = false, hover = null, lastPenTime = 0;

function pressureOf(e) {
  if (e.pointerType === 'pen') { const p = e.pressure > 0 ? e.pressure : 0.02; return clamp(S.pr.min + (1 - S.pr.min) * Math.pow(p, S.pr.curve)); }
  if (e.pointerType === 'touch') return 0.75;
  return 0.8;
}
function tiltAngle(e) {
  if (e.pointerType !== 'pen' || !S.pr.tilt) return null;
  if (typeof e.azimuthAngle === 'number' && (e.altitudeAngle ?? Math.PI / 2) < 1.45) return e.azimuthAngle - S.view.r + Math.PI / 2;
  if (e.tiltX || e.tiltY) return Math.atan2(e.tiltY, e.tiltX) - S.view.r + Math.PI / 2;
  return null;
}
function localXY(e) { const r = glc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
const DRAW_TOOLS = ['chisel', 'brush', 'water', 'blend', 'fine03', 'fine05', 'opaque', 'eraser'];

glc.addEventListener('pointerdown', e => {
  try { glc.setPointerCapture(e.pointerId); } catch { }
  const [sx, sy] = localXY(e);
  if (e.pointerType === 'pen') { S.penSeen = true; lastPenTime = performance.now(); }
  if (e.pointerType === 'touch' && !(S.pr.finger && !S.penSeen && pointers.size === 0 && !(E.stroke && !E.stroke.synthetic))) {
    if (E.stroke && E.stroke.pointerType === 'touch') cancelStroke();
    if (MARQ) MARQ = null;
    pointers.set(e.pointerId, { x: sx, y: sy, x0: sx, y0: sy });
    startGesture(); return;
  }
  if (e.pointerType === 'touch' && performance.now() - lastPenTime < 600) return;
  if (E.stroke && !E.stroke.synthetic) return;
  if (e.button === 1 || spaceDown || S.tool === 'hand') { gesture = { pan: true, sx, sy, tx: S.view.tx, ty: S.view.ty }; $('stage').classList.add('panning'); return; }
  if (e.button === 2 || (e.pointerType === 'pen' && (e.buttons & 2))) { doPick(sx, sy); return; }
  const [dx, dy] = screenToDoc(sx, sy);
  if (S.guides.on && S.guides.edit) { const vp = nearVP(sx, sy); if (vp) { gesture = { vp }; return; } }
  if (S.tool === 'picker') { doPick(sx, sy); return; }
  if (S.tool === 'text') { e.preventDefault(); settle(); openText(sx, sy); return; }
  if (S.tool === 'place') { if (LIB.item) placeImage(LIB.item, dx, dy); return; }
  if (S.tool === 'material') { if (!MAT.st) matBegin(dx, dy, pressureOf(e), e.pointerId); return; }
  if (S.tool === 'select') {
    if (TR) {
      const h = trHit(sx, sy);
      if (h) { const cs = trCorners(); TR.drag = { ...h, p0: [dx, dy], o: { tx: TR.tx, ty: TR.ty, sx: TR.sx, sy: TR.sy, rot: TR.rot }, c: [(cs[0][0] + cs[2][0]) / 2, (cs[0][1] + cs[2][1]) / 2] }; return; }
      trCommit();
    }
    MARQ = { a: [dx, dy], b: [dx, dy] }; return;
  }
  if (!DRAW_TOOLS.includes(S.tool) && !(e.pointerType === 'pen' && (e.buttons & 32))) return;
  settle();
  if (E.stroke) return;
  const eraserEnd = e.pointerType === 'pen' && (e.buttons & 32);
  beginStroke(eraserEnd ? 'eraser' : S.tool, dx, dy, pressureOf(e), tiltAngle(e), e.pointerType, e.pointerId);
  if (E.stroke) { sndStart(E.stroke.tool); sndMove(e, pressureOf(e)); }
});
glc.addEventListener('pointermove', e => {
  const [sx, sy] = localXY(e);
  if (e.pointerType === 'pen') lastPenTime = performance.now();
  if (pointers.has(e.pointerId)) { const p = pointers.get(e.pointerId); p.x = sx; p.y = sy; moveGesture(); return; }
  if (gesture && gesture.pan) { S.view.tx = gesture.tx + sx - gesture.sx; S.view.ty = gesture.ty + sy - gesture.sy; viewChanged(); return; }
  if (gesture && gesture.vp) { S.guides.vp[gesture.vp] = screenToDoc(sx, sy); drawOverlay(); return; }
  hover = { x: sx, y: sy, type: e.pointerType, ang: tiltAngle(e) };
  if (MARQ && (e.buttons & 1)) { MARQ.b = screenToDoc(sx, sy); drawOverlay(); return; }
  if (MAT.st && MAT.st.pid === e.pointerId) { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const ev of (evs.length ? evs : [e])) { const [x, y] = localXY(ev); const [mx, my] = screenToDoc(x, y); matMove(mx, my, pressureOf(ev)); } return; }
  if (TR && TR.drag) { const [dx, dy] = screenToDoc(sx, sy); trDrag(dx, dy, e.shiftKey || shiftDown); return; }
  const st = E.stroke;
  if (st && !st.synthetic && st.pid === e.pointerId) {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) { const [x, y] = localXY(ev); const [dx, dy] = screenToDoc(x, y); addPoint(dx, dy, pressureOf(ev), tiltAngle(ev)); }
    sndMove(e, pressureOf(e));
  }
  drawOverlay();
});
const endPtr = e => {
  if (pointers.has(e.pointerId)) { endGesture(e); return; }
  if (gesture) { gesture = null; $('stage').classList.remove('panning'); if (S.guides.edit) savePrefs(); return; }
  if (MARQ) { const m = MARQ; MARQ = null; trStart([Math.min(m.a[0], m.b[0]), Math.min(m.a[1], m.b[1]), Math.max(m.a[0], m.b[0]), Math.max(m.a[1], m.b[1])]); drawOverlay(); return; }
  if (TR && TR.drag) { TR.drag = null; return; }
  if (MAT.st && MAT.st.pid === e.pointerId) { matEnd(); return; }
  if (E.stroke && !E.stroke.synthetic && E.stroke.pid === e.pointerId) endStroke();
};
glc.addEventListener('pointerup', endPtr);
glc.addEventListener('pointercancel', e => { if (E.stroke && !E.stroke.synthetic && E.stroke.pid === e.pointerId) cancelStroke(); else endPtr(e); });
glc.addEventListener('pointerleave', () => { hover = null; drawOverlay(); });
glc.addEventListener('contextmenu', e => e.preventDefault());
glc.addEventListener('wheel', e => {
  e.preventDefault();
  const [sx, sy] = localXY(e);
  const mouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50);
  if (e.ctrlKey || e.metaKey || (mouseWheel && !e.shiftKey)) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey && !mouseWheel ? 0.012 : 0.0022) * (e.deltaMode === 1 ? 33 : 1)), sx, sy);
  else { S.view.tx -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; S.view.ty -= e.shiftKey && !e.deltaX ? 0 : e.deltaY; viewChanged(); }
}, { passive: false });

function startGesture() {
  const pts = [...pointers.values()];
  gesture = { touch: true, view: { ...S.view }, pts: pts.map(p => ({ ...p })), maxN: Math.max(gesture?.maxN || 0, pts.length), t0: gesture?.t0 || performance.now(), moved: gesture?.moved || false };
}
function moveGesture() {
  if (!gesture || !gesture.touch) return;
  const pts = [...pointers.values()], g0 = gesture.pts;
  if (pts.some(p => Math.hypot(p.x - p.x0, p.y - p.y0) > 12)) gesture.moved = true;
  const v0 = gesture.view;
  if (pts.length === 1 && g0.length === 1) { S.view.tx = v0.tx + pts[0].x - g0[0].x; S.view.ty = v0.ty + pts[0].y - g0[0].y; }
  else if (pts.length >= 2 && g0.length >= 2) {
    const a0 = g0[0], b0 = g0[1], a1 = pts[0], b1 = pts[1];
    const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1;
    const dr = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x);
    const mx0 = (a0.x + b0.x) / 2, my0 = (a0.y + b0.y) / 2, mx1 = (a1.x + b1.x) / 2, my1 = (a1.y + b1.y) / 2;
    const ns = clamp(v0.s * d1 / d0, 0.05, 16), kk = ns / v0.s, c = Math.cos(dr), s = Math.sin(dr), ox = v0.tx - mx0, oy = v0.ty - my0;
    S.view = { s: ns, r: v0.r + dr, tx: mx1 + (c * ox - s * oy) * kk, ty: my1 + (s * ox + c * oy) * kk };
  }
  viewChanged();
}
function endGesture(e) {
  pointers.delete(e.pointerId);
  if (pointers.size === 0) {
    const g = gesture; gesture = null;
    if (g && !g.moved && performance.now() - g.t0 < 300) { if (g.maxN === 2) undo(); else if (g.maxN === 3) redo(); }
    const r = S.view.r, n = Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(r - n) < 0.06) { const [dx, dy] = screenToDoc(SW / 2, SH / 2); S.view.r = n; const [nx, ny] = docToScreen(dx, dy); S.view.tx += SW / 2 - nx; S.view.ty += SH / 2 - ny; viewChanged(); }
  } else startGesture();
}
function doPick(sx, sy) {
  const [dx, dy] = screenToDoc(sx, sy);
  if (dx < 0 || dy < 0 || dx > S.doc.w || dy > S.doc.h) return;
  const hex = pickAt(dx, dy);
  setColor(hex, 'Muestra del dibujo');
  toast(t('Color tomado') + ' ' + hex.toUpperCase());
  if (S.tool === 'picker') selectTool(S.prevTool);
}

/* --- Trazo --- */
function beginStroke(toolId, x, y, p, ang, ptype, pid) {
  const tl = TOOLS[toolId], layer = tl.layer || S.activeLayer;
  if (!S.layers[layer].vis) { toast(t('La capa está oculta')); return; }
  if (toolId === 'blend' && layer === 'opq') { toast(t('El agua funciona en las capas de tinta')); return; }
  const st = E.stroke = { tool: toolId, layer, kind: layer === 'opq' ? 'opq' : 'spec', pid, pointerType: ptype, straight: S.straight || shiftDown,
    last: null, sm: [x, y], acc: 0, seed: Math.random(), rad: tl.size / 2, op: tl.op / 100, bb: { x0: x, y0: y, x1: x, y1: y }, start: [x, y], p0: p, ang0: ang, trail: [], len: 0, prevPt: [x, y] };
  if (st.kind === 'spec') {
    st.od = tl.mode === 2 || tl.mode === 3 ? null : odOf(tl.color);
    copySetRegion(E.sets[layer], E.spare, 0, 0, S.doc.w, S.doc.h);
    clearCov();
  } else st.snap = E.opqX.getImageData(0, 0, S.doc.w, S.doc.h);
  CR.acc = 0;
  addPoint(x, y, p, ang, true);
  E.dirty = true;
}
function addPoint(x, y, p, ang, first) {
  const st = E.stroke; if (!st) return;
  const dl = Math.hypot(x - st.prevPt[0], y - st.prevPt[1]);
  if (st.tool === 'eraser' && TOOLS.eraser.crumbs && !first) {     // la goma suelta boronas al frotar
    CR.acc += dl;
    if (CR.acc > TOOLS.eraser.size * 0.85) { spawnCrumbs(x, y, x - st.prevPt[0], y - st.prevPt[1], TOOLS.eraser.size); CR.acc = 0; }
  }
  st.len += dl; st.prevPt = [x, y];
  if (st.straight) { st.end = [x, y]; st.endP = p; st.endAng = ang; redoStraight(); return; }
  const k = first ? 1 : 1 - S.pr.stab;
  st.sm = [st.sm[0] + (x - st.sm[0]) * k, st.sm[1] + (y - st.sm[1]) * k];
  const pt = { x: st.sm[0], y: st.sm[1], p, ang };
  if (!st.last) { stampAt(pt); st.last = pt; return; }
  const a = st.last, d = Math.hypot(pt.x - a.x, pt.y - a.y), step = stampStep(Math.min(a.p, pt.p));
  let s = st.acc;
  while (s + step <= d) { s += step; const q = s / d; stampAt({ x: lerp(a.x, pt.x, q), y: lerp(a.y, pt.y, q), p: lerp(a.p, pt.p, q), ang: pt.ang ?? a.ang }); }
  st.acc = s - d; st.last = pt;
}
function sizeF(tl, p) {
  if (tl.shape === 0) return S.pr.size ? 0.7 + 0.3 * p : 1;
  if (tl.shape === 2) return S.pr.size ? 0.55 + 0.45 * p : 1;
  return S.pr.size ? 0.25 + 0.75 * p : 1;
}
function stampStep(p) {
  const tl = TOOLS[E.stroke.tool], sz = tl.size * sizeF(tl, p);
  if (tl.shape === 0) return Math.max(0.35, sz * 0.054);
  if (tl.shape === 2) return Math.max(0.25, sz * 0.18);
  return Math.max(0.4, sz * 0.08);
}
function stampAt(pt) {
  const st = E.stroke, tl = TOOLS[st.tool];
  const sz = tl.size * sizeF(tl, pt.p), a = S.pr.op ? clamp(0.3 + 0.7 * pt.p) : 1, bb = st.bb, r = sz / 2 + 2;
  bb.x0 = Math.min(bb.x0, pt.x - r); bb.y0 = Math.min(bb.y0, pt.y - r); bb.x1 = Math.max(bb.x1, pt.x + r); bb.y1 = Math.max(bb.y1, pt.y + r);
  st.rad = Math.max(st.rad, sz / 2);
  if (st.tool === 'water') { const l = st.trail[st.trail.length - 1]; if (!l || Math.hypot(l[0] - pt.x, l[1] - pt.y) > sz * 0.4) st.trail.push([pt.x, pt.y, sz]); }
  if (st.kind === 'opq') {
    const x = E.opqX;
    x.globalCompositeOperation = st.tool === 'eraser' ? 'destination-out' : 'source-over';
    x.globalAlpha = clamp(tl.op / 100 * (st.tool === 'eraser' ? 1 : a));
    x.fillStyle = tl.color || '#000';
    x.beginPath(); x.arc(pt.x, pt.y, Math.max(0.5, sz / 2), 0, Math.PI * 2); x.fill();
    st.opqDirty = true; return;
  }
  if (tl.shape === 0) pushStamp(pt.x, pt.y, Math.max(1.2, sz / 2), Math.max(0.7, sz * 0.12), pt.ang != null ? pt.ang : tl.ang * Math.PI / 180, a);
  else pushStamp(pt.x, pt.y, Math.max(0.6, sz / 2), Math.max(0.6, sz / 2), 0, a);
}
function snapEnd(s, e) {
  const dx = e[0] - s[0], dy = e[1] - s[1]; if (Math.hypot(dx, dy) < 2) return e;
  const ang = Math.atan2(dy, dx), cands = [Math.PI / 2, 0];
  if (S.guides.on && S.guides.snap && S.guides.vp) for (const k of vpKeys()) { const v = S.guides.vp[k]; cands.push(Math.atan2(v[1] - s[1], v[0] - s[0])); }
  let best = null, bd = 0.07;
  for (const c of cands) for (const cc of [c, c + Math.PI]) { const d = Math.abs(Math.atan2(Math.sin(ang - cc), Math.cos(ang - cc))); if (d < bd) { bd = d; best = cc; } }
  if (best == null) return e;
  const proj = dx * Math.cos(best) + dy * Math.sin(best);
  return [s[0] + Math.cos(best) * proj, s[1] + Math.sin(best) * proj];
}
function redoStraight() {
  const st = E.stroke, s = st.start, e = snapEnd(s, st.end);
  if (st.kind === 'spec') { clearCov(); stampN = 0; } else E.opqX.putImageData(st.snap, 0, 0);
  st.trail = [];
  const p = Math.max(st.p0, st.endP || st.p0), d = Math.hypot(e[0] - s[0], e[1] - s[1]);
  const n = Math.max(1, Math.ceil(d / stampStep(p)));
  for (let i = 0; i <= n; i++) stampAt({ x: lerp(s[0], e[0], i / n), y: lerp(s[1], e[1], i / n), p, ang: st.endAng ?? st.ang0 });
  st.snapped = e; st.changed = true;
  if (st.kind === 'opq') st.opqDirty = 'all';
}
function endStroke() {
  const st = E.stroke; if (!st) return;
  frame(true);
  const [x, y, w, h] = strokeBox(st, 6);
  let entry = null;
  if (st.kind === 'spec') {
    if (w > 0 && h > 0) {
      const se = specEntry(st.layer, E.sets[st.layer], E.spare, x, y, w, h);
      entry = st.collect ? (st.collect.push(se), se) : pushHistory(se, st.parent);
      const wetAmt = st.tool === 'water' ? 0.35 + 0.65 * (TOOLS.water.wet ?? 0) / 100 : st.tool === 'blend' ? 0.55 * st.op : st.tool === 'libwash' ? 0.5 * st.op + 0.2 : st.tool === 'drip' ? 0.75 : 0;
      if (wetAmt > 0) writeWet(x, y, w, h, wetAmt);
    }
    const old = E.sets[st.layer]; E.sets[st.layer] = E.spare; E.spare = old;
  } else if (w > 0 && h > 0) {
    entry = pushHistory({ kind: 'opq', x, y, w, h, before: cropImage(st.snap, x, y, w, h), after: E.opqX.getImageData(x, y, w, h), px: w * h / 3 });
  }
  E.stroke = null; E.dirty = true;
  if (!st.synthetic) {
    sndEnd();
    if (TOOLS[st.tool].color && st.tool !== 'eraser') addRecent(TOOLS[st.tool].color);
    if (S.activeLayer !== st.layer) { S.activeLayer = st.layer; renderLayers(); }
    if (st.tool === 'water' && entry) spawnDrips(st, entry);
  }
}
function cancelStroke() {
  const st = E.stroke; if (!st) return;
  if (st.kind === 'opq') { E.opqX.putImageData(st.snap, 0, 0); uploadOpq(); }
  E.stroke = null; stampN = 0; E.dirty = true; sndEnd();
}

/* ---------------------------------------------------------------------
   13. BUCLE
   --------------------------------------------------------------------- */
let lastT = performance.now();
function frame(force) {
  if (!E.sets.color) return;
  const st = E.stroke;
  if (st) {
    if (st.kind === 'spec') { if (stampN || force || st.changed) { st.changed = false; flushStamps(); commitStroke(); E.dirty = true; } }
    else if (st.opqDirty) {
      if (st.opqDirty === 'all') uploadOpq(); else { const b = st.bb; uploadOpq(b.x0 - 2, b.y0 - 2, b.x1 - b.x0 + 4, b.y1 - b.y0 + 4); }
      st.opqDirty = false; E.dirty = true;
    }
  }
  if (TR && TR.needs) trUpdate();
  if (E.dirty) { drawDisplay(null); E.dirty = false; }
}
(function loop(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000 || 0); lastT = now;
  if (E.sets.color) {
    if (!E.stroke && !DR.batch && DR.queue.length && !TR) startDripBatch();
    if (DR.batch && E.stroke && E.stroke.synthetic) advanceDrips(dt);
    dryTick(dt);
  }
  frame(false);
  requestAnimationFrame(loop);
})(performance.now());

/* ---------------------------------------------------------------------
   14. CAPA SUPERIOR: guías, boronas, transformar, cursor
   --------------------------------------------------------------------- */
function defaultVPs() { const { w, h } = S.doc; return { l: [w * 0.04, h * 0.55], r: [w * 0.96, h * 0.55], c: [w * 0.5, h * 0.5], v: [w * 0.5, h * 2.4] }; }
function vpKeys() { const m = S.guides.mode; return m === '1pt' ? ['c'] : m === '2pt' ? ['l', 'r'] : m === '3pt' ? ['l', 'r', 'v'] : []; }
function nearVP(sx, sy) { for (const k of vpKeys()) { const [x, y] = docToScreen(...S.guides.vp[k]); if (Math.hypot(x - sx, y - sy) < 26) return k; } return null; }
function drawOverlay() {
  const c = ovx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ovc.width, ovc.height);
  if (CR.list.length) {
    if (CR.anim) { c.setTransform(DPR, 0, 0, DPR, 0, 0); for (const cr of CR.list) drawCrumb(cr, c, CR.alpha ?? 1); }
    else { if (CR.dirty) renderCrumbCache(); c.drawImage(CR.cache, 0, 0); }
  }
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (S.guides.on) drawGuides(c);
  drawTransform(c);
  drawLibGhost(c);
  const st = E.stroke;
  if (st && st.straight && st.snapped) {
    const a = docToScreen(...st.start), b = docToScreen(...st.snapped);
    c.strokeStyle = 'rgba(245,165,36,.9)'; c.setLineDash([4, 4]); c.lineWidth = 1; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.setLineDash([]);
  }
  if (hover && hover.type !== 'touch' && DRAW_TOOLS.includes(S.tool) && !gesture) {
    const tl = TOOLS[S.tool], r = Math.max(2, tl.size * S.view.s / 2);
    c.save(); c.translate(hover.x, hover.y);
    const ring = () => { c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 2.5; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1; c.stroke(); };
    if (tl.shape === 0) { c.rotate((hover.ang != null ? hover.ang : tl.ang * Math.PI / 180) + S.view.r); c.beginPath(); c.rect(-r, -Math.max(1.5, r * 0.24), r * 2, Math.max(3, r * 0.48)); ring(); }
    else { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); ring(); }
    c.fillStyle = '#fff'; c.fillRect(-0.5, -0.5, 1.5, 1.5);
    c.restore();
  }
}
function drawGuides(c) {
  const g = S.guides, { w, h } = S.doc;
  if (!g.vp) g.vp = defaultVPs();
  c.save();
  const P = (x, y) => docToScreen(x, y);
  c.beginPath(); [P(0, 0), P(w, 0), P(w, h), P(0, h)].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.clip();
  c.strokeStyle = `rgba(43,63,191,${g.op})`; c.lineWidth = 1;
  const line = (a, b) => { c.beginPath(); c.moveTo(...P(...a)); c.lineTo(...P(...b)); c.stroke(); };
  const rays = (v, n) => { const R = Math.hypot(w, h) * 3; for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; line(v, [v[0] + Math.cos(an) * R, v[1] + Math.sin(an) * R]); } };
  if (g.mode === 'grid') { const s = Math.max(w, h) / 24; for (let x = 0; x <= w; x += s) line([x, 0], [x, h]); for (let y = 0; y <= h; y += s) line([0, y], [w, y]); }
  else if (g.mode === 'iso') { const s = Math.max(w, h) / 22, tn = Math.tan(Math.PI / 6); for (let x = 0; x <= w; x += s) line([x, 0], [x, h]); for (let o = -w * tn - h; o <= h + w * tn; o += s) { line([0, o], [w, o + w * tn]); line([0, o], [w, o - w * tn]); } }
  else {
    const keys = vpKeys(), hy = g.vp[keys[0]][1];
    c.setLineDash([8, 6]); c.strokeStyle = `rgba(43,63,191,${Math.min(1, g.op + 0.2)})`;
    if (g.mode !== '3pt') line([-w * 2, hy], [w * 3, hy]); else line(g.vp.l, g.vp.r);
    c.setLineDash([]); c.strokeStyle = `rgba(43,63,191,${g.op})`;
    keys.forEach(k => rays(g.vp[k], g.mode === '1pt' ? 36 : 30));
    if (g.mode === '1pt') { const s = Math.max(w, h) / 12; for (let x = 0; x <= w; x += s) line([x, 0], [x, h]); }
  }
  c.restore();
  if (g.mode !== 'grid' && g.mode !== 'iso') for (const k of vpKeys()) {
    const [x, y] = P(...g.vp[k]);
    c.beginPath(); c.arc(x, y, g.edit ? 11 : 5, 0, Math.PI * 2);
    c.fillStyle = g.edit ? 'rgba(245,165,36,.95)' : `rgba(43,63,191,${Math.min(1, g.op + 0.3)})`; c.fill();
    if (g.edit) { c.strokeStyle = '#1a1206'; c.lineWidth = 2; c.stroke(); }
  }
}

/* ---------------------------------------------------------------------
   15. INTERFAZ
   --------------------------------------------------------------------- */
let toastT = 0;
function toast(msg) { const x = $('toast'); x.textContent = msg; x.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => x.classList.remove('on'), 1700); }
function confirmDlg(title, desc, yes) {
  return new Promise(res => {
    $('cfT').textContent = title; $('cfD').textContent = desc; $('cfYes').textContent = yes || t('Aceptar'); $('cfNo').textContent = t('Cancelar'); $('confirm').classList.add('on');
    const done = v => { $('confirm').classList.remove('on'); $('cfYes').onclick = $('cfNo').onclick = null; res(v); };
    $('cfYes').onclick = () => done(true); $('cfNo').onclick = () => done(false);
  });
}
const icon = p => `<svg class="i" viewBox="0 0 24 24">${p}</svg>`;
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function buildRail() {
  $('rail').innerHTML = TOOL_ORDER.map(id => id === '|' ? '<div class="sep"></div>' :
    `<button class="tool${id === S.tool ? ' on' : ''}" data-tool="${id}" title="${escapeHtml(t(TOOLS[id].title))} (${TOOLS[id].key.toUpperCase()})" aria-label="${escapeHtml(t(TOOLS[id].title))}">${icon(TOOLS[id].ic)}<span>${t(TOOLS[id].name)}</span></button>`).join('')
    + `<div class="sep"></div><button class="tool" id="railLib" title="${t('Librería: personas, vegetación y cielos')} (Y)" aria-label="${t('Librería')}">${icon('<path d="M12 21v-6M8 21h8"/><path d="M12 15c-4 0-6-2.5-6-5.5S8.5 4 12 3c3.5 1 6 3.5 6 6.5S16 15 12 15z"/><circle cx="18.5" cy="18" r="1.5"/><path d="M18.5 19.5V21"/>')}<span>${t('Librería')}</span></button>`
    + `<button class="colorChip" id="railColor" title="${t('Color actual')}" aria-label="${t('Color actual')}"></button>`;
  $('rail').querySelectorAll('.tool').forEach(b => b.onclick = () => selectTool(b.dataset.tool));
  $('railColor').onclick = () => openPanel('color');
  $('railLib').onclick = () => openPanel('lib');
  $('railColor').style.background = TOOLS[curColorTool()].color;
}
function selectTool(id) {
  if (!TOOLS[id] || TOOLS[id].hidden) return;
  if (S.tool === 'text' && id !== 'text') commitText();
  if (S.tool === 'select' && id !== 'select') { MARQ = null; trCommit(); }
  if (!['picker', 'hand', 'place', 'material'].includes(S.tool) && S.tool !== id) S.prevTool = S.tool;
  S.tool = id;
  if (TOOLS[id].color != null) S.colorTool = id;
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === id));
  const st = $('stage').classList;
  st.toggle('pan', id === 'hand'); st.toggle('draw', DRAW_TOOLS.includes(id)); st.toggle('textc', id === 'text'); st.toggle('selc', id === 'select' || id === 'place'); st.toggle('matc', id === 'material');
  if (typeof renderLibGrid === 'function' && $('libGrid')) renderLibGrid();
  $('selBar').classList.toggle('on', id === 'select');
  if (TOOLS[id].layer && TOOLS[id].layer !== S.activeLayer) { S.activeLayer = TOOLS[id].layer; renderLayers(); }
  syncToolUI(); syncColorUI(); drawOverlay(); savePrefs();
}
const curColorTool = () => TOOLS[S.tool].color != null ? S.tool : S.colorTool;

function syncToolUI() {
  const tl = TOOLS[S.tool], ok = tl.size != null;
  $('toolTitle').textContent = t(tl.title); $('toolDesc').textContent = t(tl.desc);
  const show = { rowsSize: ok, rowAngle: tl.shape === 0, rowWet: S.tool === 'water', rowDrip: S.tool === 'water', rowDry: S.tool === 'water' || S.tool === 'blend', cardWater: S.tool === 'water' || S.tool === 'blend', rowCrumbs: S.tool === 'eraser', rowText: S.tool === 'text' };
  for (const id in show) $(id).style.display = show[id] ? '' : 'none';
  $('floatBar').classList.toggle('nosize', !ok);
  $('bSizeL').textContent = S.tool === 'text' ? t('Tamaño de letra') : t('Tamaño');
  if (!ok) return;
  const mx = tl.shape === 2 && S.tool !== 'text' ? 20 : 160;
  for (const id of ['bSize', 'qSize']) { $(id).max = mx; $(id).value = tl.size; }
  for (const id of ['bOp', 'qOp']) $(id).value = tl.op;
  $('bSizeV').textContent = $('qSizeV').textContent = (+tl.size).toFixed(tl.size < 10 ? 1 : 0) + ' px';
  $('bOpV').textContent = $('qOpV').textContent = Math.round(tl.op) + '%';
  $('bAng').value = tl.ang; $('bAngV').textContent = tl.ang + '°';
  const W = TOOLS.water;
  $('bWet').value = W.wet; $('bWetV').textContent = W.wet + '%';
  $('bDrip').value = W.drip; $('bDripV').textContent = W.drip + '%';
  $('bDry').value = W.dry; $('bDryV').textContent = W.dry < 34 ? t('Rápido') : W.dry < 67 ? t('Medio') : t('Lento');
  $('bCrumbs').checked = !!TOOLS.eraser.crumbs;
  $('tFont').innerHTML = Object.entries(FONTS).map(([k, f]) => `<option value="${k}">${t(f.name)}</option>`).join('');
  $('tFont').value = TOOLS.text.font; $('tUpper').checked = !!TOOLS.text.upper;
}
function bindRange(ids, fn) { ids.forEach(id => $(id).addEventListener('input', e => fn(+e.target.value))); }
bindRange(['bSize', 'qSize'], v => { const tl = TOOLS[S.tool]; if (tl.size == null) return; tl.size = v; syncToolUI(); drawOverlay(); placeTextBox(); savePrefs(); });
bindRange(['bOp', 'qOp'], v => { const tl = TOOLS[S.tool]; if (tl.op == null) return; tl.op = v; syncToolUI(); placeTextBox(); savePrefs(); });
bindRange(['bAng'], v => { TOOLS[S.tool].ang = v; syncToolUI(); savePrefs(); });
bindRange(['bWet'], v => { TOOLS.water.wet = v; syncToolUI(); savePrefs(); });
bindRange(['bDrip'], v => { TOOLS.water.drip = v; syncToolUI(); savePrefs(); });
bindRange(['bDry'], v => { TOOLS.water.dry = v; syncToolUI(); savePrefs(); });
$('bCrumbs').onchange = e => { TOOLS.eraser.crumbs = e.target.checked; savePrefs(); };
$('tFont').onchange = e => { TOOLS.text.font = e.target.value; placeTextBox(); savePrefs(); };
$('tUpper').onchange = e => { TOOLS.text.upper = e.target.checked; placeTextBox(); savePrefs(); };

function syncPressUI() {
  $('pCurve').value = Math.round(S.pr.curve * 100); $('pCurveV').textContent = S.pr.curve.toFixed(2);
  $('pMin').value = Math.round(S.pr.min * 100); $('pMinV').textContent = Math.round(S.pr.min * 100) + '%';
  $('stab').value = Math.round(S.pr.stab * 100); $('stabV').textContent = Math.round(S.pr.stab * 100) + '%';
  $('pSize').checked = S.pr.size; $('pOp').checked = S.pr.op; $('pTilt').checked = S.pr.tilt; $('fingerDraw').checked = S.pr.finger;
  document.querySelectorAll('#curveSeg button').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.c - S.pr.curve) < 0.01));
}
bindRange(['pCurve'], v => { S.pr.curve = v / 100; syncPressUI(); savePrefs(); });
bindRange(['pMin'], v => { S.pr.min = v / 100; syncPressUI(); savePrefs(); });
bindRange(['stab'], v => { S.pr.stab = v / 100; syncPressUI(); savePrefs(); });
document.querySelectorAll('#curveSeg button').forEach(b => b.onclick = () => { S.pr.curve = +b.dataset.c; syncPressUI(); savePrefs(); });
for (const [id, k] of [['pSize', 'size'], ['pOp', 'op'], ['pTilt', 'tilt'], ['fingerDraw', 'finger']]) $(id).onchange = e => { S.pr[k] = e.target.checked; savePrefs(); };
(function pressTest() {
  const c = $('pressTest'), x = c.getContext('2d'); let last = null, lastT2 = 0;
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch { } if (performance.now() - lastT2 > 1500) x.clearRect(0, 0, c.width, c.height); last = [...pos(e), pressureOf(e)]; });
  c.addEventListener('pointermove', e => {
    if (!last) return;
    for (const ev of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) {
      const [px, py] = pos(ev), p = pressureOf(ev), d = Math.hypot(px - last[0], py - last[1]), n = Math.max(1, Math.ceil(d / 1.5));
      for (let i = 1; i <= n; i++) { const k = i / n, pp = lerp(last[2], p, k), r = 1 + 18 * (S.pr.size ? 0.25 + 0.75 * pp : 1);
        x.fillStyle = `rgba(43,63,191,${(S.pr.op ? 0.3 + 0.7 * pp : 1) * 0.45})`; x.beginPath(); x.arc(lerp(last[0], px, k), lerp(last[1], py, k), r, 0, 7); x.fill(); }
      last = [px, py, p];
    }
  });
  const up = () => { last = null; lastT2 = performance.now(); };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
})();

function openPanel(tab) { $('panel').classList.remove('closed'); if (tab) document.querySelector(`.tab[data-tab="${tab}"]`).click(); setTimeout(resizeCanvas, 0); }
function togglePanel() { $('panel').classList.toggle('closed'); setTimeout(resizeCanvas, 0); }
document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'pane-' + b.dataset.tab));
  if (b.dataset.tab === 'color') drawWheel();
});
$('btnPanel').onclick = togglePanel;

/* --- Color --- */
function setColor(hex, name, toolId = curColorTool()) {
  hex = hex.toLowerCase(); if (!validHex(hex)) return;
  if (!hex.startsWith('#')) hex = '#' + hex;
  TOOLS[toolId].color = hex; S.colorName = name || 'Color personalizado';
  syncColorUI(); placeTextBox(); savePrefs();
}
function syncColorUI() {
  const hex = TOOLS[curColorTool()].color;
  $('curSw').style.background = hex; if ($('railColor')) $('railColor').style.background = hex;
  $('curName').textContent = t(S.colorName || 'Color') + ' · ' + t(TOOLS[curColorTool()].title);
  if (document.activeElement !== $('hexIn')) $('hexIn').value = hex.toUpperCase();
  const [h, s, v] = hexToHsv(hex);
  if (!S.hueLock || s > 0.02) S.hue = h;
  $('hH').value = Math.round(S.hue); $('hS').value = Math.round(s * 100); $('hL').value = Math.round(v * 100);
  $('hHv').textContent = Math.round(S.hue) + '°'; $('hSv').textContent = Math.round(s * 100) + '%'; $('hLv').textContent = Math.round(v * 100) + '%';
  $('wheelHint').textContent = S.wheelMode === 'ryb' ? t('Rueda de pigmento: rojo, amarillo y azul mezclados como tinta real.') : t('Rueda de pantalla (luz): rojo, verde y azul, la de las herramientas digitales.');
  renderRecent(); drawWheel(); renderHarm(); renderMixer(); renderPalettes();
}
$('hexIn').addEventListener('change', e => { let v = e.target.value.trim(); if (!v.startsWith('#')) v = '#' + v; if (validHex(v)) setColor(v, 'Código hexadecimal'); else toast(t('Código no válido')); });
['hH', 'hS', 'hL'].forEach(id => $(id).addEventListener('input', () => { S.hueLock = true; setColor(hsvToHex(+$('hH').value, $('hS').value / 100, $('hL').value / 100), 'Tono y valor'); }));
$('btnPick').onclick = () => selectTool('picker');

function addRecent(hex) { S.recent = [hex, ...S.recent.filter(x => x !== hex)].slice(0, 8); renderRecent(); savePrefs(); }
function renderRecent() {
  const cur = TOOLS[curColorTool()].color;
  $('recent').innerHTML = S.recent.slice(0, 6).map(h => `<button class="sw${h === cur ? ' pick' : ''}" style="background:${h}" data-c="${h}" title="${h.toUpperCase()}" aria-label="${h}"></button>`).join('');
  $('recent').querySelectorAll('.sw').forEach(b => b.onclick = () => setColor(b.dataset.c, 'Reciente'));
}

const wc = $('wheel'), wx = wc.getContext('2d');
const WG = { cx: 300, cy: 300, ro: 292, ri: 236, sq: 300 };
let wheelRing = null;
const ringColor = a => S.wheelMode === 'ryb' ? rybRing[((Math.round(a) % 360) + 360) % 360] : hsvToHex(a, 1, 1);
function curAngle() { const hex = TOOLS[curColorTool()].color, h = S.hue ?? hexToHsv(hex)[0]; return S.wheelMode === 'ryb' ? rybAngleOfHue(h) : h; }
function drawWheel() {
  if (!$('pane-color').classList.contains('on')) return;
  const x = wx; x.clearRect(0, 0, 600, 600);
  if (!wheelRing || wheelRing.mode !== S.wheelMode) {
    const c = document.createElement('canvas'); c.width = c.height = 600; const k = c.getContext('2d');
    for (let a = 0; a < 360; a += 0.5) {
      const r0 = (a - 90.6) * Math.PI / 180, r1 = (a - 89.4 + 0.5) * Math.PI / 180;
      k.beginPath(); k.arc(300, 300, WG.ro, r0, r1); k.arc(300, 300, WG.ri, r1, r0, true); k.closePath(); k.fillStyle = ringColor(a); k.fill();
    }
    wheelRing = { mode: S.wheelMode, c };
  }
  x.drawImage(wheelRing.c, 0, 0);
  const hex = TOOLS[curColorTool()].color, [, s, v] = hexToHsv(hex), hue = S.hue ?? hexToHsv(hex)[0];
  const q = WG.sq, x0 = WG.cx - q / 2, y0 = WG.cy - q / 2;
  const g1 = x.createLinearGradient(x0, 0, x0 + q, 0); g1.addColorStop(0, '#fff'); g1.addColorStop(1, hsvToHex(hue, 1, 1));
  x.fillStyle = g1; x.fillRect(x0, y0, q, q);
  const g2 = x.createLinearGradient(0, y0, 0, y0 + q); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, '#000');
  x.fillStyle = g2; x.fillRect(x0, y0, q, q);
  const mark = (px, py, r, fill) => { x.beginPath(); x.arc(px, py, r, 0, 7); if (fill) { x.fillStyle = fill; x.fill(); } x.lineWidth = 4; x.strokeStyle = '#000'; x.stroke(); x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke(); };
  const rm = (WG.ro + WG.ri) / 2, ca = curAngle();
  harmAngles().slice(1).forEach(a => { const an = (ca + a - 90) * Math.PI / 180; mark(WG.cx + Math.cos(an) * rm, WG.cy + Math.sin(an) * rm, 11, ringColor(ca + a)); });
  const an = (ca - 90) * Math.PI / 180; mark(WG.cx + Math.cos(an) * rm, WG.cy + Math.sin(an) * rm, 17, ringColor(ca));
  mark(x0 + s * q, y0 + (1 - v) * q, 12, hex);
}
(function wheelInput() {
  let mode = null;
  const pos = e => { const r = wc.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 600 / r.height]; };
  const apply = e => {
    const [px, py] = pos(e), dx = px - WG.cx, dy = py - WG.cy, d = Math.hypot(dx, dy), q = WG.sq;
    if (!mode) mode = d > WG.ri - 14 ? 'ring' : (Math.abs(dx) <= q / 2 + 10 && Math.abs(dy) <= q / 2 + 10 ? 'sq' : null);
    const hex = TOOLS[curColorTool()].color, [, s, v] = hexToHsv(hex);
    if (mode === 'ring') {
      const a = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360, rc = ringColor(a), [h] = hexToHsv(rc);
      S.hue = h; S.hueLock = true;
      setColor(S.wheelMode === 'ryb' && s > 0.6 && v > 0.6 ? rc : hsvToHex(h, Math.max(s, 0.05), Math.max(v, 0.05)), S.wheelMode === 'ryb' ? 'Rueda de pigmento' : 'Rueda de pantalla');
    } else if (mode === 'sq') {
      S.hueLock = true; setColor(hsvToHex(S.hue ?? hexToHsv(hex)[0], clamp((dx + q / 2) / q), clamp(1 - (dy + q / 2) / q)), 'Tono y valor');
    }
  };
  wc.addEventListener('pointerdown', e => { try { wc.setPointerCapture(e.pointerId); } catch { } mode = null; apply(e); });
  wc.addEventListener('pointermove', e => { if ((e.buttons || e.pressure > 0) && mode) apply(e); });
  wc.addEventListener('pointerup', () => mode = null);
})();
document.querySelectorAll('#wheelMode button').forEach(b => b.onclick = () => {
  S.wheelMode = b.dataset.m; document.querySelectorAll('#wheelMode button').forEach(x => x.classList.toggle('on', x === b));
  syncColorUI(); savePrefs();
});

function harmAngles() { return { comp: [0, 180], ana: [0, -30, 30], tri: [0, 120, 240], split: [0, 150, 210], tet: [0, 90, 180, 270], mono: [0] }[S.harm]; }
function harmColors() {
  const hex = TOOLS[curColorTool()].color, [, s, v] = hexToHsv(hex);
  if (S.harm === 'mono') return [[s, v], [s * 0.6, Math.min(1, v * 1.25)], [s * 0.35, Math.min(1, v * 1.45)], [Math.min(1, s * 1.1), v * 0.7], [Math.min(1, s * 1.15), v * 0.45]].map(([a, b]) => hsvToHex(S.hue ?? 0, clamp(a), clamp(b)));
  return harmAngles().map((a, i) => i === 0 ? hex : hsvToHex(hexToHsv(ringColor(curAngle() + a))[0], Math.max(s, 0.08), Math.max(v, 0.08)));
}
function renderHarm() {
  $('harm').innerHTML = harmColors().map(h => `<button class="sw" style="background:${h}" data-c="${h}" title="${h.toUpperCase()}" aria-label="${h}"></button>`).join('');
  $('harm').querySelectorAll('.sw').forEach(b => b.onclick = () => setColor(b.dataset.c, 'Armonía'));
}
$('harmSel').onchange = e => { S.harm = e.target.value; drawWheel(); renderHarm(); savePrefs(); };
const HARM_NAMES = { comp: 'Complementario', ana: 'Análogos', tri: 'Tríada', split: 'Complementario dividido', tet: 'Tétrada', mono: 'Monocromático' };
$('btnHarmSave').onclick = () => {
  S.palettes.unshift({ id: 'u' + Date.now(), name: t(HARM_NAMES[S.harm]) + ' ' + new Date().toLocaleDateString(LANG === 'en' ? 'en-US' : 'es-MX', { day: 'numeric', month: 'short' }), colors: harmColors() });
  store.set('palettes', S.palettes); renderPalettes(); toast(t('Paleta guardada')); openPanel('pal');
};

function renderMixer() {
  $('slotA').style.background = S.mixA; $('slotB').style.background = S.mixB;
  $('slotA').classList.toggle('on', S.mixSlot === 'A'); $('slotB').classList.toggle('on', S.mixSlot === 'B');
  $('slotG').style.background = mixGlaze(S.mixA, S.mixB);
  const steps = []; for (let i = 0; i < 9; i++) steps.push(i === 0 ? S.mixA : i === 8 ? S.mixB : mixWet(S.mixA, S.mixB, i / 8));
  $('mixStrip').innerHTML = steps.map(h => `<div style="background:${h}" data-c="${h}" title="${h.toUpperCase()}"></div>`).join('');
  $('mixStrip').querySelectorAll('div').forEach(d => d.onclick = () => setColor(d.dataset.c, 'Mezcla de pigmento'));
}
for (const k of ['A', 'B']) $('slot' + k).onclick = () => { S['mix' + k] = TOOLS[curColorTool()].color; S.mixSlot = k; toast(tf('Color {0} = color actual', k)); renderMixer(); savePrefs(); };
$('slotG').onclick = () => setColor(mixGlaze(S.mixA, S.mixB), 'Capa sobre capa');

let palLong = 0;
function renderPalettes() {
  const cur = TOOLS[curColorTool()].color;
  const all = [...S.palettes.map(p => ({ ...p, user: true })), ...BUILTIN_PALETTES];
  $('palList').innerHTML = all.map(p => `<div class="card"><div class="palTitle"><h3>${escapeHtml(p.user ? p.name : t(p.name))}</h3>${p.user ? `<span class="row" style="gap:4px"><button class="btn" data-add="${p.id}">${t('+ Color')}</button><button class="btn dng" data-del="${p.id}">${t('Borrar')}</button></span>` : `<span class="mini">${t('Incluida')}</span>`}</div>
    <div class="grid7">${p.colors.map((c, i) => `<button class="sw${c === cur ? ' pick' : ''}" style="background:${c}" data-c="${c}" data-p="${p.id}" data-i="${i}" title="${c.toUpperCase()}" aria-label="${c}"></button>`).join('')}</div></div>`).join('');
  $('palList').querySelectorAll('.sw').forEach(b => {
    b.onpointerdown = () => { palLong = setTimeout(() => { const p = S.palettes.find(x => x.id === b.dataset.p); if (p) { p.colors.splice(+b.dataset.i, 1); store.set('palettes', S.palettes); renderPalettes(); toast(t('Color quitado')); palLong = -1; } }, 650); };
    b.onpointerup = b.onpointerleave = () => { if (palLong > 0) clearTimeout(palLong); };
    b.onclick = () => { if (palLong === -1) { palLong = 0; return; } setColor(b.dataset.c, 'Paleta'); };
  });
  $('palList').querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const p = S.palettes.find(x => x.id === b.dataset.add), c = TOOLS[curColorTool()].color; if (!p.colors.includes(c)) p.colors.push(c); store.set('palettes', S.palettes); renderPalettes(); });
  $('palList').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (await confirmDlg(t('¿Borrar la paleta?'), t('Se quitará de este dispositivo.'), t('Borrar'))) { S.palettes = S.palettes.filter(x => x.id !== b.dataset.del); store.set('palettes', S.palettes); renderPalettes(); } });
}
$('btnPalNew').onclick = () => {
  const n = $('palName').value.trim() || t('Mi paleta');
  S.palettes.unshift({ id: 'u' + Date.now(), name: n, colors: [TOOLS[curColorTool()].color] }); $('palName').value = '';
  store.set('palettes', S.palettes); renderPalettes(); toast(t('Paleta creada con el color actual'));
};

const LAYER_INFO = { line: ['Línea', 'Estilógrafos y texto'], color: ['Color', 'Plumones y acuarela'], opq: ['Luces', 'Marcador opaco'] };
function renderLayers() {
  $('layerList').innerHTML = ['opq', 'line', 'color'].map(k => { const L = S.layers[k];
    return `<div class="layer${S.activeLayer === k ? ' on' : ''}">
      <button class="ib" data-vis="${k}" aria-label="${t('Ver u ocultar')}" title="${t('Ver u ocultar')}">${icon(L.vis ? '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M3 3l18 18M10.6 6.1A10 10 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.3 3.8M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1"/>')}</button>
      <button class="nm" data-act="${k}" style="text-align:left">${t(LAYER_INFO[k][0])}<small>${t(LAYER_INFO[k][1])}</small></button>
      <input type="range" min="0" max="100" value="${Math.round(L.op * 100)}" data-op="${k}" aria-label="${t('Opacidad')}">
      <button class="ib" data-clr="${k}" title="${t('Vaciar capa')}" aria-label="${t('Vaciar capa')}">${icon('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>')}</button></div>`; }).join('');
  $('layerList').querySelectorAll('[data-vis]').forEach(b => b.onclick = () => { const L = S.layers[b.dataset.vis]; L.vis = !L.vis; renderLayers(); E.dirty = true; });
  $('layerList').querySelectorAll('[data-act]').forEach(b => b.onclick = () => { S.activeLayer = b.dataset.act; renderLayers(); toast(t('Capa activa') + ': ' + t(LAYER_INFO[S.activeLayer][0])); });
  $('layerList').querySelectorAll('[data-op]').forEach(r => r.oninput = () => { S.layers[r.dataset.op].op = r.value / 100; E.dirty = true; });
  $('layerList').querySelectorAll('[data-clr]').forEach(b => b.onclick = async () => { if (await confirmDlg(tf('¿Vaciar la capa {0}?', t(LAYER_INFO[b.dataset.clr][0])), t('Puedes deshacerlo con Ctrl+Z.'), t('Vaciar'))) clearLayers([b.dataset.clr]); });
}
function clearLayers(keys) {
  settle(); trCancel();
  const items = [];
  for (const k of keys) {
    if (k === 'opq') { const before = E.opqX.getImageData(0, 0, S.doc.w, S.doc.h); E.opqX.clearRect(0, 0, S.doc.w, S.doc.h); uploadOpq(); items.push({ kind: 'opq', x: 0, y: 0, w: S.doc.w, h: S.doc.h, before, after: E.opqX.getImageData(0, 0, S.doc.w, S.doc.h), px: S.doc.w * S.doc.h / 3 }); }
    else { clearSet(E.spare); items.push(specEntry(k, E.sets[k], E.spare, 0, 0, S.doc.w, S.doc.h)); const o = E.sets[k]; E.sets[k] = E.spare; E.spare = o; }
  }
  if (keys.length === 3) { CR.list = []; CR.dirty = true; updShake(); }
  pushHistory({ kind: 'multi', items, px: items.reduce((s, i) => s + i.px, 0) }); E.dirty = true; drawOverlay();
}
$('refFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const c = document.createElement('canvas'); c.width = S.doc.w; c.height = S.doc.h; const x = c.getContext('2d');
    const k = Math.min(S.doc.w / bmp.width, S.doc.h / bmp.height); x.drawImage(bmp, (S.doc.w - bmp.width * k) / 2, (S.doc.h - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    gl.deleteTexture(E.refT); E.refT = tex(S.doc.w, S.doc.h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);
    S.ref.has = true; E.dirty = true; toast(t('Referencia cargada'));
  } catch { toast(t('No se pudo abrir la imagen')); }
  e.target.value = '';
};
$('refClear').onclick = () => { S.ref.has = false; E.dirty = true; };
bindRange(['refOp'], v => { S.ref.op = v / 100; $('refOpV').textContent = v + '%'; E.dirty = true; });

/* --- Lienzo --- */
let anchor = 4, resizeMode = 'crop';
function buildCanvasUI() {
  const sv = $('sizeSel').value || 'CUSTOM';
  $('sizeSel').innerHTML = SIZES.map(([id, n, w, h, u]) => `<option value="${id}">${t(n)}${w ? ` · ${w} × ${h} ${u}` : ''}</option>`).join('');
  $('sizeSel').value = sv;
  $('cUnit').value = S.unit; $('cDpi').value = S.dpi;
  $('anchor').innerHTML = [...Array(9)].map((_, i) => `<button data-a="${i}" class="${i === anchor ? 'on' : ''}" aria-label="${t('Ancla')} ${i + 1}"></button>`).join('');
  $('anchor').querySelectorAll('button').forEach(b => b.onclick = () => { anchor = +b.dataset.a; $('anchor').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
  document.querySelectorAll('#resizeMode button').forEach(b => b.onclick = () => { resizeMode = b.dataset.m; document.querySelectorAll('#resizeMode button').forEach(x => x.classList.toggle('on', x === b)); });
  $('sizeSel').onchange = () => {
    const s = SIZES.find(x => x[0] === $('sizeSel').value);
    if (s[0] === 'SCREEN') setSizeFields(Math.round(screen.width * (devicePixelRatio || 1)), Math.round(screen.height * (devicePixelRatio || 1)));
    else if (s[2]) { if (s[4] === 'mm') { S.unit = S.unit === 'px' ? 'mm' : S.unit; $('cUnit').value = S.unit; setSizeFields(s[2] / 25.4 * S.dpi, s[3] / 25.4 * S.dpi); } else setSizeFields(s[2], s[3]); }
  };
  $('paperSel').innerHTML = Object.entries(PAPERS).map(([k, p]) => `<option value="${k}">${t(p.name)}</option>`).join('');
  $('tintSeg').innerHTML = Object.entries(TINTS).map(([k, [n, c]]) => `<button data-t="${k}"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c};margin-right:6px;vertical-align:-1px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)"></span>${t(n)}</button>`).join('');
  $('tintSeg').querySelectorAll('button').forEach(b => b.onclick = () => { S.tint = b.dataset.t; syncPaperUI(); E.dirty = true; savePrefs(); });
  $('paperSel').onchange = e => { S.paper = e.target.value; S.tint = PAPERS[S.paper].tint; S.grain = PAPERS[S.paper].grain; syncPaperUI(); E.dirty = true; savePrefs(); };
  $('guideSel').onchange = e => { S.guides.mode = e.target.value; S.guides.on = true; syncGuideUI(); drawOverlay(); savePrefs(); };
  $('snapVP').onchange = e => { S.guides.snap = e.target.checked; savePrefs(); };
  $('editVP').onchange = e => { S.guides.edit = e.target.checked; if (S.guides.edit) S.guides.on = true; syncGuideUI(); drawOverlay(); };
}
/* largo × alto definidos por el usuario, en px, mm, cm o pulgadas */
const toUnit = px => S.unit === 'px' ? px : px / S.dpi * UNIT_MM[S.unit];
const fromUnit = v => S.unit === 'px' ? v : v / UNIT_MM[S.unit] * S.dpi;
const fmtU = v => S.unit === 'px' ? String(Math.round(v)) : String(+v.toFixed(S.unit === 'mm' ? 1 : 2));
function setSizeFields(pxW, pxH) { $('cW').value = fmtU(toUnit(pxW)); $('cH').value = fmtU(toUnit(pxH)); updSizeHint(); }
function fieldPx() { return [Math.round(fromUnit(+$('cW').value || 0)), Math.round(fromUnit(+$('cH').value || 0))]; }
function updSizeHint() {
  const [w, h] = fieldPx(), mx = MAX_SIDE();
  $('dpiWrap').style.display = S.unit === 'px' ? 'none' : '';
  let msg = tf('Resultado: {0} × {1} px', w, h);
  if (S.unit === 'px') msg += ' · ' + tf('a {0} ppp: {1} × {2} cm', S.dpi, (w / S.dpi * 2.54).toFixed(1), (h / S.dpi * 2.54).toFixed(1));
  if (w > mx || h > mx) msg += ' · ' + tf('máximo {0} px por lado', mx);
  $('cPx').textContent = msg;
}
['cW', 'cH'].forEach(id => $(id).addEventListener('input', () => { $('sizeSel').value = 'CUSTOM'; updSizeHint(); }));
$('cUnit').onchange = e => { const [w, h] = fieldPx(); S.unit = e.target.value; store.set('unit', S.unit); setSizeFields(w, h); };
$('cDpi').addEventListener('change', e => { const [w, h] = fieldPx(); S.dpi = clamp(+e.target.value || 150, 50, 600); e.target.value = S.dpi; store.set('dpi', S.dpi); setSizeFields(w, h); });
$('cSwap').onclick = () => { const [w, h] = fieldPx(); setSizeFields(h, w); $('sizeSel').value = 'CUSTOM'; };
bindRange(['grain'], v => { S.grain = v; $('grainV').textContent = v + '%'; E.dirty = true; savePrefs(); });
bindRange(['guideOp'], v => { S.guides.op = v / 100; $('guideOpV').textContent = v + '%'; drawOverlay(); savePrefs(); });
function syncPaperUI() {
  $('paperSel').value = S.paper; $('paperDesc').textContent = t(PAPERS[S.paper].desc);
  $('grain').value = S.grain; $('grainV').textContent = S.grain + '%';
  $('tintSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === S.tint));
  $('docLbl').textContent = `${t(PAPERS[S.paper].name)} · ${S.doc.w} × ${S.doc.h} px`;
  $('pressTest').style.background = TINTS[S.tint][1];
}
function syncGuideUI() {
  $('guideSel').value = S.guides.mode; $('guideOp').value = Math.round(S.guides.op * 100); $('guideOpV').textContent = Math.round(S.guides.op * 100) + '%';
  $('snapVP').checked = S.guides.snap; $('editVP').checked = S.guides.edit; $('btnGuides').classList.toggle('on', S.guides.on);
}
$('btnGuides').onclick = () => { S.guides.on = !S.guides.on; if (!S.guides.on) S.guides.edit = false; syncGuideUI(); drawOverlay(); savePrefs(); toast(S.guides.on ? t('Guías visibles') : t('Guías ocultas')); };
$('btnStraight').onclick = () => { S.straight = !S.straight; $('btnStraight').classList.toggle('on', S.straight); toast(S.straight ? t('Línea recta activada') : t('Trazo libre')); };
$('btnShake').onclick = shakeCrumbs;

function resizeDoc(nw, nh, mode, anc) {
  settle(); trCancel();
  nw = clamp(Math.round(nw), 200, Math.min(4096, MAX_TEX)); nh = clamp(Math.round(nh), 200, Math.min(4096, MAX_TEX));
  const ow = S.doc.w, oh = S.doc.h, ox = Math.round((nw - ow) * (anc % 3) / 2), oy = Math.round((nh - oh) * Math.floor(anc / 3) / 2);
  const old = { color: E.sets.color, line: E.sets.line }, oldSpare = E.spare, oldOpq = document.createElement('canvas');
  oldOpq.width = ow; oldOpq.height = oh; oldOpq.getContext('2d').drawImage(E.opqC, 0, 0);
  for (const [x, f] of [['cov', 'covF'], ['wet', 'wetF']]) { gl.deleteTexture(E[x]); gl.deleteFramebuffer(E[f]); }
  gl.deleteTexture(E.opqT);
  allocDoc(nw, nh);
  for (const k of ['color', 'line']) {
    if (mode === 'crop') {
      const sx = Math.max(0, -ox), sy = Math.max(0, -oy), dx = Math.max(0, ox), dy = Math.max(0, oy), w = Math.min(ow - sx, nw - dx), h = Math.min(oh - sy, nh - dy);
      if (w > 0 && h > 0) copySetRegion(old[k], E.sets[k], sx, sy, w, h, dx, dy);
    } else {
      for (let i = 0; i < 3; i++) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old[k].one[i]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, E.sets[k].one[i]); gl.blitFramebuffer(0, 0, ow, oh, 0, 0, nw, nh, gl.COLOR_BUFFER_BIT, gl.LINEAR); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }
    freeSet(old[k]);
  }
  freeSet(oldSpare);
  if (mode === 'crop') E.opqX.drawImage(oldOpq, ox, oy); else E.opqX.drawImage(oldOpq, 0, 0, nw, nh);
  uploadOpq();
  S.guides.vp = null; S.ref.has = false; CR.list = []; updShake();
  clearHistory(); syncPaperUI(); fitView(); scheduleSave();
  setSizeFields(nw, nh);
  toast(tf('Lienzo de {0} × {1} px', nw, nh));
}
$('btnResize').onclick = async () => {
  const [w, h] = fieldPx(), mx = MAX_SIDE();
  if (!(w >= 200 && h >= 200)) { toast(t('Usa al menos 200 × 200 px')); return; }
  if (w > mx || h > mx) { toast(tf('El lado más grande admitido es {0} px: baja los ppp o la medida', mx)); return; }
  if (w * h > 12e6 && !(await confirmDlg(t('Lienzo muy grande'), t('Más de 12 megapíxeles puede volver lenta la app en tablets.'), t('Continuar')))) return;
  if (await confirmDlg(t('¿Cambiar el tamaño?'), t('El historial de deshacer se reinicia.'), t('Cambiar'))) resizeDoc(w, h, resizeMode, anchor);
};
$('btnNew').onclick = async () => {
  if (!(await confirmDlg(t('¿Empezar un lienzo nuevo?'), t('Se borra el dibujo actual de este dispositivo.'), t('Lienzo nuevo')))) return;
  settle(); trCancel();
  for (const k of ['color', 'line']) clearSet(E.sets[k]);
  E.opqX.clearRect(0, 0, S.doc.w, S.doc.h); uploadOpq(); clearHistory();
  gl.bindFramebuffer(gl.FRAMEBUFFER, E.wetF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); E.wetLevel = 0;
  CR.list = []; CR.dirty = true; updShake(); drawOverlay();
  E.dirty = true; scheduleSave(); toast(t('Lienzo nuevo'));
};
$('btnClear').onclick = async () => { if (await confirmDlg(t('¿Limpiar la hoja?'), t('Se vacían todas las capas. Puedes deshacerlo con Ctrl+Z.'), t('Limpiar'))) clearLayers(['color', 'line', 'opq']); };

function exportPng() {
  try {
    settle(); if (TR) trCommit();
    const px = renderDoc();
    const c = document.createElement('canvas'); c.width = S.doc.w; c.height = S.doc.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), S.doc.w, S.doc.h), 0, 0);
    c.toBlob(b => {
      const a = document.createElement('a'), d = new Date(), p2 = n => String(n).padStart(2, '0');
      a.download = `inkgrain-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.png`;
      a.href = URL.createObjectURL(b); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(t('PNG exportado'));
    }, 'image/png');
  } catch (err) { console.error(err); toast(t('No se pudo exportar')); }
}
$('btnExport').onclick = exportPng; $('btnExport2').onclick = exportPng;

$('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
repeatBtn($('fUndo'), undo); repeatBtn($('fRedo'), redo);
$('btnZoomIn').onclick = () => zoomAt(1.25, SW / 2, SH / 2);
$('btnZoomOut').onclick = () => zoomAt(0.8, SW / 2, SH / 2);
$('btnFit').onclick = fitView;
$('btnRot').onclick = () => { const [dx, dy] = screenToDoc(SW / 2, SH / 2); S.view.r = 0; const [nx, ny] = docToScreen(dx, dy); S.view.tx += SW / 2 - nx; S.view.ty += SH / 2 - ny; viewChanged(); };

/* --- Barra de transformar --- */
function syncSelUI() { document.querySelectorAll('#selScope button').forEach(b => b.classList.toggle('on', b.dataset.s === S.selScope)); }
document.querySelectorAll('#selScope button').forEach(b => b.onclick = () => {
  S.selScope = b.dataset.s; syncSelUI(); savePrefs();
  if (TR) { const r = TR.rect, keep = { tx: TR.tx, ty: TR.ty, sx: TR.sx, sy: TR.sy, fx: TR.fx, fy: TR.fy, rot: TR.rot }; trCancel(); trStart(r); if (TR) Object.assign(TR, keep, { needs: true }); }
});
$('selAll').onclick = () => trStart([0, 0, S.doc.w, S.doc.h]);
$('selFlipH').onclick = () => { if (!TR) trStart([0, 0, S.doc.w, S.doc.h]); if (TR) { TR.fx *= -1; TR.needs = true; drawOverlay(); } };
$('selFlipV').onclick = () => { if (!TR) trStart([0, 0, S.doc.w, S.doc.h]); if (TR) { TR.fy *= -1; TR.needs = true; drawOverlay(); } };
$('selCancel').onclick = () => trCancel();
$('selApply').onclick = () => { trCommit(); };

/* --- Teclado (también para las teclas rápidas de la tableta) --- */
window.addEventListener('keydown', e => {
  if (e.target.matches('input[type=text],input[type=number],select,textarea')) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (mod && k === 's') { e.preventDefault(); exportPng(); return; }
  if (mod && k === 'a') { e.preventDefault(); selectTool('select'); trStart([0, 0, S.doc.w, S.doc.h]); return; }
  if (e.key === 'Enter' && TR) { trCommit(); return; }
  if (e.key === 'Escape') { if (TR) trCancel(); if (S.tool === 'place' || S.tool === 'material') { MAT.st = null; selectTool(S.prevTool); } MARQ = null; drawOverlay(); return; }
  if (e.key === 'Shift') { shiftDown = true; return; }
  if (e.key === ' ') { if (!spaceDown) { spaceDown = true; $('stage').classList.add('pan'); } e.preventDefault(); return; }
  if (mod) return;
  if (e.key === 'Tab') { e.preventDefault(); togglePanel(); return; }
  const id = Object.keys(TOOLS).find(x => TOOLS[x].key === k);
  if (id) { selectTool(id); return; }
  const T = TOOLS[S.tool];
  if (k === '[' || k === ']') { if (T.size != null) { T.size = clamp(T.size * (k === ']' ? 1.15 : 1 / 1.15), 1, T.shape === 2 && S.tool !== 'text' ? 20 : 160); syncToolUI(); drawOverlay(); savePrefs(); } return; }
  if (/^[0-9]$/.test(k) && !e.altKey) { if (k === '0') { fitView(); return; } if (T.op != null) { T.op = +k * 10; syncToolUI(); toast(t('Tinta') + ' ' + T.op + '%'); savePrefs(); } return; }
  if (k === '+' || k === '=') zoomAt(1.25, SW / 2, SH / 2);
  else if (k === '-') zoomAt(0.8, SW / 2, SH / 2);
  else if (k === 'g') $('btnGuides').click();
  else if (k === 'r') $('btnRot').click();
  else if (k === 'd') shakeCrumbs();
  else if (k === 'y') openPanel('lib');
  else if (k === 'm') setSound(!S.snd.on);
  else if (k === 'x') { const a = TOOLS[curColorTool()].color; setColor(S.recent.find(c => c !== a) || a, 'Intercambio'); }
});
window.addEventListener('keyup', e => {
  if (e.key === 'Shift') shiftDown = false;
  if (e.key === ' ') { spaceDown = false; $('stage').classList.remove('pan'); }
});
window.addEventListener('blur', () => { shiftDown = spaceDown = false; $('stage').classList.remove('pan'); });

/* ---------------------------------------------------------------------
   15b. LIBRERÍA: personas, vegetación, entorno, cielos, materiales y los
   elementos propios del usuario. Diseños de Samuel Alejandro Aguilar Martínez.
   Cada imagen se separa en sus tintas y se deposita con el motor espectral,
   así se mezcla con el papel y con lo dibujado como plumón y acuarela reales.
   --------------------------------------------------------------------- */
TOOLS.place = { name: 'Colocar', title: 'Colocar elemento', desc: 'Toca la hoja para colocar el elemento elegido en la librería. Esc para terminar.', key: '', ic: '' };
TOOLS.material = { name: 'Material', title: 'Pintar material', desc: 'Pinta o traza un contorno para rellenarlo con el material elegido. Se arma con piezas al azar para que no se vea repetido.', key: '', ic: '' };
TOOLS.libimg = { hidden: true, layer: 'color', shape: 1, mode: 0, size: 4, op: 100, color: null };

const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let q = Math.imul(a ^ a >>> 15, 1 | a); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
const LIB_CATS = ['people', 'plants', 'env', 'sky', 'mat', 'mine'];
const LIB_ITEMS = { people: [], plants: [], env: [], sky: [], mat: [], mine: [] };
const LIB = {
  cat: 'people', item: null, filter: store.get('libFilter', 'all'), ppm: store.get('libPpm', 0), mult: store.get('libMult', 100), flip: false,
  mat: { item: null, mode: store.get('matMode', 'brush'), size: store.get('matSize', 60), scale: store.get('matScale', 100), op: store.get('matOp', 85), ang: store.get('matAng', 0) },
};
const libPpm = () => LIB.ppm || Math.round(S.doc.h / 14);   // por omisión una persona mide 1/8 del alto de la hoja
const itemName = it => it.custom ? it.name : (LANG === 'en' ? it.en : it.es);
function growBB(st, x0, y0, x1, y1) { const b = st.bb; b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); }

// --- librería incluida (lib/index.json + imágenes .webp del mismo origen)
async function libLoadBuiltin() {
  try {
    const r = await fetch('lib/index.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json(); if (!j || j.format !== 'inkgrain-builtin' || !Array.isArray(j.items)) return;
    const span = v => Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n >= 0 && n < 2e8);
    for (const x of j.items) {
      if (!x || typeof x.id !== 'string' || !/^[a-z0-9-]{2,40}$/.test(x.id) || !LIB_ITEMS[x.cat] || x.cat === 'mine' || !span(x.img) || !span(x.th)) continue;
      const it = { id: x.id, cat: x.cat, es: String(x.es || x.id), en: String(x.en || x.es || x.id), style: x.style === 'bn' ? 'bn' : 'color', builtin: true, img: x.img, th: x.th, thumb: '' };
      if (x.mh > 0) it.mh = +x.mh; else if (x.mw > 0) it.mw = +x.mw; else if (x.sheet > 0) it.sheet = +x.sheet; else if (x.band) it.band = 'sky';
      if (x.cat === 'mat') { it.mm = clamp(+x.mm || 1, 0.1, 10); it.tile = ['grid', 'grain', 'free'].includes(x.tile) ? x.tile : 'free'; }
      LIB_ITEMS[x.cat].push(it);
    }
    libThumbs();
  } catch (e) { }
}
// cada categoría viene en un solo archivo (lib/<categoría>.pack) y las miniaturas en lib/thumbs.pack:
// índice con posición y tamaño de cada imagen WEBP dentro del paquete
const PACKS = {};
function libPack(name) {
  if (!/^[a-z]{2,12}$/.test(name)) return Promise.reject(new Error('pack'));
  if (!PACKS[name]) PACKS[name] = fetch('lib/' + name + '.pack').then(r => { if (!r.ok) throw new Error('pack'); return r.arrayBuffer(); }).catch(e => { delete PACKS[name]; throw e; });
  return PACKS[name];
}
const packBlob = (buf, [off, len]) => { if (off + len > buf.byteLength) throw new Error('pack'); return new Blob([new Uint8Array(buf, off, len)], { type: 'image/webp' }); };
async function libThumbs() {
  try {
    const buf = await libPack('thumbs');
    for (const cat of LIB_CATS) for (const it of LIB_ITEMS[cat]) if (it.builtin && !it.thumb) { try { it.thumb = URL.createObjectURL(packBlob(buf, it.th)); } catch (e) { } }
    if ($('libGrid')) renderLibGrid();
  } catch (e) { }
}
// carga la imagen y prepara sus tintas solo cuando se usa
function libReady(it) {
  if (it.cv) return Promise.resolve(it);
  if (!it.loading) it.loading = (async () => {
    const bmp = await createImageBitmap(packBlob(await libPack(it.cat), it.img));
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0); bmp.close && bmp.close();
    it.pal = minePalette(cv); it.disp = mineDisplay(cv); it.cv = cv; return it;
  })().catch(e => { it.loading = null; throw e; });
  return it.loading;
}

// --- análisis de imágenes: papel -> transparente; tintas -> paleta en densidad óptica
const MINE_MAX_SIDE = 2000, MINE_MAX_ITEMS = 300, MINE_KINDS = { person: 1.7, tree: 6, shrub: 1.2, sky: 0, ground: 0 };
const MINE = { kind: store.get('mineKind', 'person') };
function mineAnalyze(img) {
  let w = img.width, h = img.height; const s = Math.min(1, MINE_MAX_SIDE / Math.max(w, h)); w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const k = c.getContext('2d', { willReadFrequently: true }); k.fillStyle = '#fff'; k.fillRect(0, 0, w, h); k.drawImage(img, 0, 0, w, h);
  const d = k.getImageData(0, 0, w, h).data;
  const border = [[], [], []], bw = Math.max(1, Math.round(Math.min(w, h) * 0.02));
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < bw || y < bw || x >= w - bw || y >= h - bw) { const i = (y * w + x) * 4; border[0].push(d[i]); border[1].push(d[i + 1]); border[2].push(d[i + 2]); }
  const med = a => { a.sort((p, q) => p - q); return Math.max(60, a[a.length >> 1] || 255); };
  const paper = [med(border[0]), med(border[1]), med(border[2])];
  const T = new Float32Array(w * h * 3); let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x), p = i * 4; let mn = 1;
    for (let ch = 0; ch < 3; ch++) { const v = Math.min(1, d[p + ch] / paper[ch]); T[i * 3 + ch] = v; mn = Math.min(mn, v); }
    if (1 - mn > 0.07) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const pad = 3; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, chh = y1 - y0 + 1, out = document.createElement('canvas'); out.width = cw; out.height = chh;
  const ok = out.getContext('2d'), od = ok.createImageData(cw, chh);
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
    const i = ((y + y0) * w + x + x0) * 3, o = (y * cw + x) * 4; let mn = 1;
    for (let ch = 0; ch < 3; ch++) mn = Math.min(mn, T[i + ch]);
    const clean = 1 - mn < 0.05;
    // orillas suaves: si el dibujo toca el borde de la imagen (una sombra cortada), se desvanece en vez de quedar recto
    const ex = Math.min(x + x0, w - 1 - x - x0, y + y0, h - 1 - y - y0), fe = Math.min(1, ex / Math.max(4, Math.min(w, h) * 0.025));
    for (let ch = 0; ch < 3; ch++) od.data[o + ch] = clean ? 255 : Math.round((1 - (1 - T[i + ch]) * fe) * 255);
    od.data[o + 3] = 255;
  }
  ok.putImageData(od, 0, 0);
  return out;
}
const ODv = v => -Math.log10(Math.max(v, 0.004));
function feat(od) { const m = Math.hypot(od[0], od[1], od[2]) || 1e-6; return [od[0] / m, od[1] / m, od[2] / m, Math.min(m, 2.5) * 0.22]; }
const dist4 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2;
function minePalette(cv) {
  const k = cv.getContext('2d', { willReadFrequently: true }), d = k.getImageData(0, 0, cv.width, cv.height).data, S_ = [];
  const step = Math.max(1, Math.floor(Math.sqrt(cv.width * cv.height / 25000)));
  for (let y = 0; y < cv.height; y += step) for (let x = 0; x < cv.width; x += step) {
    const p = (y * cv.width + x) * 4, od = [ODv(d[p] / 255), ODv(d[p + 1] / 255), ODv(d[p + 2] / 255)];
    if (Math.max(...od) > 0.035) S_.push(od);
  }
  if (!S_.length) return [];
  const F = S_.map(feat), K = Math.min(8, F.length), C = [F[0]];
  while (C.length < K) { let bi = 0, bd = -1; F.forEach((f, i) => { let m = 1e9; C.forEach(c => { m = Math.min(m, dist4(f, c)); }); if (m > bd) { bd = m; bi = i; } }); C.push(F[bi].slice()); }
  const lab = new Int16Array(F.length);
  for (let it = 0; it < 10; it++) {
    F.forEach((f, i) => { let b = 0, bd = 1e9; C.forEach((c, j) => { const q = dist4(f, c); if (q < bd) { bd = q; b = j; } }); lab[i] = b; });
    const acc = C.map(() => [0, 0, 0, 0, 0]);
    F.forEach((f, i) => { const a = acc[lab[i]]; for (let q = 0; q < 4; q++) a[q] += f[q]; a[4]++; });
    acc.forEach((a, j) => { if (a[4]) C[j] = a.slice(0, 4).map(v => v / a[4]); });
  }
  return C.map((c, j) => {
    const dir = c.slice(0, 3), n = Math.hypot(...dir) || 1, u = dir.map(v => v / n), proj = [];
    S_.forEach((od, i) => { if (lab[i] === j) proj.push(od[0] * u[0] + od[1] * u[1] + od[2] * u[2]); });
    if (proj.length < 3) return null;
    proj.sort((a, b) => a - b); const m = Math.max(0.08, proj[Math.floor(proj.length * 0.92)]);
    return { u, m, n: proj.length };
  }).filter(Boolean);
}
const inkHex = ink => '#' + ink.u.map(v => Math.round(clamp(Math.pow(10, -v * ink.m), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
const isLineInk = ink => ink.m > 0.55 && Math.max(...ink.u) - Math.min(...ink.u) < 0.18;
function mineDisplay(cv) {   // versión con transparencia para miniaturas y vista previa
  const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
  const k = cv.getContext('2d', { willReadFrequently: true }), d = k.getImageData(0, 0, cv.width, cv.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const mn = Math.min(p[i], p[i + 1], p[i + 2]) / 255, a = 1 - mn;
    if (a < 0.01) { p[i + 3] = 0; continue; }
    for (let ch = 0; ch < 3; ch++) p[i + ch] = clamp((p[i + ch] / 255 - mn) / a, 0, 1) * 255;
    p[i + 3] = a * 255;
  }
  o.getContext('2d').putImageData(d, 0, 0); return o;
}

// --- depósito: cada tinta de la imagen va al motor como un trazo (un solo paso de deshacer)
function depositInks(x0, y0, w, h, px, maskA, pal, op, splitLines) {
  const N = w * h, amt = pal.map(() => new Uint8ClampedArray(N));
  for (let i = 0; i < N; i++) {
    const m = maskA ? maskA[i] / 255 : 1; if (m <= 0) continue;
    const p = i * 4, od = [ODv(px[p] / 255), ODv(px[p + 1] / 255), ODv(px[p + 2] / 255)];
    if (Math.max(od[0], od[1], od[2]) < 0.03) continue;
    const f = feat(od); let b = 0, bd = 1e9;
    pal.forEach((ink, j) => { const q = (f[0] - ink.u[0]) ** 2 + (f[1] - ink.u[1]) ** 2 + (f[2] - ink.u[2]) ** 2 + (f[3] - Math.min(ink.m, 2.5) * 0.22) ** 2 * 0.3; if (q < bd) { bd = q; b = j; } });
    const ink = pal[b]; amt[b][i] = clamp((od[0] * ink.u[0] + od[1] * ink.u[1] + od[2] * ink.u[2]) / ink.m, 0, 1) * 255 * m;
  }
  const collect = [], c = E.textC; if (c.width !== S.doc.w || c.height !== S.doc.h) { c.width = S.doc.w; c.height = S.doc.h; }
  const ck = c.getContext('2d');
  pal.forEach((ink, j) => {
    const layer = splitLines && isLineInk(ink) ? 'line' : 'color'; if (!S.layers[layer].vis) return;
    const a = amt[j]; let any = false; for (let i = 0; i < N; i += 7) if (a[i]) { any = true; break; } if (!any) return;
    const st = beginSynthetic('libimg', layer, odOf(inkHex(ink)), op); st.collect = collect; st.rad = 1.5;
    ck.setTransform(1, 0, 0, 1, 0, 0); ck.clearRect(0, 0, c.width, c.height);
    const id = ck.createImageData(w, h);
    for (let i = 0; i < N; i++) { const o = i * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = 255; id.data[o + 3] = a[i]; }
    ck.putImageData(id, x0, y0);
    gl.bindTexture(gl.TEXTURE_2D, E.cov); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    growBB(st, x0, y0, x0 + w, y0 + h); endStroke();
  });
  if (collect.length) pushHistory({ kind: 'multi', items: collect, px: collect.reduce((s, e) => s + e.px, 0) });
  return collect.length;
}

// --- colocar elementos: tamaño real según su tipo
function itemFrame(it, X, Y) {
  const iw = it.cv ? it.cv.width : 1, ih = it.cv ? it.cv.height : 1, k = LIB.mult / 100, fl = LIB.flip ? -1 : 1;
  if (it.band) { const w = S.doc.w * k, h = w * ih / iw; return { x: X - w / 2, y: Y - h / 2, w, h, fl, band: true }; }
  if (it.sheet) { const w = S.doc.w * it.sheet * k, h = w * ih / iw; return { x: X - w / 2, y: Y - h, w, h, fl }; }
  if (it.mw) { const w = it.mw * libPpm() * k, h = w * ih / iw; return { x: X - w / 2, y: Y - h / 2, w, h, fl }; }
  const h = (it.mh || 1.7) * libPpm() * k, w = h * iw / ih; return { x: X - w / 2, y: Y - h, w, h, fl };
}
async function placeImage(it, X, Y) {
  if (!it.cv) { try { await libReady(it); } catch (e) { toast(t('No se pudo cargar el elemento')); return; } }
  settle(); if (TR) trCommit();
  const F = itemFrame(it, X, Y), x0 = Math.floor(F.x), y0 = Math.floor(F.y), w = Math.ceil(F.w), h = Math.ceil(F.h);
  const cx0 = clamp(x0, 0, S.doc.w), cy0 = clamp(y0, 0, S.doc.h), cx1 = clamp(x0 + w, 0, S.doc.w), cy1 = clamp(y0 + h, 0, S.doc.h);
  if (cx1 - cx0 < 2 || cy1 - cy0 < 2) { toast(t('El elemento quedó fuera de la hoja')); return; }
  const tmp = document.createElement('canvas'); tmp.width = cx1 - cx0; tmp.height = cy1 - cy0;
  const tk = tmp.getContext('2d', { willReadFrequently: true }); tk.fillStyle = '#fff'; tk.fillRect(0, 0, tmp.width, tmp.height); tk.imageSmoothingQuality = 'high';
  tk.setTransform(F.fl, 0, 0, 1, (F.fl < 0 ? x0 + w : x0) - cx0, y0 - cy0); tk.drawImage(it.cv, 0, 0, w, h);
  depositInks(cx0, cy0, tmp.width, tmp.height, tk.getImageData(0, 0, tmp.width, tmp.height).data, null, it.pal, 1, true);
  sndBurst('drip'); drawOverlay();
}
function drawLibGhost(c) {
  if (!hover) return;
  if (S.tool === 'material') { drawMatOverlay(c); return; }
  if (S.tool !== 'place' || !LIB.item) return;
  const it = LIB.item, [dx, dy] = screenToDoc(hover.x, hover.y);
  if (it.disp) {
    const F = itemFrame(it, dx, dy), a = docToScreen(F.x, F.y), b = docToScreen(F.x + F.w, F.y + F.h);
    c.save(); c.globalAlpha = 0.5;
    if (F.fl < 0) { c.translate(b[0], a[1]); c.scale(-1, 1); c.drawImage(it.disp, 0, 0, b[0] - a[0], b[1] - a[1]); } else c.drawImage(it.disp, a[0], a[1], b[0] - a[0], b[1] - a[1]);
    c.restore();
  }
  c.strokeStyle = '#f5a524'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(hover.x - 10, hover.y); c.lineTo(hover.x + 10, hover.y); c.moveTo(hover.x, hover.y - 10); c.lineTo(hover.x, hover.y + 10); c.stroke();
}

/* --- MATERIALES: textura armada al azar a partir de la muestra ---
   Se construye un "mosaico" de 4 a 6 muestras con piezas al azar (desplazadas, giradas o volteadas
   según el material, con orillas suaves y ligeros cambios de tono) que se repite sin costuras, y encima
   una variación lenta de intensidad, como cuando se pinta a mano. Ladrillo, teja y espiga conservan sus
   hiladas alineadas; la madera y el vidrio conservan la dirección de la veta. */
function matSuper(it, tilePx, rng) {
  const src = it.cv, cells = clamp(Math.floor(1800 / tilePx), 3, 6), SZ = Math.max(8, Math.round(tilePx * cells));
  const sup = document.createElement('canvas'); sup.width = sup.height = SZ; const k = sup.getContext('2d'); k.imageSmoothingQuality = 'high';
  const t = SZ / cells;
  const stamp = (cx, cy, size, rot, fh, fv, sx, sy, sw, sh, tone) => {
    for (const ox of [-SZ, 0, SZ]) for (const oy of [-SZ, 0, SZ]) {   // copias para que el mosaico cierre sin costura
      const X = cx + ox, Y = cy + oy; if (X + size < 0 || Y + size < 0 || X - size > SZ || Y - size > SZ) continue;
      k.save(); k.translate(X, Y); k.rotate(rot); k.scale(fh, fv); k.drawImage(src, sx, sy, sw, sh, -size / 2, -size / 2, size, size); k.restore();
    }
    if (tone) { k.save(); k.globalCompositeOperation = 'source-atop'; k.globalAlpha = Math.abs(tone); k.fillStyle = tone > 0 ? '#fff' : '#3a2a20'; k.fillRect(cx - size / 2, cy - size / 2, size, size); k.restore(); }
  };
  // base: muestras alineadas (sin huecos)
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    const fh = it.tile === 'free' || it.tile === 'grid' ? (rng() < 0.5 ? -1 : 1) : 1;
    stamp(x * t + t / 2, y * t + t / 2, t * 1.002, 0, fh, 1, 0, 0, src.width, src.height, 0);
  }
  if (it.tile === 'grid') {
    // hiladas alineadas: cada muestra recibe un leve cambio de tono y orillas mezcladas con la vecina
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) { const tn = (rng() - 0.5) * 0.12; if (Math.abs(tn) > 0.02) { k.save(); k.globalAlpha = Math.abs(tn); k.fillStyle = tn > 0 ? '#fff' : '#4a2a1a'; k.fillRect(x * t, y * t, t, t); k.restore(); } }
    return sup;
  }
  // piezas al azar con orilla suave
  const ps = Math.round(t * 0.85), pc = document.createElement('canvas'); pc.width = pc.height = ps; const pk = pc.getContext('2d');
  const fm = document.createElement('canvas'); fm.width = fm.height = ps; const fk = fm.getContext('2d');
  const gr = fk.createRadialGradient(ps / 2, ps / 2, ps * 0.22, ps / 2, ps / 2, ps * 0.5); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); fk.fillStyle = gr; fk.fillRect(0, 0, ps, ps);
  const n = Math.round(cells * cells * 2.2), sw = src.width * 0.7, sh = src.height * 0.7;
  for (let i = 0; i < n; i++) {
    const sx = rng() * (src.width - sw), sy = rng() * (src.height - sh);
    pk.globalCompositeOperation = 'source-over'; pk.clearRect(0, 0, ps, ps); pk.drawImage(src, sx, sy, sw, sh, 0, 0, ps, ps);
    const tn = (rng() - 0.5) * 0.14; if (Math.abs(tn) > 0.02) { pk.globalAlpha = Math.abs(tn); pk.fillStyle = tn > 0 ? '#fff' : '#3a2a20'; pk.fillRect(0, 0, ps, ps); pk.globalAlpha = 1; }
    pk.globalCompositeOperation = 'destination-in'; pk.drawImage(fm, 0, 0);
    const rot = it.tile === 'free' ? rng() * Math.PI * 2 : (rng() < 0.5 ? 0 : Math.PI), fh = rng() < 0.5 ? -1 : 1;
    const cx = rng() * SZ, cy = rng() * SZ, size = ps * (0.9 + rng() * 0.3);
    for (const ox of [-SZ, 0, SZ]) for (const oy of [-SZ, 0, SZ]) {
      const X = cx + ox, Y = cy + oy; if (X + size < 0 || Y + size < 0 || X - size > SZ || Y - size > SZ) continue;
      k.save(); k.translate(X, Y); k.rotate(rot); k.scale(fh, 1); k.drawImage(pc, -size / 2, -size / 2, size, size); k.restore();
    }
  }
  return sup;
}
function matSynth(it, seed) {
  const W = S.doc.w, H = S.doc.h, rng = mulberry(seed);
  const tilePx = Math.max(12, it.mm * libPpm() * LIB.mat.scale / 100);
  const sup = matSuper(it, tilePx, rng);
  const tex = MAT.tex && MAT.tex.width === W && MAT.tex.height === H ? MAT.tex : (MAT.tex = document.createElement('canvas'));
  tex.width = W; tex.height = H; const k = tex.getContext('2d', { willReadFrequently: true });
  k.fillStyle = '#fff'; k.fillRect(0, 0, W, H);
  const pat = k.createPattern(sup, 'repeat'), ang = LIB.mat.ang * Math.PI / 180, ox = rng() * sup.width, oy = rng() * sup.height;
  k.save(); k.translate(W / 2, H / 2); k.rotate(ang); k.translate(ox, oy); k.fillStyle = pat; const R = Math.hypot(W, H);
  k.fillRect(-R - ox, -R - oy, 2 * R, 2 * R); k.restore();
  // variación lenta de intensidad (mano que carga más o menos tinta)
  for (let i = 0; i < 7; i++) {
    const x = rng() * W, y = rng() * H, r = (0.25 + rng() * 0.45) * Math.max(W, H), g = k.createRadialGradient(x, y, 0, x, y, r);
    const light = rng() < 0.55; g.addColorStop(0, light ? 'rgba(255,255,255,0.22)' : 'rgba(40,30,25,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    k.fillStyle = g; k.fillRect(0, 0, W, H);
  }
  return tex;
}
const MAT = { st: null, tex: null, mask: null, prev: null };
function matCanvas(name) {
  let c = MAT[name]; if (!c) c = MAT[name] = document.createElement('canvas');
  if (c.width !== S.doc.w || c.height !== S.doc.h) { c.width = S.doc.w; c.height = S.doc.h; }
  return c;
}
function matBegin(x, y, p, pid) {
  const it = LIB.mat.item; if (!it) return false;
  if (!it.cv) { libReady(it).then(() => drawOverlay()).catch(() => { }); toast(t('Cargando material…')); return false; }
  settle(); if (TR) trCommit();
  matSynth(it, (Math.random() * 1e9) | 0);
  const m = matCanvas('mask'), pv = matCanvas('prev');
  m.getContext('2d').clearRect(0, 0, m.width, m.height); pv.getContext('2d').clearRect(0, 0, pv.width, pv.height);
  MAT.st = { pid, mode: LIB.mat.mode, pts: [[x, y, p]], bb: { x0: x, y0: y, x1: x, y1: y } };
  if (MAT.st.mode === 'brush') matDab(x, y, p, x, y, p);
  drawOverlay(); return true;
}
function matDab(x0, y0, p0, x1, y1, p1) {
  const st = MAT.st, r0 = LIB.mat.size / 2 * (0.55 + 0.45 * p0), r1 = LIB.mat.size / 2 * (0.55 + 0.45 * p1);
  const k = MAT.mask.getContext('2d'); k.fillStyle = '#fff'; k.strokeStyle = '#fff'; k.lineCap = 'round';
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / Math.max(1, Math.min(r0, r1) * 0.35)));
  for (let i = 0; i <= n; i++) { const f = i / n, r = lerp(r0, r1, f); k.beginPath(); k.arc(lerp(x0, x1, f), lerp(y0, y1, f), r, 0, Math.PI * 2); k.fill(); }
  const r = Math.max(r0, r1) + 2;
  matRefresh(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r);
}
function matRefresh(x0, y0, x1, y1) {   // vista previa: textura recortada por la máscara, solo en la zona que cambió
  const st = MAT.st; growBB(st, x0, y0, x1, y1);
  x0 = clamp(Math.floor(x0), 0, S.doc.w); y0 = clamp(Math.floor(y0), 0, S.doc.h); x1 = clamp(Math.ceil(x1), 0, S.doc.w); y1 = clamp(Math.ceil(y1), 0, S.doc.h);
  const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return;
  const k = MAT.prev.getContext('2d'); k.save(); k.clearRect(x0, y0, w, h);
  k.drawImage(MAT.tex, x0, y0, w, h, x0, y0, w, h); k.globalCompositeOperation = 'destination-in'; k.drawImage(MAT.mask, x0, y0, w, h, x0, y0, w, h); k.restore();
}
function matMove(x, y, p) {
  const st = MAT.st, l = st.pts[st.pts.length - 1];
  if (Math.hypot(x - l[0], y - l[1]) < 1.2) return;
  st.pts.push([x, y, p]);
  if (st.mode === 'brush') matDab(l[0], l[1], l[2], x, y, p);
  drawOverlay();
}
function matEnd() {
  const st = MAT.st; MAT.st = null; if (!st) return;
  if (st.mode === 'lasso') {
    if (st.pts.length < 3) { drawOverlay(); return; }
    const k = MAT.mask.getContext('2d'); k.fillStyle = '#fff'; k.beginPath(); st.pts.forEach((q, i) => i ? k.lineTo(q[0], q[1]) : k.moveTo(q[0], q[1])); k.closePath(); k.fill();
    const xs = st.pts.map(q => q[0]), ys = st.pts.map(q => q[1]); growBB(st, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  }
  const x0 = clamp(Math.floor(st.bb.x0) - 2, 0, S.doc.w), y0 = clamp(Math.floor(st.bb.y0) - 2, 0, S.doc.h), x1 = clamp(Math.ceil(st.bb.x1) + 2, 0, S.doc.w), y1 = clamp(Math.ceil(st.bb.y1) + 2, 0, S.doc.h);
  const w = x1 - x0, h = y1 - y0;
  if (w > 1 && h > 1) {
    const px = MAT.tex.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, w, h).data;
    const md = MAT.mask.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, w, h).data, ma = new Uint8ClampedArray(w * h);
    for (let i = 0; i < ma.length; i++) ma[i] = md[i * 4 + 3];
    depositInks(x0, y0, w, h, px, ma, LIB.mat.item.pal, LIB.mat.op / 100, false);
    sndBurst('drip');
  }
  MAT.prev.getContext('2d').clearRect(0, 0, MAT.prev.width, MAT.prev.height); drawOverlay();
}
function drawMatOverlay(c) {
  const v = S.view, cs = Math.cos(v.r) * v.s, sn = Math.sin(v.r) * v.s;
  if (MAT.st && MAT.prev) {
    c.save(); c.setTransform(DPR * cs, DPR * sn, -DPR * sn, DPR * cs, DPR * v.tx, DPR * v.ty); c.globalAlpha = 0.92; c.drawImage(MAT.prev, 0, 0);
    if (MAT.st.mode === 'lasso' && MAT.st.pts.length > 1) { c.globalAlpha = 1; c.lineWidth = 1.5 / v.s; c.setLineDash([6 / v.s, 4 / v.s]); c.strokeStyle = '#f5a524'; c.beginPath(); MAT.st.pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); }
    c.restore();
  }
  if (LIB.mat.mode === 'brush') { const r = LIB.mat.size / 2 * v.s; c.strokeStyle = 'rgba(245,165,36,.9)'; c.lineWidth = 1.2; c.beginPath(); c.arc(hover.x, hover.y, Math.max(2, r), 0, Math.PI * 2); c.stroke(); }
  else { c.strokeStyle = '#f5a524'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(hover.x - 8, hover.y); c.lineTo(hover.x + 8, hover.y); c.moveTo(hover.x, hover.y - 8); c.lineTo(hover.x, hover.y + 8); c.stroke(); }
}

// --- MIS ELEMENTOS: importar, guardar y compartir librerías propias
function mineApplyKind(it, kind) { it.kind = MINE_KINDS[kind] !== undefined ? kind : 'person'; delete it.mh; delete it.band; if (it.kind === 'sky' || it.kind === 'ground') it.band = it.kind; else it.mh = MINE_KINDS[it.kind]; }
async function mineFromBlob(blob, name, kind, id) {
  const bmp = await createImageBitmap(blob);
  if (bmp.width > 4096 || bmp.height > 4096) return null;
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0);
  const pal = minePalette(cv); if (!pal.length) return null;
  const it = { id: id || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name || t('Elemento')).slice(0, 60), custom: true, cat: 'mine', cv, disp: mineDisplay(cv), pal, blob };
  const s = chromaOf(cv); it.style = s > 0.035 ? 'color' : 'bn';
  mineApplyKind(it, kind); return it;
}
function chromaOf(cv) {
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data; let s = 0, n = 0;
  for (let i = 0; i < d.length; i += 4 * 7) { const o = [ODv(d[i] / 255), ODv(d[i + 1] / 255), ODv(d[i + 2] / 255)], mx = Math.max(...o); if (mx > 0.08) { s += mx - Math.min(...o); n++; } }
  return n ? s / n : 0;
}
async function mineSaveAll() {
  try { await DB.put('mine', LIB_ITEMS.mine.map(it => ({ id: it.id, name: it.name, kind: it.kind, png: it.blob }))); } catch (e) { toast(t('No se pudo guardar la librería en este dispositivo')); }
}
async function mineLoad() {
  try {
    const list = await DB.get('mine'); if (!Array.isArray(list)) return;
    for (const r of list.slice(0, MINE_MAX_ITEMS)) { if (!(r && r.png instanceof Blob)) continue; const it = await mineFromBlob(r.png, r.name, r.kind, r.id).catch(() => null); if (it) LIB_ITEMS.mine.push(it); }
  } catch (e) { }
}
async function mineImportFiles(files) {
  let n = 0, bad = 0;
  for (const f of files) {
    if (LIB_ITEMS.mine.length >= MINE_MAX_ITEMS) break;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 25e6) { bad++; continue; }
    try {
      const bmp = await createImageBitmap(f), cv = mineAnalyze(bmp); bmp.close && bmp.close();
      if (!cv) { bad++; continue; }
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      const it = await mineFromBlob(blob, f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), MINE.kind);
      if (it) { LIB_ITEMS.mine.push(it); n++; } else bad++;
    } catch (e) { bad++; }
  }
  await mineSaveAll(); LIB.cat = 'mine'; syncLibUI();
  toast(tf('Se importaron {0} elementos', n) + (bad ? ' · ' + tf('{0} no se pudieron leer', bad) : ''));
}
async function mineExport() {
  if (!LIB_ITEMS.mine.length) { toast(t('Tu librería está vacía')); return; }
  const b64 = blob => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  const items = await Promise.all(LIB_ITEMS.mine.map(async it => ({ name: it.name, kind: it.kind, png: await b64(it.blob) })));
  const data = JSON.stringify({ format: 'inkgrain-library', version: 1, created: new Date().toISOString(), items });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = 'mi-libreria.inkgrain.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function mineImportLibrary(file) {
  if (file.size > 150e6) { toast(t('El archivo es demasiado grande')); return; }
  let j; try { j = JSON.parse(await file.text()); } catch (e) { toast(t('Ese archivo no es una librería de Inkgrain')); return; }
  if (!j || j.format !== 'inkgrain-library' || !Array.isArray(j.items)) { toast(t('Ese archivo no es una librería de Inkgrain')); return; }
  let n = 0;
  for (const r of j.items.slice(0, MINE_MAX_ITEMS)) {
    if (LIB_ITEMS.mine.length >= MINE_MAX_ITEMS) break;
    if (!r || typeof r.png !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(r.png) || r.png.length > 30e6) continue;
    try {
      const bin = atob(r.png.slice(r.png.indexOf(',') + 1)), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const it = await mineFromBlob(new Blob([u8], { type: 'image/png' }), typeof r.name === 'string' ? r.name : '', typeof r.kind === 'string' ? r.kind : 'person');
      if (it) { LIB_ITEMS.mine.push(it); n++; }
    } catch (e) { }
  }
  await mineSaveAll(); LIB.cat = 'mine'; syncLibUI(); toast(tf('Se importaron {0} elementos', n));
}
async function mineDelete(id) { LIB_ITEMS.mine = LIB_ITEMS.mine.filter(x => x.id !== id); if (LIB.item && LIB.item.id === id) { LIB.item = null; selectTool(S.prevTool); } await mineSaveAll(); syncLibUI(); }

// --- panel
function drawMineThumb(k, it) {
  k.fillStyle = '#f2ece0'; k.fillRect(0, 0, 168, 168);
  const s = Math.min(150 / it.cv.width, 150 / it.cv.height), w = it.cv.width * s, h = it.cv.height * s;
  k.drawImage(it.disp, 84 - w / 2, it.band ? 84 - h / 2 : 160 - h, w, h);
}
function renderLibGrid() {
  const all = LIB_ITEMS[LIB.cat], items = LIB.cat === 'mat' || LIB.filter === 'all' ? all : all.filter(it => it.style === LIB.filter);
  const sel = LIB.cat === 'mat' ? LIB.mat.item : LIB.item, active = it => sel === it && (S.tool === 'place' || S.tool === 'material');
  $('libGrid').innerHTML = items.map(it => `<button class="libItem${active(it) ? ' on' : ''}${LIB.cat === 'mat' ? ' mat' : ''}" data-id="${escapeHtml(it.id)}" title="${escapeHtml(itemName(it))}">`
    + (it.builtin ? (it.thumb ? `<img src="${escapeHtml(it.thumb)}" alt="" decoding="async" draggable="false">` : `<span class="libWait"></span>`) : `<canvas width="168" height="168"></canvas>`)
    + `<span>${escapeHtml(itemName(it))}</span>${it.custom ? `<span class="libDel" role="button" tabindex="0" aria-label="${escapeHtml(t('Quitar de mi librería'))}" title="${escapeHtml(t('Quitar de mi librería'))}">×</span>` : ''}</button>`).join('')
    + (!items.length ? `<p class="mini libEmpty">${escapeHtml(LIB.cat === 'mine' ? t('Aún no tienes elementos. Importa imágenes PNG o JPG con fondo blanco o transparente: personas, árboles, cielos…') : t('No hay elementos con este filtro.'))}</p>` : '');
  $('libGrid').querySelectorAll('.libItem').forEach(b => {
    const it = items.find(x => x.id === b.dataset.id);
    const cv = b.querySelector('canvas'); if (cv) drawMineThumb(cv.getContext('2d'), it);
    const del = b.querySelector('.libDel');
    if (del) { const go = e => { e.stopPropagation(); e.preventDefault(); mineDelete(it.id); }; del.onclick = go; del.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') go(e); }; }
    b.onclick = () => {
      if (it.cat === 'mat') { LIB.mat.item = it; selectTool('material'); toast(tf(LIB.mat.mode === 'brush' ? 'Pinta con {0}' : 'Traza el contorno a rellenar con {0}', itemName(it))); }
      else { LIB.item = it; selectTool('place'); toast(tf('Toca la hoja para colocar: {0}', itemName(it))); }
      if (!it.cv) libReady(it).then(() => drawOverlay()).catch(() => toast(t('No se pudo cargar el elemento')));
      renderLibGrid();
    };
  });
}
function syncLibUI() {
  document.querySelectorAll('#libCat button').forEach(b => b.classList.toggle('on', b.dataset.c === LIB.cat));
  document.querySelectorAll('#libFilter button').forEach(b => b.classList.toggle('on', b.dataset.f === LIB.filter));
  document.querySelectorAll('#matMode button').forEach(b => b.classList.toggle('on', b.dataset.m === LIB.mat.mode));
  $('mineBox').hidden = LIB.cat !== 'mine'; $('matBox').hidden = LIB.cat !== 'mat'; $('placeBox').hidden = LIB.cat === 'mat'; $('matOpts').hidden = LIB.cat !== 'mat'; $('libFilter').hidden = LIB.cat === 'mat';
  $('libScale').value = libPpm(); $('libScaleV').textContent = libPpm() + ' px';
  $('libMult').value = LIB.mult; $('libMultV').textContent = LIB.mult + '%';
  $('matSize').value = LIB.mat.size; $('matSizeV').textContent = LIB.mat.size + ' px';
  $('matScale').value = LIB.mat.scale; $('matScaleV').textContent = LIB.mat.scale + '%';
  $('matAng').value = LIB.mat.ang; $('matAngV').textContent = LIB.mat.ang + '°';
  $('matOp').value = LIB.mat.op; $('matOpV').textContent = LIB.mat.op + '%';
  $('matSizeRow').hidden = LIB.mat.mode !== 'brush';
  $('libFlip').checked = LIB.flip;
  renderLibGrid();
}
document.querySelectorAll('#libCat button').forEach(b => b.onclick = () => { LIB.cat = b.dataset.c; syncLibUI(); });
document.querySelectorAll('#libFilter button').forEach(b => b.onclick = () => { LIB.filter = b.dataset.f; store.set('libFilter', LIB.filter); syncLibUI(); });
document.querySelectorAll('#matMode button').forEach(b => b.onclick = () => { LIB.mat.mode = b.dataset.m; store.set('matMode', LIB.mat.mode); syncLibUI(); drawOverlay(); });
bindRange(['libScale'], v => { LIB.ppm = v; store.set('libPpm', v); $('libScaleV').textContent = v + ' px'; drawOverlay(); });
bindRange(['libMult'], v => { LIB.mult = v; store.set('libMult', v); $('libMultV').textContent = v + '%'; drawOverlay(); });
bindRange(['matSize'], v => { LIB.mat.size = v; store.set('matSize', v); $('matSizeV').textContent = v + ' px'; drawOverlay(); });
bindRange(['matScale'], v => { LIB.mat.scale = v; store.set('matScale', v); $('matScaleV').textContent = v + '%'; });
bindRange(['matAng'], v => { LIB.mat.ang = v; store.set('matAng', v); $('matAngV').textContent = v + '°'; });
bindRange(['matOp'], v => { LIB.mat.op = v; store.set('matOp', v); $('matOpV').textContent = v + '%'; });
$('libFlip').onchange = e => { LIB.flip = e.target.checked; drawOverlay(); };
$('mineFiles').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) mineImportFiles(f); };
$('mineLibFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) mineImportLibrary(f); };
$('mineAdd').onclick = () => $('mineFiles').click();
$('mineImportLib').onclick = () => $('mineLibFile').click();
$('mineExport').onclick = () => mineExport();
$('mineKind').value = MINE.kind;
$('mineKind').onchange = e => { MINE.kind = MINE_KINDS[e.target.value] !== undefined ? e.target.value : 'person'; store.set('mineKind', MINE.kind); };

/* ---------------------------------------------------------------------
   16. IDIOMA, TEMA y SONIDO
   --------------------------------------------------------------------- */
const ORIG = new WeakMap();
function translateDom(root = document.body) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    let o = ORIG.get(n);
    if (o === undefined) { const key = n.nodeValue.trim(); if (!key || !(key in EN)) continue; o = n.nodeValue; ORIG.set(n, o); }
    const key = o.trim(); n.nodeValue = o.replace(key, t(key));
  }
  root.querySelectorAll('[title],[aria-label],[placeholder]').forEach(el => {
    for (const a of ['title', 'aria-label', 'placeholder']) {
      if (!el.hasAttribute(a)) continue;
      let o = el.getAttribute('data-o-' + a);
      if (o == null) { o = el.getAttribute(a); if (!(o in EN)) continue; el.setAttribute('data-o-' + a, o); }
      el.setAttribute(a, t(o));
    }
  });
  document.documentElement.lang = LANG;
}
function setLang(l) {
  LANG = l; store.set('lang', l);
  translateDom(); buildRail(); buildCanvasUI(); syncPaperUI(); syncToolUI(); syncColorUI(); renderLayers(); syncSoundUI(); syncThemeUI(); syncLibUI();
  document.querySelectorAll('#langSeg button,#wLang button').forEach(b => b.classList.toggle('on', b.dataset.l === l));
  if (!$('installSteps').classList.contains('on')) { } else $('installSteps').innerHTML = platformSteps();
}
document.querySelectorAll('#langSeg button,#wLang button').forEach(b => b.onclick = () => setLang(b.dataset.l));

const mqDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && mqDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const cs = getComputedStyle(document.documentElement), desk = hexToRgb(cs.getPropertyValue('--desk'));
  DESK = desk.map(v => v / 255); SHADE = DESK.map(v => v * (dark ? 0.45 : 0.78));
  document.querySelector('meta[name=theme-color]').setAttribute('content', cs.getPropertyValue('--panel').trim());
  E.dirty = true; syncThemeUI();
}
function setTheme(th) { S.theme = th; store.set('theme', th); applyTheme(); }
function syncThemeUI() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('btnTheme').innerHTML = icon(dark ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>' : '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>');
  $('btnTheme').title = dark ? t('Cambiar a modo claro') : t('Cambiar a modo oscuro');
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === S.theme));
  document.querySelectorAll('#wTheme button').forEach(b => b.classList.toggle('on', b.dataset.t === (dark ? 'dark' : 'light')));
}
mqDark.addEventListener?.('change', () => { if (S.theme === 'auto') applyTheme(); });
$('btnTheme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
document.querySelectorAll('#themeSeg button,#wTheme button').forEach(b => b.onclick = () => setTheme(b.dataset.t));

function syncSoundUI() {
  const on = S.snd.on;
  $('btnSound').innerHTML = icon(on ? '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>' : '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>');
  $('btnSound').classList.toggle('on', on);
  $('btnSound').title = on ? t('Sonido activado (M)') : t('Sonido desactivado (M)');
  $('sndOn').checked = on; $('sndVol').value = Math.round(S.snd.vol * 100); $('sndVolV').textContent = Math.round(S.snd.vol * 100) + '%';
}
$('btnSound').onclick = () => { setSound(!S.snd.on); toast(S.snd.on ? t('Sonido activado') : t('Sonido desactivado')); };
$('sndOn').onchange = e => setSound(e.target.checked);
bindRange(['sndVol'], v => { S.snd.vol = v / 100; store.set('vol', S.snd.vol); if (SND.master) SND.master.gain.value = S.snd.vol; syncSoundUI(); });

/* ---------------------------------------------------------------------
   17. GUARDADO AUTOMÁTICO (IndexedDB, comprimido)
   --------------------------------------------------------------------- */
const DB = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open('inkgrain', 1); r.onupgradeneeded = () => r.result.createObjectStore('doc'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async put(k, v) { const d = await this.open(); return new Promise((res, rej) => { const x = d.transaction('doc', 'readwrite'); x.objectStore('doc').put(v, k); x.oncomplete = res; x.onerror = () => rej(x.error); }); },
  async get(k) { const d = await this.open(); return new Promise((res, rej) => { const x = d.transaction('doc', 'readonly'); const r = x.objectStore('doc').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
};
const gz = async (u8, dir) => {
  if (!('CompressionStream' in window)) return u8;
  const s = new Blob([u8]).stream().pipeThrough(dir === 'c' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
};
function readSet(set) {
  const { w, h } = S.doc, out = new Uint8Array(w * h * 12);
  const f32 = FLOAT_OK ? new Float32Array(w * h * 4) : null, u8 = FLOAT_OK ? null : new Uint8Array(w * h * 4);
  for (let i = 0; i < 3; i++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, set.one[i]);
    if (FLOAT_OK) { gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, f32); const o = i * w * h * 4; for (let j = 0; j < f32.length; j++) out[o + j] = clamp(f32[j] / 4, 0, 1) * 255 + 0.5; }
    else { gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, u8); out.set(u8, i * w * h * 4); }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); return out;
}
function writeSet(set, data, w, h) {
  for (let i = 0; i < 3; i++) {
    const part = data.subarray(i * w * h * 4, (i + 1) * w * h * 4);
    gl.bindTexture(gl.TEXTURE_2D, set.t[i]);
    if (FLOAT_OK) { const f = new Float32Array(part.length); for (let j = 0; j < part.length; j++) f[j] = part[j] / 255 * 4; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, f); }
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, part);
  }
}
let saveT = 0, saving = false;
function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(() => (window.requestIdleCallback || setTimeout)(saveDoc), 2500); }
async function saveDoc() {
  if (E.stroke || DR.batch || TR) { scheduleSave(); return; }
  if (saving) return; saving = true;
  try {
    const color = await gz(readSet(E.sets.color), 'c'), line = await gz(readSet(E.sets.line), 'c');
    const opq = await new Promise(r => E.opqC.toBlob(r, 'image/png'));
    const crumbs = CR.list.map(c => [Math.round(c.x * 10) / 10, Math.round(c.y * 10) / 10, +c.a.toFixed(2), +c.l.toFixed(1), +c.w.toFixed(1), c.c, +c.k.toFixed(2)]);
    await DB.put('current', { v: 2, w: S.doc.w, h: S.doc.h, color, line, opq, crumbs, gz: 'CompressionStream' in window, t: Date.now() });
    $('saveLbl').textContent = t('Guardado en este dispositivo') + ' · ' + new Date().toLocaleTimeString(LANG === 'en' ? 'en-US' : 'es-MX', { hour: '2-digit', minute: '2-digit' });
  } catch (err) { console.warn(err); $('saveLbl').textContent = t('No se pudo guardar en este dispositivo.'); }
  saving = false;
}
async function loadDoc() {
  try {
    const d = await DB.get('current'); if (!d || !d.w) return false;
    if (d.w !== S.doc.w || d.h !== S.doc.h) { freeDoc(); allocDoc(d.w, d.h); }
    const un = async u => d.gz ? gz(u, 'd') : u;
    writeSet(E.sets.color, await un(d.color), d.w, d.h); writeSet(E.sets.line, await un(d.line), d.w, d.h);
    if (d.opq) { const bmp = await createImageBitmap(d.opq); E.opqX.drawImage(bmp, 0, 0); uploadOpq(); }
    if (d.crumbs) { CR.list = d.crumbs.map(([x, y, a, l, w, c, k]) => ({ x, y, a, l, w, c, k })); CR.dirty = true; updShake(); }
    E.dirty = true; return d.t;
  } catch (err) { console.warn(err); return false; }
}

/* ---------------------------------------------------------------------
   18. INSTALACIÓN y bienvenida
   --------------------------------------------------------------------- */
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', () => { installEvt = null; $('welcome').classList.remove('on'); toast(t('App instalada')); });
function platformSteps() {
  const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mac = /Macintosh|Mac OS X/.test(ua) && !ios, win = /Windows/.test(ua), linux = /Linux|X11|CrOS/.test(ua) && !/Android/.test(ua);
  const safari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  if (location.protocol === 'file:') return t('<b>Para instalarla primero hay que publicarla.</b> Abierta como archivo no se puede instalar. Súbela a GitHub Pages (o ábrela con un servidor local) y entra desde esa dirección.');
  if (ios) return t('<b>En iPad o iPhone (Safari):</b> toca <b>Compartir</b> → <b>Agregar a pantalla de inicio</b> → <b>Agregar</b>. Se abrirá a pantalla completa como cualquier app.');
  if (/Android/.test(ua)) return t('<b>En Android (Chrome):</b> menú <b>⋮</b> → <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.');
  if (/Firefox/.test(ua)) return t('<b>Firefox no instala apps web.</b> Ábrela en Chrome o Edge para instalarla, o sigue usándola aquí.');
  if (mac && safari) return t('<b>En Mac con Safari 17 o más reciente:</b> menú <b>Archivo</b> → <b>Agregar al Dock</b>. Queda en el Dock y en la carpeta Aplicaciones.');
  const how = /Edg\//.test(ua) ? t('<b>En Edge:</b> menú <b>…</b> → <b>Aplicaciones</b> → <b>Instalar este sitio como aplicación</b>.')
    : t('<b>En Chrome:</b> haz clic en el ícono de instalar en la barra de direcciones o en el menú <b>⋮</b> → <b>Transmitir, guardar y compartir</b> → <b>Instalar página como app</b>.');
  const after = win ? t('Después, en Windows: clic derecho sobre su ícono en la barra de tareas → <b>Anclar a la barra de tareas</b>. También queda en el menú Inicio.')
    : mac ? t('Después, en macOS: queda en Aplicaciones; clic derecho en su ícono del Dock → <b>Opciones</b> → <b>Mantener en el Dock</b>.')
    : linux ? t('Después, en Linux: aparece en el menú de aplicaciones (GNOME, KDE, Cinnamon…); desde ahí agrégala a favoritos o al panel.') : '';
  return how + (after ? '<br><br>' + after : '');
}
function showWelcome(force) {
  if (!force && (standalone() || store.get('noWelcome', false))) return;
  $('installSteps').classList.remove('on');
  $('wNoShow').checked = store.get('noWelcome', false);
  if (standalone()) { $('optInstallT').textContent = t('Ya está instalada'); $('optInstallD').textContent = t('Estás usando la app instalada en este dispositivo.'); }
  $('welcome').classList.add('on');
}
$('optInstall').onclick = async () => {
  if (standalone()) { $('welcome').classList.remove('on'); return; }
  if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice.catch(() => ({})); installEvt = null; if (r.outcome === 'accepted') $('welcome').classList.remove('on'); return; }
  $('installSteps').innerHTML = platformSteps(); $('installSteps').classList.add('on');
};
$('optBrowser').onclick = () => { $('welcome').classList.remove('on'); };
// Abierta desde el lanzador de escritorio: la ventana de instalación aparece siempre.
// Si la app ya está instalada en este equipo, se ofrece abrirla en lugar de instalarla.
async function launcherWelcome() {
  showWelcome(true); $('optInstall').classList.add('pulse');
  let installed = false;
  try { if (navigator.getInstalledRelatedApps) installed = (await navigator.getInstalledRelatedApps()).length > 0; } catch (e) { }
  if (installed) {
    $('optInstallT').textContent = t('Ya está instalada');
    $('optInstallD').textContent = t('Ábrela desde el menú Inicio, el Dock o con el botón «Abrir en la app» de la barra de direcciones.');
    $('optInstall').classList.remove('pulse');
  }
}
$('wNoShow').onchange = e => store.set('noWelcome', e.target.checked);
$('btnInstall').onclick = () => showWelcome(true);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });

/* ---------------------------------------------------------------------
   18b. PANTALLA DE INICIO: el logo se dibuja y aparece entre partículas de tinta
   --------------------------------------------------------------------- */
function runSplash() {
  return new Promise(resolve => {
    const sp = $('splash'); if (!sp) { resolve(); return; }
    const mk = $('spMark'), box = $('spBox'), masks = [...mk.querySelectorAll('.spGuide')], dot = $('spDot');
    const drops = [...dot.querySelectorAll('.spDrop')], letters = [...$('spWord').querySelectorAll('.wl, circle')];
    const copy = sp.querySelector('.spCopy'), cv = $('splashFx'), k = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let finished = false;
    const end = () => {
      if (finished) return; finished = true;
      sp.classList.add('out'); setTimeout(() => { sp.remove(); resolve(); }, 460);
    };
    const showAll = () => {
      box.style.strokeDashoffset = 0; masks.forEach(m => { m.style.strokeDashoffset = 0; m.style.visibility = 'visible'; });
      dot.style.transform = 'scale(1)'; dot.style.opacity = 1; drops.forEach(d => d.style.opacity = '');
      letters.forEach(l => l.style.opacity = 1); copy.classList.add('on');
    };
    const L = [box, ...masks].map(p => { const l = p.getTotalLength(); p.style.strokeDasharray = l + ' ' + l; p.style.strokeDashoffset = l; return l; });
    dot.style.transform = 'scale(0)'; dot.style.opacity = 0;
    if (reduce) { showAll(); setTimeout(end, 900); return; }
    // tiempos (ms): marco, gancho, fuste, cola, punto, letras
    const TL = { box: [0, 950], flick: [430, 760], stem: [700, 1220], tail: [1150, 1900], dot: [1820, 2200], word: [1950, 2700], copy: 2600, end: 3400 };
    const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const back = x => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
    const pr = (a, b, now) => clamp((now - a) / (b - a));
    // partículas que vuelan hacia el trazo y se funden con la tinta
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    const cs = getComputedStyle(document.documentElement);
    const cFrame = cs.getPropertyValue('--logoFrame').trim() || '#1d2128', cInk = ['#2b3fbf', '#3550e0', '#5b74ff'], cAmb = ['#f5a524', '#fbbf3c', '#e08a12'];
    const P = [];
    const guides = [...mk.querySelectorAll('#spGuides path')];
    const add = (x, y, arrive, col, n = 1) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), d = rnd(90, 300); P.push({ x, y, sx: x + Math.cos(a) * d, sy: y + Math.sin(a) * d, t0: arrive - rnd(520, 900), ta: arrive, c: col, r: rnd(0.8, 2.4), sw: rnd(-40, 40) }); } };
    const plan = { box: [TL.box, 80, () => cFrame], flick: [TL.flick, 22, () => cInk[0]], stem: [TL.stem, 70, () => cInk[(Math.random() * 2) | 0]], tail: [TL.tail, 90, () => cInk[(Math.random() * 3) | 0]] };
    try {
      for (const g of guides) {
        const [[a, b], n, col] = plan[g.dataset.k], len = g.getTotalLength(), m = g.getScreenCTM();
        for (let i = 0; i < n; i++) {
          const f = i / n, q = g.getPointAtLength(f * len), pt = new DOMPoint(q.x + rnd(-2.5, 2.5), q.y + rnd(-2.5, 2.5)).matrixTransform(m);
          add(pt.x, pt.y, a + f * (b - a), col());
        }
      }
      const dm = dot.getScreenCTM(), dc = new DOMPoint(49, 20.5).matrixTransform(dm), dr = 6.2 * dm.a;
      for (let i = 0; i < 46; i++) { const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * dr; add(dc.x + Math.cos(a) * r, dc.y + Math.sin(a) * r, rnd(TL.dot[0] - 120, TL.dot[0] + 120), cAmb[(Math.random() * 3) | 0]); }
      for (let i = 0; i < 26; i++) { const a = rnd(0, 6.283), v = rnd(60, 220); P.push({ burst: true, x: dc.x, y: dc.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: TL.dot[0] + 80, c: cAmb[(Math.random() * 3) | 0], r: rnd(0.8, 2) }); }
      letters.forEach((l, i) => { const bb = l.getBoundingClientRect(), at = TL.word[0] + i * 70 + 200; for (let j = 0; j < 12; j++) add(bb.left + rnd(0, bb.width), bb.top + rnd(0, bb.height), at, cFrame); });
    } catch { }
    const t0 = performance.now();
    const step = now => {
      if (finished) return;
      const t = now - t0;
      box.style.strokeDashoffset = L[0] * (1 - ease(pr(...TL.box, t)));
      masks.forEach((m, i) => { const seg = [TL.flick, TL.stem, TL.tail][i], q = pr(seg[0], seg[1], t); m.style.visibility = q > 0 ? 'visible' : 'hidden'; m.style.strokeDashoffset = L[i + 1] * (1 - ease(q)); });
      const pd = pr(...TL.dot, t); dot.style.opacity = pd > 0 ? 1 : 0; dot.style.transform = `scale(${pd > 0 ? back(pd) : 0})`;
      drops.forEach((d, i) => { d.style.opacity = clamp((t - TL.dot[0] - 120 - i * 35) / 160) * 0.9; });
      letters.forEach((l, i) => { l.style.opacity = ease(pr(TL.word[0] + i * 70, TL.word[0] + i * 70 + 380, t)); });
      if (t > TL.copy) copy.classList.add('on');
      k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of P) {
        if (t < p.t0) continue;
        let x, y, a;
        if (p.burst) { const s = (t - p.t0) / 1000; if (s > 0.7) continue; x = p.x + p.vx * s; y = p.y + p.vy * s + 140 * s * s; a = 1 - s / 0.7; }
        else {
          const q = clamp((t - p.t0) / (p.ta - p.t0)), e = 1 - Math.pow(1 - q, 3), sw = Math.sin(q * Math.PI) * p.sw;
          const dx = p.x - p.sx, dy = p.y - p.sy, dl = Math.hypot(dx, dy) || 1;
          x = lerp(p.sx, p.x, e) - dy / dl * sw; y = lerp(p.sy, p.y, e) + dx / dl * sw;
          a = t < p.ta ? 0.2 + 0.8 * q : 1 - (t - p.ta) / 260; if (a <= 0) continue;
        }
        k.globalAlpha = clamp(a); k.fillStyle = p.c; k.beginPath(); k.arc(x, y, p.r, 0, 6.283); k.fill();
      }
      k.globalAlpha = 1;
      if (t >= TL.end) { showAll(); end(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    const skip = () => { showAll(); k.clearRect(0, 0, cv.width, cv.height); end(); };
    sp.addEventListener('pointerdown', skip, { once: true });
    window.addEventListener('keydown', skip, { once: true });
  });
}

/* ---------------------------------------------------------------------
   19. INICIO
   --------------------------------------------------------------------- */
new ResizeObserver(() => resizeCanvas()).observe($('stage'));
(async function init() {
  applyTheme();
  translateDom(); buildRail(); buildCanvasUI();
  document.querySelectorAll('#langSeg button,#wLang button').forEach(b => b.classList.toggle('on', b.dataset.l === LANG));
  document.querySelectorAll('#wheelMode button').forEach(b => b.classList.toggle('on', b.dataset.m === S.wheelMode));
  $('harmSel').value = S.harm;
  allocDoc(S.doc.w, S.doc.h);
  resizeCanvas();
  if (innerWidth < 1000) $('panel').classList.add('closed');
  const restored = await loadDoc();
  await Promise.all([libLoadBuiltin(), mineLoad()]);
  setSizeFields(S.doc.w, S.doc.h);
  syncPaperUI(); syncGuideUI(); syncPressUI(); renderLayers(); syncSoundUI(); syncThemeUI(); syncSelUI(); updShake(); syncLibUI();
  $('refOp').value = Math.round(S.ref.op * 100); $('refOpV').textContent = Math.round(S.ref.op * 100) + '%';
  selectTool(S.tool); fitView(); resizeCanvas();
  if (!FLOAT_OK) toast(t('Modo de compatibilidad: tu navegador tiene menos precisión de color'));
  if (restored) { $('wResume').textContent = t('Se recuperó tu último dibujo.'); toast(t('Se recuperó tu último dibujo.')); }
  const q = new URLSearchParams(location.search);   // accesos directos del ícono instalado
  if (q.get('herramienta') && TOOLS[q.get('herramienta')]) selectTool(q.get('herramienta'));
  await runSplash();
  if (q.get('accion') === 'nuevo') $('btnNew').click();
  else if (q.get('instalar') && !standalone()) launcherWelcome();
  else showWelcome(false);
  window.__ig = { S, TOOLS, E, CR, DR, H, LIB, LIB_ITEMS, placeImage, matBegin, matMove, matEnd, MAT, mineImportFiles, libReady, get TR() { return TR; }, setLang, setTheme, zoomAt, fitView };   // para pruebas
})();
}
