import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const KIT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PROFILE_DIR = path.resolve(KIT_DIR, '..');
export const ROOT_DIR = path.resolve(PROFILE_DIR, '..');
export const FONT_PATH = path.join(PROFILE_DIR, 'assets', 'JetBrainsMono.ttf');

export const THEMES = {
  light: {
    mode: 'light',
    bg: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    panel: '#F8ECE7',
    panel2: '#F2E1DB',
    tagBg: '#F5E8E3',
    onAccent: '#FBF3EC',
    accent: '#E1141A',
    accentDeep: '#9A0B10',
    accentSoft: '#F08A80',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    photo: ['#FADFD9', '#F7C6BF', '#F3A9A1', '#F08A80', '#E45A5D', '#E1141A', '#9A0B10']
  },
  dark: {
    mode: 'dark',
    bg: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    panel: '#1C0E0F',
    panel2: '#241213',
    tagBg: '#211011',
    onAccent: '#140A0B',
    accent: '#FF5A5E',
    accentDeep: '#E1141A',
    accentSoft: '#9A1218',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    photo: ['#FFD0D1', '#FFA0A2', '#FF7A7D', '#FF5A5E', '#E1141A', '#9A1218', '#4A0C10']
  }
};

export const LANGUAGE_COLORS = {
  'C': '#555555',
  'C#': '#178600',
  'C++': '#F34B7D',
  CSS: '#663399',
  Dart: '#00B4AB',
  Go: '#00ADD8',
  HTML: '#E34C26',
  Java: '#B07219',
  JavaScript: '#F1E05A',
  Kotlin: '#A97BFF',
  PHP: '#4F5D95',
  Python: '#3572A5',
  Ruby: '#701516',
  Rust: '#DEA584',
  SCSS: '#C6538C',
  Shell: '#89E051',
  Svelte: '#FF3E00',
  Swift: '#F05138',
  TypeScript: '#3178C6',
  Vue: '#41B883'
};

const KEYFRAMES = `
@keyframes pop{0%{opacity:0;transform:scale(.25)}2%{opacity:1;transform:scale(1.16)}3.6%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}90%{opacity:0;transform:scale(.82)}100%{opacity:0;transform:scale(.82)}}
@keyframes fade{0%{opacity:0;transform:translateY(7px)}2.5%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}90%{opacity:0;transform:translateY(-4px)}100%{opacity:0;transform:translateY(-4px)}}
@keyframes ppop{0%{opacity:0;transform:scale(.2)}1.9%{opacity:1;transform:scale(1.18)}3.4%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}89.5%{opacity:0;transform:scale(.8)}100%{opacity:0;transform:scale(.8)}}
@keyframes nameCell{0%{opacity:0;transform:scale(.5);fill:var(--start)}1.2%{opacity:1;transform:scale(1);fill:var(--start)}5.2%{opacity:1;transform:scale(1);fill:var(--start)}7.4%{opacity:1;transform:scale(1.18);fill:var(--end)}8.8%{opacity:1;transform:scale(1);fill:var(--end)}86%{opacity:1;transform:scale(1);fill:var(--end)}90%{opacity:0;transform:scale(.8);fill:var(--end)}100%{opacity:0;transform:scale(.5);fill:var(--start)}}
@keyframes nameBg{0%{opacity:0;transform:scale(.6)}1.4%{opacity:var(--o,.9);transform:scale(1)}2.6%{opacity:var(--o,.9);transform:scale(1)}86%{opacity:var(--o,.9);transform:scale(1)}90%{opacity:0;transform:scale(.8)}100%{opacity:0;transform:scale(.8)}}
@keyframes sweep{0%{opacity:0;transform:translateX(0) skewX(-18deg)}4%{opacity:var(--sweep-o,.75);transform:translateX(0) skewX(-18deg)}16%{opacity:0;transform:translateX(var(--travel)) skewX(-18deg)}100%{opacity:0;transform:translateX(var(--travel)) skewX(-18deg)}}
@keyframes branchDraw{0%{opacity:1;stroke-dasharray:1;stroke-dashoffset:1}24%{opacity:1;stroke-dasharray:1;stroke-dashoffset:0}86%{opacity:1;stroke-dasharray:1;stroke-dashoffset:0}90%{opacity:0;stroke-dasharray:1;stroke-dashoffset:0}100%{opacity:0;stroke-dasharray:1;stroke-dashoffset:0}}
@keyframes commitIn{0%{opacity:0;transform:translateX(-16px)}3.5%{opacity:1;transform:translateX(0)}86%{opacity:1;transform:translateX(0)}90%{opacity:0;transform:translateX(-8px)}100%{opacity:0;transform:translateX(-8px)}}
@keyframes tileFlip{0%{opacity:0;transform:perspective(700px) rotateY(-85deg) scale(.92)}3.8%{opacity:1;transform:perspective(700px) rotateY(10deg) scale(1.02)}5.4%{opacity:1;transform:perspective(700px) rotateY(0deg) scale(1)}86%{opacity:1;transform:perspective(700px) rotateY(0deg) scale(1)}90%{opacity:0;transform:perspective(700px) rotateY(75deg) scale(.92)}100%{opacity:0;transform:perspective(700px) rotateY(75deg) scale(.92)}}
@keyframes blockDrop{0%{opacity:0;transform:translateY(-46px) scale(.92)}2.8%{opacity:1;transform:translateY(5px) scale(1.03)}4.2%{opacity:1;transform:translateY(0) scale(1)}86%{opacity:1;transform:translateY(0) scale(1)}90%{opacity:0;transform:translateY(-18px) scale(.92)}100%{opacity:0;transform:translateY(-18px) scale(.92)}}
@keyframes fillSq{0%{opacity:0;transform:scale(.25)}1.9%{opacity:1;transform:scale(1.16)}3.2%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}90%{opacity:0;transform:scale(.82)}100%{opacity:0;transform:scale(.82)}}
@keyframes cal{0%{opacity:0;transform:scale(.4)}2%{opacity:1;transform:scale(1.12)}3.4%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}90%{opacity:0;transform:scale(.8)}100%{opacity:0;transform:scale(.8)}}
@keyframes streakHit{0%{opacity:0;transform:scale(.6)}1.8%{opacity:1;transform:scale(1.5)}3.4%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}90%{opacity:0;transform:scale(.7)}100%{opacity:0;transform:scale(.7)}}
@keyframes barFill{0%{opacity:0}2.2%{opacity:1}86%{opacity:1}90%{opacity:0}100%{opacity:0}}
`;

const BASE_MOTION_CSS = `
.pop,.fade,.ppop,.nameCell,.nameBg,.tileFlip,.blockDrop,.fillSq,.cal,.streakHit{transform-box:fill-box;transform-origin:center}
`;

const ANIMATION_RULES = `
.pop{animation-name:pop;animation-timing-function:cubic-bezier(.2,.8,.25,1.15);animation-fill-mode:both}
.fade{animation-name:fade;animation-timing-function:ease-out;animation-fill-mode:both}
.ppop{animation-name:ppop;animation-timing-function:cubic-bezier(.2,.8,.25,1.15);animation-fill-mode:both}
.nameCell{animation-name:nameCell;animation-timing-function:linear;animation-fill-mode:both}
.nameBg{animation-name:nameBg;animation-timing-function:linear;animation-fill-mode:both}
.sweep{animation-name:sweep;animation-timing-function:ease-in-out;animation-fill-mode:both}
.branchline{animation-name:branchDraw;animation-timing-function:ease-in-out;animation-fill-mode:both}
.commit{animation-name:commitIn;animation-timing-function:ease-out;animation-fill-mode:both}
.tileFlip{animation-name:tileFlip;animation-timing-function:ease-out;animation-fill-mode:both}
.blockDrop{animation-name:blockDrop;animation-timing-function:cubic-bezier(.25,.8,.3,1.1);animation-fill-mode:both}
.fillSq{animation-name:fillSq;animation-timing-function:cubic-bezier(.2,.8,.25,1.15);animation-fill-mode:both}
.cal{animation-name:cal;animation-timing-function:cubic-bezier(.2,.8,.25,1.15);animation-fill-mode:both}
.streakHit{animation-name:streakHit;animation-timing-function:cubic-bezier(.2,.8,.25,1.15);animation-fill-mode:both}
.barFill{animation-name:barFill;animation-timing-function:ease-out;animation-fill-mode:both}
`;

let fontPromise;

export function n(value) {
  return String(Number(Number(value).toFixed(2)));
}

export function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function animStyle(delay, loop, extra = '') {
  const d = Math.max(0, delay);
  const duration = Math.max(0.25, loop - d);
  return `animation-delay:${d.toFixed(3)}s;animation-duration:${duration.toFixed(3)}s;${extra}`;
}

export function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function shortHash(value) {
  return createHash('sha1').update(String(value)).digest('hex').slice(0, 7);
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16)
  };
}

export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value) || 0);
}

export function formatDate(iso) {
  if (!iso) return 'No active streak yet';
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function formatDateRange(streak) {
  if (!streak || !streak.length || !streak.start || !streak.end) return 'No active streak yet';
  if (streak.start === streak.end) return formatDate(streak.start);
  const [y1, m1, d1] = streak.start.split('-').map(Number);
  const [y2, m2, d2] = streak.end.split('-').map(Number);
  if (y1 === y2) return `${MONTHS[m1 - 1]} ${d1} - ${MONTHS[m2 - 1]} ${d2}, ${y1}`;
  return `${MONTHS[m1 - 1]} ${d1}, ${y1} - ${MONTHS[m2 - 1]} ${d2}, ${y2}`;
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function languageColor(name, theme) {
  return LANGUAGE_COLORS[name] ?? theme.accent;
}

export function wrapText(text, maxChars) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars));
      continue;
    }
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars) {
      if (line) lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function truncate(text, maxChars) {
  const s = String(text);
  return s.length > maxChars ? `${s.slice(0, Math.max(0, maxChars - 3))}...` : s;
}

export function createRng(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Card {
  constructor({ id, w, h, title, theme, loop }) {
    this.id = id;
    this.w = w;
    this.h = h;
    this.title = title;
    this.theme = theme;
    this.loop = loop;
    this.parts = [];
    this.defs = [];
    this.chars = new Set([' ', '0', '1']);
  }

  add(markup) {
    this.parts.push(markup);
    return this;
  }

  def(markup) {
    this.defs.push(markup);
    return this;
  }

  text(x, y, value, options = {}) {
    const {
      size = 14,
      weight = 400,
      fill = this.theme.text,
      anchor = 'start',
      letterSpacing = 0,
      opacity = null,
      cls = null,
      style = null,
      extra = ''
    } = options;
    const str = String(value);
    for (const ch of str) this.chars.add(ch);

    const attrs = [
      `x="${n(x)}"`,
      `y="${n(y)}"`,
      `font-size="${n(size)}"`,
      `font-weight="${weight}"`,
      `fill="${fill}"`
    ];
    if (anchor !== 'start') attrs.push(`text-anchor="${anchor}"`);
    if (letterSpacing) attrs.push(`letter-spacing="${n(letterSpacing)}"`);
    if (opacity !== null) attrs.push(`fill-opacity="${opacity}"`);
    if (cls) attrs.push(`class="${cls}"`);
    if (style) attrs.push(`style="${style}"`);
    if (extra) attrs.push(extra);

    this.parts.push(`<text ${attrs.join(' ')}>${esc(str)}</text>`);
    return this;
  }

  async finish() {
    fontPromise ??= readFile(FONT_PATH);
    const font = await fontPromise;
    const chars = [...this.chars].sort().join('');
    const subset = await subsetFont(font, chars || ' ', { targetFormat: 'woff2' });
    const fontCss = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:100 800;font-display:block;src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2');}`;
    const titleId = `title-${this.id}`;
    const { w, h, theme } = this;

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="${titleId}" fill="none">`,
      `<title id="${titleId}">${esc(this.title)}</title>`,
      '<defs>',
      `<style>${fontCss}text{font-family:'JetBrains Mono','SFMono-Regular',Consolas,'Liberation Mono',monospace;font-kerning:none}${BASE_MOTION_CSS}${KEYFRAMES}@media (prefers-reduced-motion: no-preference){${ANIMATION_RULES}}</style>`,
      ...this.defs,
      '</defs>',
      `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="22" fill="${theme.bg}" stroke="${theme.border}" stroke-width="2"/>`,
      ...this.parts,
      '</svg>',
      ''
    ].join('\n');
  }
}

export function sectionHeader(ctx, { kicker, title, sample = false, x = 38, y = 43, titleSize = 25, titleY = null }) {
  const { theme } = ctx;
  ctx.add(`<rect x="${x}" y="${y - 13}" width="13" height="13" rx="3" fill="${theme.accent}"/>`);
  ctx.add(`<rect x="${x + 17}" y="${y - 13}" width="6" height="6" rx="1.5" fill="${theme.accentSoft}"/>`);
  ctx.add(`<rect x="${x + 26}" y="${y - 6}" width="6" height="6" rx="1.5" fill="${theme.accentDeep}"/>`);
  ctx.text(x + 40, y, kicker.toUpperCase(), { size: 10.5, weight: 700, fill: theme.muted, letterSpacing: 1.9 });
  ctx.text(x, titleY ?? y + 34, title, { size: titleSize, weight: 700, fill: theme.text });
  if (sample) sampleBadge(ctx, ctx.w - 36, y - 14);
}

export function sampleBadge(ctx, rightX, y) {
  const { theme } = ctx;
  const label = 'Sample data';
  const width = 112;
  const x = rightX - width;
  ctx.add(`<rect x="${n(x)}" y="${n(y)}" width="${width}" height="27" rx="13.5" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);
  ctx.add(`<rect x="${n(x + 11)}" y="${n(y + 9.5)}" width="8" height="8" rx="2" fill="${theme.accentSoft}"/>`);
  ctx.text(x + 26, y + 17.5, label, { size: 10.5, weight: 600, fill: theme.muted });
}

export function iconData(slug) {
  const normalized = String(slug).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!normalized) return null;
  const key = `si${normalized[0].toUpperCase()}${normalized.slice(1)}`;
  const icon = simpleIcons[key];
  if (!icon) return null;
  return { path: icon.path, hex: `#${icon.hex}`, title: icon.title };
}

const FALLBACK_ICON_COLORS = {
  vscode: { light: '#007ACC', dark: '#4FC1FF' },
  linkedin: { light: '#0A66C2', dark: '#7AB8FF' },
  mail: { light: '#E1141A', dark: '#FF5A5E' },
  email: { light: '#E1141A', dark: '#FF5A5E' }
};

export function fallbackIconColor(slug, theme) {
  const entry = FALLBACK_ICON_COLORS[String(slug).toLowerCase()];
  return entry ? entry[theme.mode] : theme.accent;
}

export function iconMarkup(slug, x, y, size, color, theme) {
  const data = iconData(slug);
  const scale = size / 24;

  if (data) {
    return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})"><path d="${data.path}" fill="${color}"/></g>`;
  }

  const key = String(slug).toLowerCase();
  let glyph;

  if (key === 'vscode' || key === 'visualstudiocode') {
    glyph = '<path d="M8.2 7.2 3.4 12l4.8 4.8M15.8 7.2 20.6 12l-4.8 4.8M14.2 4.8l-4.4 14.4"/>';
  } else if (key === 'linkedin') {
    glyph = '<rect x="3" y="3" width="18" height="18" rx="4.5"/><path d="M7.8 10.3v5.2M7.8 7.4v.2M11.8 15.5v-5.2M11.8 12.5c.7-1.1 3.4-1.4 3.4 1v2"/>';
  } else {
    glyph = '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5.5 7.5-5.5"/>';
  }

  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>`;
}

export function brandIconColor(slug, theme) {
  const data = iconData(slug);
  if (!data) return fallbackIconColor(slug, theme);
  const lum = luminance(data.hex);
  if (theme.mode === 'dark' && lum < 0.22) return theme.text;
  return data.hex;
}

const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '.': ['00', '00', '00', '00', '00', '00', '11'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100']
};

export function buildPixelName(name) {
  const chars = [...String(name).toUpperCase()];
  const matrix = Array.from({ length: 7 }, () => []);
  let col = 0;

  chars.forEach((ch, index) => {
    if (ch === ' ') {
      for (let r = 0; r < 7; r++) for (let i = 0; i < 3; i++) matrix[r].push(0);
      col += 3;
    } else {
      const glyph = PIXEL_FONT[ch] ?? PIXEL_FONT['?'];
      const width = glyph[0].length;
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < width; c++) matrix[r].push(glyph[r][c] === '1' ? 1 : 0);
      }
      col += width;
    }
    if (index < chars.length - 1) {
      for (let r = 0; r < 7; r++) matrix[r].push(0);
      col += 1;
    }
  });

  while (matrix[0].length < col) {
    for (let r = 0; r < 7; r++) matrix[r].push(0);
  }

  return matrix;
}

export function generateSampleData(config, today = new Date()) {
  const days = [];
  const total = 371;
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const rng = createRng(20240130);
  const raw = [];

  for (let i = total - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86400000);
    const date = d.toISOString().slice(0, 10);
    const weekday = d.getUTCDay();
    const seasonal = 0.55 + 0.35 * Math.sin((total - i) / 19) + (weekday === 0 || weekday === 6 ? -0.12 : 0.08);
    const wave = 0.3 + 0.7 * Math.max(0, Math.sin((total - i) / 9.5));
    const roll = rng();
    let count = 0;
    if (roll < 0.57 * seasonal + 0.22) count = Math.max(1, Math.round(wave * (1 + rng() * 7)));
    if (roll > 0.955) count = 12 + Math.floor(rng() * 9);
    raw.push({ date, count, weekday });
  }

  const levels = (count) => (count <= 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 7 ? 3 : 4);
  for (const day of raw) days.push({ ...day, level: levels(day.count) });

  function longestStreak(list) {
    let best = { length: 0, start: null, end: null };
    let run = null;
    for (const day of list) {
      if (day.count > 0) {
        if (!run) run = { length: 0, start: day.date, end: day.date };
        run.length += 1;
        run.end = day.date;
        if (run.length > best.length) best = { ...run };
      } else run = null;
    }
    return best;
  }

  function currentStreak(list) {
    let i = list.length - 1;
    if (i >= 0 && list[i].date === today.toISOString().slice(0, 10) && list[i].count === 0) i -= 1;
    const streak = { length: 0, start: null, end: null };
    while (i >= 0 && list[i].count > 0) {
      if (!streak.end) streak.end = list[i].date;
      streak.start = list[i].date;
      streak.length += 1;
      i -= 1;
    }
    return streak;
  }

  const totals = { commits: 412, prs: 28, issues: 17, stars: 64, repos: 12, followers: 9 };
  const totalContributions = days.reduce((sum, day) => sum + day.count, 0);

  return {
    fetchedAt: null,
    sample: true,
    user: {
      login: config.username,
      name: config.name,
      avatarUrl: null,
      followers: totals.followers,
      publicRepos: totals.repos
    },
    stats: totals,
    languages: [
      { name: 'TypeScript', size: 48200, color: '#3178C6' },
      { name: 'JavaScript', size: 31600, color: '#F1E05A' },
      { name: 'Python', size: 12800, color: '#3572A5' },
      { name: 'CSS', size: 6400, color: '#663399' },
      { name: 'HTML', size: 4300, color: '#E34C26' },
      { name: 'Other', size: 1700, color: '#7A5E5A' }
    ],
    calendar: { totalContributions, days },
    streaks: { current: currentStreak(days), longest: longestStreak(days) },
    repositories: []
  };
}

export function allocateLanguageSquares(languages, total = 100, fallbackColor = '#7A5E5A') {
  if (!Array.isArray(languages) || languages.length === 0) {
    return [{ name: 'No data', size: 0, color: fallbackColor, squares: total, percent: 100 }];
  }

  const sorted = [...languages].filter((l) => l && l.name && l.size > 0).sort((a, b) => b.size - a.size);
  if (sorted.length === 0) return allocateLanguageSquares([], total, fallbackColor);

  let picked;
  if (sorted.length <= 5) {
    picked = sorted.map((l) => ({ ...l }));
  } else {
    const top = sorted.slice(0, 5).map((l) => ({ ...l }));
    const rest = sorted.slice(5);
    top.push({
      name: 'Other',
      size: rest.reduce((sum, l) => sum + l.size, 0),
      color: fallbackColor
    });
    picked = top;
  }

  if (picked.length === 1) {
    return [{ ...picked[0], squares: total, percent: 100 }];
  }

  const totalSize = picked.reduce((sum, l) => sum + l.size, 0) || 1;
  const remaining = total - picked.length;
  const quotas = picked.map((l) => (l.size / totalSize) * remaining);
  const counts = quotas.map((q) => Math.floor(q));
  let left = remaining - counts.reduce((sum, c) => sum + c, 0);
  const order = quotas
    .map((q, index) => ({ index, frac: q - Math.floor(q) }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; left > 0; i = (i + 1) % order.length) {
    counts[order[i].index] += 1;
    left -= 1;
  }

  return picked.map((language, index) => ({
    ...language,
    color: language.color || fallbackColor,
    squares: counts[index] + 1,
    percent: counts[index] + 1
  }));
}
