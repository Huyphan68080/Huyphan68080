import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  Card,
  PROFILE_DIR,
  ROOT_DIR,
  THEMES,
  allocateLanguageSquares,
  animStyle,
  brandIconColor,
  buildPixelName,
  createRng,
  esc,
  formatDateRange,
  formatNumber,
  generateSampleData,
  hexToRgb,
  iconMarkup,
  languageColor,
  n,
  sampleBadge,
  sectionHeader,
  shortHash,
  slugify,
  truncate,
  wrapText
} from './lib/kit.mjs';

const config = JSON.parse(await readFile(path.join(PROFILE_DIR, 'config.json'), 'utf8'));

async function loadGitHubData() {
  try {
    const raw = JSON.parse(await readFile(path.join(PROFILE_DIR, 'data', 'github.json'), 'utf8'));
    const days = Array.isArray(raw.calendar?.days) ? raw.calendar.days : [];
    if (!raw.stats || days.length === 0) throw new Error('missing stats or calendar');
    return {
      ...raw,
      sample: raw.sample === true,
      languages: Array.isArray(raw.languages) ? raw.languages : [],
      calendar: {
        totalContributions: Number(raw.calendar.totalContributions ?? days.reduce((sum, d) => sum + d.count, 0)),
        days: days.map((d) => ({
          date: d.date,
          count: Number(d.count) || 0,
          level: Number.isInteger(d.level) ? d.level : d.count <= 0 ? 0 : d.count <= 2 ? 1 : d.count <= 4 ? 2 : d.count <= 7 ? 3 : 4,
          weekday: Number.isInteger(d.weekday) ? d.weekday : new Date(`${d.date}T00:00:00Z`).getUTCDay()
        }))
      }
    };
  } catch {
    return generateSampleData(config);
  }
}

const data = await loadGitHubData();
const sample = data.sample === true;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function mixHex(a, b, amount) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const mix = (x, y) => Math.round(x + (y - x) * amount).toString(16).padStart(2, '0');
  return `#${mix(A.r, B.r)}${mix(A.g, B.g)}${mix(A.b, B.b)}`;
}

function visibleLanguageColor(name, theme) {
  let color = languageColor(name, theme);
  if (!/^#[0-9a-f]{6}$/i.test(color)) color = theme.accent;
  if (theme.mode === 'dark') {
    const lum = (0.2126 * hexToRgb(color).r + 0.7152 * hexToRgb(color).g + 0.0722 * hexToRgb(color).b) / 255;
    if (lum < 0.25) color = mixHex(color, '#FBF3EC', 0.32);
  }
  return color;
}

async function buildPhoto() {
  const rng = createRng(4040);
  const fallback = () => {
    const cells = [];
    for (let r = 0; r < 40; r++) {
      for (let c = 0; c < 40; c++) {
        const dx = (c - 20) / 14;
        const dy = (r - 20) / 18;
        const inside = dx * dx + dy * dy < 1;
        cells.push(inside ? { bg: false, idx: clamp(Math.floor(4 + 2.4 * Math.sin(c * 0.5) * Math.cos(r * 0.4)), 0, 6) } : { bg: true, idx: 0 });
      }
    }
    return cells;
  };

  try {
    const photoPath = path.resolve(PROFILE_DIR, config.photo || 'assets/avatar.jpg');
    let pipeline = sharp(photoPath).rotate();
    const crop = config.photoCrop;
    if (crop && crop.width > 0 && crop.height > 0) {
      const meta = await sharp(photoPath).metadata();
      const left = clamp(Math.round(crop.left ?? 0), 0, Math.max(0, (meta.width ?? 1) - 1));
      const top = clamp(Math.round(crop.top ?? 0), 0, Math.max(0, (meta.height ?? 1) - 1));
      pipeline = pipeline.extract({
        left,
        top,
        width: Math.min(Math.round(crop.width), (meta.width ?? 1) - left),
        height: Math.min(Math.round(crop.height), (meta.height ?? 1) - top)
      });
    }

    const size = 40;
    const { data: raw, info } = await pipeline.resize(size, size, { fit: 'cover', position: 'centre' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const total = size * size;
    const px = (x, y) => {
      const i = (y * size + x) * info.channels;
      return [raw[i], raw[i + 1], raw[i + 2]];
    };
    const lum = new Float32Array(total);
    const rgb = new Array(total);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const p = px(x, y);
        rgb[i] = p;
        lum[i] = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
      }
    }

    const bg = new Uint8Array(total);
    const queue = [];
    const canBeBackground = (i) => Math.max(...rgb[i]) < 64;
    const push = (i) => {
      if (!bg[i] && canBeBackground(i)) {
        bg[i] = 1;
        queue.push(i);
      }
    };
    for (let x = 0; x < size; x++) {
      push(x);
      push((size - 1) * size + x);
    }
    for (let y = 0; y < size; y++) {
      push(y * size);
      push(y * size + size - 1);
    }
    let head = 0;
    while (head < queue.length) {
      const i = queue[head++];
      const x = i % size;
      const y = Math.floor(i / size);
      const neighbors = [];
      if (x > 0) neighbors.push(i - 1);
      if (x < size - 1) neighbors.push(i + 1);
      if (y > 0) neighbors.push(i - size);
      if (y < size - 1) neighbors.push(i + size);
      for (const j of neighbors) {
        if (bg[j] || !canBeBackground(j)) continue;
        const a = rgb[i];
        const b = rgb[j];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (dist < 44) {
          bg[j] = 1;
          queue.push(j);
        }
      }
    }

    const faceLums = [];
    for (let i = 0; i < total; i++) if (!bg[i]) faceLums.push(lum[i]);
    faceLums.sort((a, b) => a - b);
    if (faceLums.length < 20) return fallback();
    const lo = faceLums[Math.floor(faceLums.length * 0.05)];
    const hi = faceLums[Math.floor(faceLums.length * 0.95)];
    const span = Math.max(1, hi - lo);

    const cells = [];
    for (let i = 0; i < total; i++) {
      if (bg[i]) {
        cells.push({ bg: true, idx: 0 });
        continue;
      }
      const t = clamp((lum[i] - lo) / span, 0, 0.9999);
      cells.push({ bg: false, idx: Math.min(6, Math.floor((1 - t) * 7)) });
    }
    return cells;
  } catch (error) {
    console.warn(`Photo could not be read (${error.message}); using a generated placeholder face.`);
    void rng;
    return fallback();
  }
}

const photo = await buildPhoto();

async function buildBanner() {
  const spec = config.banner;
  if (!spec || !spec.image) return null;
  try {
    const file = path.resolve(PROFILE_DIR, spec.image);
    const [buffer, meta] = await Promise.all([readFile(file), sharp(file, { animated: true }).metadata()]);
    const frameHeight = meta.pageHeight || meta.height;
    if (!meta.width || !frameHeight) throw new Error('missing image dimensions');
    const format = meta.format === 'gif' ? 'gif' : meta.format === 'png' ? 'png' : meta.format === 'webp' ? 'webp' : 'jpeg';
    return {
      uri: `data:image/${format};base64,${buffer.toString('base64')}`,
      height: clamp(Math.round(Number(spec.height) || 310), 160, 420),
      caption: String(spec.caption || '')
    };
  } catch (error) {
    console.warn(`Banner could not be read (${error.message}); continuing without it.`);
    return null;
  }
}

const banner = await buildBanner();

function headerGeometry() {
  const bannerH = banner ? banner.height : 0;
  const offsetY = banner ? bannerH + 40 : 0;
  const gx = 57;
  const gy = 24;
  const cell = 7.6;
  const gap = 1.82;
  const gridSize = 40 * cell + 39 * gap;
  const rightX = 486;
  const rightW = 746;
  const matrix = buildPixelName(config.name);
  const nameCols = matrix[0].length;
  const nameGap = 2.5;
  const nameCell = Math.min(11, Math.floor(((700 - (nameCols - 1) * nameGap) / nameCols) * 10) / 10);
  const nameW = nameCols * nameCell + (nameCols - 1) * nameGap;
  const nameH = 7 * nameCell + 6 * nameGap;
  const nameX = rightX + (rightW - nameW) / 2;
  const nameY = 132;
  return {
    bannerH,
    offsetY,
    gx,
    gy,
    cell,
    gap,
    gridSize,
    nameCell,
    nameGap,
    nameW,
    nameH,
    nameX,
    nameY,
    width: 1280,
    height: 420 + offsetY,
    zones: [
      { key: 'avatar', x: gx - 10, y: offsetY + gy - 10, w: gridSize + 20, h: gridSize + 20 },
      { key: 'name', x: nameX - 14, y: offsetY + nameY - 12, w: nameW + 28, h: nameH + 24 }
    ]
  };
}

async function makeHeader(theme) {
  const T = 13;
  const geo = headerGeometry();
  const { bannerH, offsetY, gx, gy, cell, gap, gridSize, nameCell, nameGap, nameW, nameH, nameX, nameY } = geo;
  const ctx = new Card({ id: `header-${theme.mode}`, w: geo.width, h: geo.height, title: `${config.name} - ${config.role}`, theme, loop: T });

  if (banner) {
    const bx = 20;
    const by = 16;
    const bw = 1240;
    const gx0 = 28;
    const gy0 = 24;
    const gw = 1224;
    ctx.def(`<clipPath id="bannerClip"><rect x="${gx0}" y="${gy0}" width="${gw}" height="${bannerH}" rx="20"/></clipPath>`);
    ctx.def(
      `<linearGradient id="bannerShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120708" stop-opacity="0"/><stop offset="0.55" stop-color="#120708" stop-opacity="0"/><stop offset="1" stop-color="#120708" stop-opacity="0.86"/></linearGradient>`
    );
    ctx.add(`<rect x="${bx}" y="${by}" width="${bw}" height="${bannerH + 16}" rx="26" fill="#120708" stroke="#3B181B" stroke-width="1.5"/>`);
    ctx.add(
      `<g clip-path="url(#bannerClip)"><image href="${banner.uri}" x="${gx0}" y="${gy0}" width="${gw}" height="${bannerH}" preserveAspectRatio="xMidYMax slice"/><rect x="${gx0}" y="${gy0}" width="${gw}" height="${bannerH}" fill="url(#bannerShade)"/></g>`
    );
    ctx.add(`<rect x="${gx0}" y="${gy0}" width="${gw}" height="${bannerH}" rx="20" stroke="#4A1D21" stroke-width="1.5"/>`);
    ctx.add(`<rect x="${gx0 + 22}" y="${gy0 + bannerH - 34}" width="8" height="8" rx="2" fill="${theme.accent}"/>`);
    if (banner.caption) {
      ctx.text(gx0 + 38, gy0 + bannerH - 26, banner.caption, { size: 11, weight: 600, fill: '#FFF1EC', letterSpacing: 0.4 });
    }
    ctx.text(gx0 + gw - 22, gy0 + bannerH - 26, '// 0x1F', { size: 10.5, weight: 600, fill: '#F3C9C4', anchor: 'end', opacity: 0.85 });
  }

  if (offsetY) ctx.add(`<g transform="translate(0 ${offsetY})">`);

  const matrix = buildPixelName(config.name);
  const nameCols = matrix[0].length;
  ctx.add(`<rect x="${n(gx - 10)}" y="${n(gy - 10)}" width="${n(gridSize + 20)}" height="${n(gridSize + 20)}" rx="18" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);

  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const entry = photo[r * 40 + c];
      const fill = entry.bg ? theme.squares[0] : theme.photo[entry.idx];
      const delay = 0.08 + ((c + r * 0.72) / (39 + 39 * 0.72)) * 1.45;
      ctx.add(`<rect class="ppop" x="${n(gx + c * (cell + gap))}" y="${n(gy + r * (cell + gap))}" width="${cell}" height="${cell}" rx="2.1" fill="${fill}" style="${animStyle(delay, T)}"/>`);
    }
  }

  const rightX = 486;
  const rightW = 746;
  ctx.add(`<rect x="${rightX}" y="62" width="12" height="12" rx="3" fill="${theme.accent}"/>`);
  ctx.add(`<rect x="${rightX + 16}" y="62" width="6" height="6" rx="1.5" fill="${theme.accentSoft}"/>`);
  ctx.add(`<rect x="${rightX + 25}" y="69" width="6" height="6" rx="1.5" fill="${theme.accentDeep}"/>`);
  ctx.text(rightX + 40, 73, 'GITHUB / PROFILE', { size: 10.5, weight: 700, fill: theme.muted, letterSpacing: 1.8 });
  ctx.text(rightX, 112, "HELLO, I'M", { size: 12, weight: 700, fill: theme.accent, letterSpacing: 2.5 });

  const rng = createRng(20240130 + (theme.mode === 'dark' ? 11 : 0));

  ctx.def(`<clipPath id="nameClip"><rect x="${n(nameX)}" y="${n(nameY)}" width="${n(nameW)}" height="${n(nameH)}" rx="4"/></clipPath>`);
  ctx.def(`<linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.95"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`);

  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < nameCols; c++) {
      const x = nameX + c * (nameCell + nameGap);
      const y = nameY + r * (nameCell + nameGap);
      if (matrix[r][c] === 1) {
        const start = theme.squares[[0, 1, 2][Math.floor(rng() * 3)]];
        const end = theme.accent;
        const delay = 0.28 + c * 0.032 + r * 0.018;
        ctx.add(`<rect class="nameCell" x="${n(x)}" y="${n(y)}" width="${n(nameCell)}" height="${n(nameCell)}" rx="2.6" fill="${end}" style="${animStyle(delay, T, `--start:${start};--end:${end};`)}"/>`);
      } else {
        const active = rng() < 0.34;
        const fill = !active ? theme.squares[0] : rng() < 0.62 ? theme.squares[1] : theme.squares[2];
        const opacity = active ? 0.95 : 0.6;
        const delay = 0.12 + c * 0.018 + r * 0.015;
        ctx.add(`<rect class="nameBg" x="${n(x)}" y="${n(y)}" width="${n(nameCell)}" height="${n(nameCell)}" rx="2.6" fill="${fill}" style="${animStyle(delay, T, `--o:${opacity};`)}"/>`);
      }
    }
  }

  ctx.add(
    `<g clip-path="url(#nameClip)"><rect class="sweep" x="${n(nameX - 190)}" y="${n(nameY - 8)}" width="190" height="${n(nameH + 16)}" fill="url(#sweepGrad)" opacity="0" style="${animStyle(1.9, T, `--travel:${n(nameW + 430)}px;--sweep-o:${theme.mode === 'dark' ? 0.55 : 0.8};`)}"/></g>`
  );

  const roleSize = Math.min(31, Math.floor((730 / Math.max(1, config.role.length * 0.6)) * 10) / 10);
  ctx.text(rightX, 284, config.role, { size: roleSize, weight: 700, fill: theme.text });
  ctx.add(`<rect x="${rightX}" y="306" width="11" height="11" rx="3" fill="${theme.accentDeep}"/>`);
  ctx.add(`<rect x="${rightX + 5}" y="312" width="5" height="5" rx="1.3" fill="${theme.accentSoft}"/>`);
  ctx.text(rightX + 22, 319, config.location, { size: 14.5, weight: 500, fill: theme.muted });
  ctx.text(rightX, 366, '// building one square at a time', { size: 12, weight: 500, fill: theme.muted, opacity: 0.9 });

  if (offsetY) ctx.add('</g>');

  return [ctx.id, await ctx.finish()];
}

async function makeAbout(theme) {
  const T = 14;
  const ctx = new Card({ id: `about-${theme.mode}`, w: 1280, h: 396, title: `About ${config.name} as a git log graph`, theme, loop: T });
  sectionHeader(ctx, { kicker: 'About / git log', title: 'A few commits so far', x: 46, y: 43, titleY: 79, titleSize: 24 });

  const panelX = 32;
  const panelY = 94;
  const panelW = 1216;
  const panelH = 276;
  ctx.add(`<rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="18" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);

  const rows = config.about.slice(0, 5);
  ctx.text(54, 116, 'git log --graph --oneline --decorate', { size: 10.5, weight: 500, fill: theme.muted });
  ctx.text(1230, 116, `${rows.length} commits`, { size: 10.5, weight: 600, fill: theme.muted, anchor: 'end' });

  if (rows.length === 0) {
    ctx.text(640, 210, 'No commits yet.', { size: 18, weight: 600, fill: theme.muted, anchor: 'middle' });
    return [ctx.id, await ctx.finish()];
  }

  const rowGap = rows.length > 4 ? 52 : 60;
  const firstRowY = 152;
  const rowY = (i) => firstRowY + i * rowGap;
  const graphX = 78;
  const rowCenters = rows.map((_, i) => rowY(i));
  const lineTop = rowCenters[0] - 24;
  const lineBottom = rowCenters[rowCenters.length - 1] + 6;

  ctx.add(`<rect x="98" y="${rowCenters[0] - 23}" width="1118" height="46" rx="12" fill="${theme.panel2}"/>`);
  ctx.add(`<line class="branchline" x1="${graphX}" y1="${lineTop}" x2="${graphX}" y2="${lineBottom}" stroke="${theme.accentDeep}" stroke-width="4" stroke-linecap="round" pathLength="1" style="${animStyle(0.15, T)}"/>`);

  rows.forEach((item, index) => {
    const y = rowY(index);
    const date = item.date || '';
    const hash = shortHash(`${item.message}|${date}`);
    const delay = 0.36 + index * 0.55;
    const isHead = index === 0;
    const message = String(item.message || '');
    const messageSize = Math.min(17.5, Math.floor((742 / Math.max(1, message.length * 0.6)) * 10) / 10);

    ctx.add(`<g class="commit" style="${animStyle(delay, T)}">`);
    ctx.add(`<rect x="${graphX - 9}" y="${y - 9}" width="18" height="18" rx="5" fill="${isHead ? theme.accent : theme.accentDeep}" stroke="${theme.bg}" stroke-width="3"/>`);
    if (isHead) ctx.add(`<rect x="${graphX - 3}" y="${y - 3}" width="6" height="6" rx="1.5" fill="${theme.onAccent}"/>`);
    ctx.text(112, y + 5, hash, { size: 13, weight: 700, fill: theme.accent });
    if (isHead) {
      ctx.add(`<rect x="176" y="${y - 13}" width="126" height="26" rx="8" fill="${theme.bg}" stroke="${theme.accent}" stroke-width="1.5"/>`);
      ctx.text(188, y + 4.5, '(HEAD -> main)', { size: 11.5, weight: 700, fill: theme.accent });
    }
    ctx.text(326, y + 6, message, { size: messageSize, weight: 600, fill: theme.text });
    ctx.text(1214, y + 4.5, date, { size: 12.5, weight: 500, fill: theme.muted, anchor: 'end' });
    ctx.add('</g>');
  });

  return [ctx.id, await ctx.finish()];
}

async function makeStack(theme) {
  const T = 13;
  const ctx = new Card({ id: `stack-${theme.mode}`, w: 1280, h: 392, title: `Tech stack: ${config.stack.map((s) => s.name).join(', ')}`, theme, loop: T });
  const tools = config.stack.slice(0, 16);
  sectionHeader(ctx, { kicker: 'Stack / 8 per row', title: 'Tools I build with', x: 44, y: 43, titleY: 78, titleSize: 25 });

  const cols = 8;
  const margin = 44;
  const tileGap = 14;
  const tileW = (1280 - margin * 2 - tileGap * (cols - 1)) / cols;
  const tileH = 126;
  const top = 98;

  tools.forEach((tool, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = margin + col * (tileW + tileGap);
    const y = top + row * (tileH + tileGap);
    const delay = 0.16 + index * 0.11;
    const color = brandIconColor(tool.icon, theme);
    const logoSize = 42;

    ctx.add(`<g class="tileFlip" style="${animStyle(delay, T)}">`);
    ctx.add(`<rect x="${n(x)}" y="${n(y)}" width="${n(tileW)}" height="${tileH}" rx="15" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);
    ctx.add(`<rect x="${n(x + 12)}" y="${n(y + 12)}" width="5" height="5" rx="1.5" fill="${theme.squares[2]}"/>`);
    ctx.text(x + 22, y + 21, String(index + 1).padStart(2, '0'), { size: 9.5, weight: 600, fill: theme.muted });
    ctx.add(`<rect x="${n(x + tileW - 17)}" y="${n(y + 12)}" width="5" height="5" rx="1.5" fill="${theme.border}"/>`);
    ctx.add(iconMarkup(tool.icon, x + tileW / 2 - logoSize / 2, y + 25, logoSize, color, theme));
    ctx.text(x + tileW / 2, y + 94, tool.name, { size: 12.5, weight: 600, fill: theme.text, anchor: 'middle' });
    const sq = 4;
    const sqGap = 4;
    const total = sq * 3 + sqGap * 2;
    const startX = x + tileW / 2 - total / 2;
    [theme.accent, theme.squares[2], theme.border].forEach((fill, i) => {
      ctx.add(`<rect x="${n(startX + i * (sq + sqGap))}" y="${n(y + 106)}" width="${sq}" height="${sq}" rx="1.2" fill="${fill}"/>`);
    });
    ctx.add('</g>');
  });

  return [ctx.id, await ctx.finish()];
}

async function makeStats(theme) {
  const T = 12;
  const ctx = new Card({ id: `stats-${theme.mode}`, w: 630, h: 420, title: 'GitHub stats as stacked square towers', theme, loop: T });
  sectionHeader(ctx, { kicker: 'GitHub / stats', title: 'By the numbers', sample, x: 36, y: 43, titleY: 78, titleSize: 24 });

  const stats = data.stats ?? {};
  const items = [
    { label: 'COMMITS', value: Number(stats.commits) || 0 },
    { label: 'PULL REQUESTS', value: Number(stats.prs) || 0 },
    { label: 'ISSUES', value: Number(stats.issues) || 0 },
    { label: 'STARS', value: Number(stats.stars) || 0 },
    { label: 'REPOS', value: Number(stats.repos) || 0 }
  ];
  const max = Math.max(1, ...items.map((item) => item.value));
  const baseline = 336;
  const blockW = 64;
  const blockH = 15;
  const blockGap = 5;

  const counts = items.map((item) => {
    if (item.value <= 0) return 1;
    return Math.max(2, Math.round(2 + (Math.log1p(item.value) / Math.log1p(max)) * 9));
  });

  ctx.add(`<line x1="34" y1="${baseline + 1.5}" x2="596" y2="${baseline + 1.5}" stroke="${theme.border}" stroke-width="2" stroke-linecap="round"/>`);

  items.forEach((item, col) => {
    const cx = 63 + col * 126;
    const blocks = counts[col];
    const topY = baseline - blocks * blockH - (blocks - 1) * blockGap;
    const x = cx - blockW / 2;

    for (let fromBottom = 0; fromBottom < blocks; fromBottom++) {
      const y = baseline - blockH - fromBottom * (blockH + blockGap);
      const fill = fromBottom === blocks - 1 ? theme.squares[4] : fromBottom < blocks / 2 ? theme.accentDeep : theme.accent;
      const delay = 0.22 + col * 0.1 + fromBottom * 0.075;
      ctx.add(`<rect class="blockDrop" x="${n(x)}" y="${n(y)}" width="${blockW}" height="${blockH}" rx="4" fill="${fill}" style="${animStyle(delay, T)}"/>`);
    }

    const numDelay = 0.22 + col * 0.1 + blocks * 0.075 + 0.08;
    const numSize = formatNumber(item.value).length >= 5 ? 21 : 26;
    ctx.text(cx, topY - 13, formatNumber(item.value), { size: numSize, weight: 800, fill: theme.text, anchor: 'middle', cls: 'pop', style: animStyle(numDelay, T) });
    ctx.text(cx, baseline + 30, item.label, { size: 10.5, weight: 700, fill: theme.muted, anchor: 'middle', letterSpacing: 1.1, cls: 'fade', style: animStyle(0.12 + col * 0.05, T) });
  });

  ctx.text(596, 397, 'tower height uses a log scale', { size: 10, weight: 500, fill: theme.muted, anchor: 'end' });
  return [ctx.id, await ctx.finish()];
}

async function makeLanguages(theme) {
  const T = 12;
  const ctx = new Card({ id: `languages-${theme.mode}`, w: 630, h: 420, title: 'Most used languages as a 10 by 10 square grid', theme, loop: T });
  sectionHeader(ctx, { kicker: 'Languages / 100 squares', title: 'Languages', sample, x: 36, y: 43, titleY: 78, titleSize: 24 });

  const allocation = allocateLanguageSquares(data.languages, 100, theme.muted);
  const squares = [];
  for (const language of allocation) {
    const color = visibleLanguageColor(language.name, theme);
    for (let i = 0; i < language.squares; i++) squares.push({ ...language, color });
  }
  while (squares.length < 100) squares.push({ name: 'Other', color: theme.squares[2], squares: 1, percent: 1 });
  squares.length = 100;

  const gridX = 36;
  const gridY = 104;
  const cell = 24;
  const gap = 4.6;
  squares.forEach((language, index) => {
    const col = index % 10;
    const row = Math.floor(index / 10);
    const delay = 0.16 + index * 0.0165;
    ctx.add(`<rect class="fillSq" x="${n(gridX + col * (cell + gap))}" y="${n(gridY + row * (cell + gap))}" width="${cell}" height="${cell}" rx="4.5" fill="${language.color}" style="${animStyle(delay, T)}"/>`);
  });

  const legendX = 346;
  const rightX = 596;
  ctx.text(legendX, 116, 'BY CODE SIZE', { size: 10, weight: 700, fill: theme.muted, letterSpacing: 1.7 });
  const items = allocation.slice(0, 6);
  const rowStep = items.length <= 4 ? 46 : 37;
  const startY = 156;
  items.forEach((language, index) => {
    const y = startY + index * rowStep;
    const color = visibleLanguageColor(language.name, theme);
    const delay = 0.4 + index * 0.1;
    ctx.add(`<g class="fade" style="${animStyle(delay, T)}">`);
    ctx.add(`<rect x="${legendX}" y="${y - 11}" width="14" height="14" rx="4" fill="${color}"/>`);
    ctx.text(legendX + 24, y + 1, truncate(language.name, 16), { size: 13, weight: 600, fill: theme.text });
    ctx.text(rightX, y + 1, `${language.percent}%`, { size: 12, weight: 700, fill: theme.muted, anchor: 'end' });
    ctx.add('</g>');
  });
  ctx.text(legendX, 388, '1 square = 1%', { size: 10.5, weight: 500, fill: theme.muted });

  return [ctx.id, await ctx.finish()];
}

async function makeStreak(theme) {
  const T = 14;
  const ctx = new Card({ id: `streak-${theme.mode}`, w: 1280, h: 420, title: 'Contribution calendar with current and longest streaks and an animated snake', theme, loop: T });
  sectionHeader(ctx, { kicker: 'Contribution graph / last 12 months', title: 'A year in squares', sample, x: 46, y: 43, titleY: 78, titleSize: 25 });

  const days = [...data.calendar.days].sort((a, b) => a.date.localeCompare(b.date));
  const gridX = 52;
  const gridY = 150;
  const cell = 13;
  const gap = 3.5;
  const pitch = cell + gap;

  let columns = [];
  if (days.length > 0) {
    const firstWeekday = days[0].weekday;
    const weekCount = Math.ceil((firstWeekday + days.length) / 7);
    columns = Array.from({ length: weekCount }, () => Array(7).fill(null));
    days.forEach((day, index) => {
      const col = Math.floor((index + firstWeekday) / 7);
      if (col < weekCount) columns[col][day.weekday] = day;
    });
  }

  const xFor = (col) => gridX + col * pitch;
  const yFor = (weekday) => gridY + weekday * pitch;

  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let lastMonth = null;
  columns.forEach((column, col) => {
    const first = column.find(Boolean);
    if (!first) return;
    const month = Number(first.date.slice(5, 7)) - 1;
    if (month !== lastMonth) {
      ctx.text(xFor(col), gridY - 12, monthNames[month], { size: 9.5, weight: 600, fill: theme.muted, letterSpacing: 0.8 });
      lastMonth = month;
    }
  });
  [1, 3, 5].forEach((weekday) => {
    ctx.text(gridX - 12, yFor(weekday) + cell / 2 + 3.5, ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][weekday].slice(0, 3), {
      size: 9,
      weight: 500,
      fill: theme.muted,
      anchor: 'end'
    });
  });

  columns.forEach((column, col) => {
    column.forEach((day, weekday) => {
      if (!day) return;
      const delay = 0.08 + col * 0.011 + weekday * 0.008;
      ctx.add(`<rect class="cal" x="${n(xFor(col))}" y="${n(yFor(weekday))}" width="${cell}" height="${cell}" rx="3" fill="${theme.squares[clamp(day.level, 0, 4)]}" style="${animStyle(delay, T)}"/>`);
    });
  });

  const longest = data.streaks?.longest ?? { length: 0, start: null, end: null };
  const current = data.streaks?.current ?? { length: 0, start: null, end: null };
  if (longest.length > 0 && longest.start && longest.end) {
    const streakDays = days.filter((day) => day.date >= longest.start && day.date <= longest.end);
    const step = streakDays.length > 1 ? 2.5 / (streakDays.length - 1) : 0;
    streakDays.forEach((day, index) => {
      const delay = 1.15 + index * step;
      ctx.add(`<rect class="streakHit" x="${n(xFor(columns.findIndex((column) => column[day.weekday]?.date === day.date)))}" y="${n(yFor(day.weekday))}" width="${cell}" height="${cell}" rx="3" fill="${theme.accent}" style="${animStyle(delay, T)}"/>`);
    });
  }

  if (columns.length > 0) {
    const startRow = columns[0].findIndex(Boolean);
    const lastCol = columns.length - 1;
    const lastColRows = columns[lastCol].map((day, weekday) => (day ? weekday : -1)).filter((weekday) => weekday >= 0);
    if (startRow >= 0 && lastColRows.length > 0) {
      const cellCenter = (col, weekday) => ({ x: xFor(col) + cell / 2, y: yFor(weekday) + cell / 2 });
      const snakePoints = [];
      columns.forEach((column, col) => {
        const rows = column.map((day, weekday) => (day ? weekday : -1)).filter((weekday) => weekday >= 0);
        if (col % 2 === 1) rows.reverse();
        rows.forEach((weekday) => snakePoints.push(cellCenter(col, weekday)));
      });
      const lastRow = lastColRows[lastColRows.length - 1];
      for (let weekday = lastRow + 1; weekday <= 6; weekday++) snakePoints.push(cellCenter(lastCol, weekday));
      for (let col = lastCol - 1; col >= 0; col--) snakePoints.push(cellCenter(col, 6));
      for (let weekday = 5; weekday > startRow; weekday--) snakePoints.push(cellCenter(0, weekday));
      const pathD = `M ${n(snakePoints[0].x)} ${n(snakePoints[0].y)} ${snakePoints.slice(1).map((point) => `L ${n(point.x)} ${n(point.y)}`).join(' ')} Z`;
      const snakeDuration = 210;
      const spacing = 0.13;
      const headLead = 0.9;
      const delayFor = (index) => (-(headLead - index * spacing)).toFixed(3);
      const segStyle = (index) => `animation-delay:${delayFor(index)}s;animation-duration:${snakeDuration}s`;
      ctx.extraCss = `.snakeSeg{opacity:1;offset-path:path("${pathD}");offset-rotate:auto;animation-name:snakeRun;animation-timing-function:linear;animation-iteration-count:infinite;animation-fill-mode:both}`;

      const sizes = [15, 12.5, 12.5, 12, 12, 12, 11.5, 11.5, 11, 11, 10.5, 10, 9.5, 8.5, 7];
      const colors = [theme.accent, ...Array(9).fill(theme.text), theme.accent, theme.accent, theme.accentDeep, theme.accentDeep, theme.accentDeep];
      for (let k = sizes.length - 1; k >= 1; k--) {
        const size = sizes[k];
        ctx.add(`<rect class="snakeSeg" x="${n(-size / 2)}" y="${n(-size / 2)}" width="${size}" height="${size}" rx="${n(size * 0.36)}" fill="${colors[k]}" stroke="${theme.bg}" stroke-width="1.2" style="${segStyle(k)}"/>`);
      }
      for (let k = 1; k <= 9; k += 3) {
        const mark = sizes[k] * 0.34;
        ctx.add(`<rect class="snakeSeg" x="${n(-mark / 2)}" y="${n(-mark / 2)}" width="${n(mark)}" height="${n(mark)}" rx="${n(mark * 0.3)}" fill="${theme.accent}" style="${segStyle(k)}"/>`);
      }
      ctx.add(`<rect class="snakeSeg" x="-15" y="-15" width="30" height="30" rx="10" fill="${theme.accent}" fill-opacity="0.2" style="${segStyle(0)}"/>`);
      ctx.add(`<rect class="snakeSeg" x="-8.5" y="-8.5" width="17" height="17" rx="5.8" fill="${theme.accent}" stroke="${theme.bg}" stroke-width="1.5" style="${segStyle(0)}"/>`);
      for (const eyeY of [-4.6, 1.9]) {
        ctx.add(`<rect class="snakeSeg" x="2.3" y="${eyeY}" width="2.9" height="2.9" rx="0.9" fill="${theme.bg}" style="${segStyle(0)}"/>`);
      }
      ctx.add(`<path class="snakeSeg" d="M 7 0 L 11 0 M 11 0 L 14 -2.2 M 11 0 L 14 2.2" fill="none" stroke="${theme.accentDeep}" stroke-width="1.4" stroke-linecap="round" style="${segStyle(0)}"/>`);
    }
  }

  const legendY = 386;
  ctx.text(gridX, legendY, 'Less', { size: 10.5, weight: 500, fill: theme.muted });
  for (let i = 0; i < 5; i++) {
    ctx.add(`<rect x="${gridX + 36 + i * 18}" y="${legendY - 11}" width="12" height="12" rx="3" fill="${theme.squares[i]}"/>`);
  }
  ctx.text(gridX + 36 + 5 * 18 + 4, legendY, 'More', { size: 10.5, weight: 500, fill: theme.muted });

  const panelX = 948;
  const panelY = 96;
  const panelW = 300;
  const panelH = 298;
  const tx = 972;
  const tr = 1226;
  ctx.add(`<rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="17" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);
  ctx.text(tx, 124, 'STREAKS', { size: 10.5, weight: 700, fill: theme.muted, letterSpacing: 1.8 });
  ctx.add(`<rect x="${tr - 6}" y="115" width="6" height="6" rx="1.5" fill="${theme.accent}"/>`);

  ctx.text(tx, 152, 'TOTAL CONTRIBUTIONS', { size: 10, weight: 700, fill: theme.muted, letterSpacing: 1.1 });
  ctx.text(tx, 196, formatNumber(data.calendar.totalContributions), { size: 40, weight: 800, fill: theme.text });
  ctx.text(tr, 192, 'last 12 months', { size: 10.5, weight: 500, fill: theme.muted, anchor: 'end' });
  ctx.add(`<line x1="${tx}" y1="214" x2="${tr}" y2="214" stroke="${theme.border}" stroke-width="1.5"/>`);

  ctx.text(tx, 238, 'CURRENT STREAK', { size: 10, weight: 700, fill: theme.muted, letterSpacing: 1.1 });
  ctx.text(tx, 270, `${current.length} ${current.length === 1 ? 'day' : 'days'}`, { size: 27, weight: 800, fill: theme.text });
  ctx.text(tx, 290, formatDateRange(current), { size: 10.5, weight: 500, fill: theme.muted });

  ctx.text(tx, 320, 'LONGEST STREAK', { size: 10, weight: 700, fill: theme.muted, letterSpacing: 1.1 });
  ctx.text(tx, 352, `${longest.length} ${longest.length === 1 ? 'day' : 'days'}`, { size: 27, weight: 800, fill: theme.accent });
  ctx.text(tx, 372, formatDateRange(longest), { size: 10.5, weight: 500, fill: theme.muted });

  return [ctx.id, await ctx.finish()];
}

async function makeProjectsHeading(theme) {
  const T = 10;
  const ctx = new Card({ id: `projects-heading-${theme.mode}`, w: 1280, h: 136, title: 'Selected projects', theme, loop: T });
  const count = config.projects.length;
  sectionHeader(ctx, { kicker: `Selected work / 0${count} repositories`, title: 'Selected work', x: 46, y: 42, titleY: 96, titleSize: 34 });

  const shades = [theme.squares[2], theme.accent, theme.accent, theme.accentDeep, theme.squares[1], theme.squares[2], theme.accent, theme.accentDeep];
  let index = 0;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const delay = 0.1 + index * 0.055;
      ctx.add(`<rect class="pop" x="${1148 + col * 21}" y="${46 + row * 21}" width="16" height="16" rx="4" fill="${shades[index]}" style="${animStyle(delay, T)}"/>`);
      index += 1;
    }
  }
  ctx.text(1222, 108, `01 - 0${count}`, { size: 10.5, weight: 600, fill: theme.muted, anchor: 'end', letterSpacing: 1.4 });
  return [ctx.id, await ctx.finish()];
}

async function makeProject(theme, project, index) {
  const T = 12;
  const slug = slugify(project.name || `project-${index + 1}`);
  const ctx = new Card({ id: `project-${slug}-${theme.mode}`, w: 630, h: 270, title: `${project.name} - ${project.description}`, theme, loop: T });
  const w = 630;
  const h = 270;

  const name = String(project.name || 'Untitled');
  const nameSize = Math.min(27, Math.floor((470 / Math.max(1, name.length * 0.6)) * 10) / 10);

  ctx.add(`<g class="pop" style="${animStyle(0.08, T)}"><rect x="32" y="26" width="38" height="38" rx="10" fill="${theme.accent}"/>`);
  ctx.text(51, 50.5, String(index + 1).padStart(2, '0'), { size: 13, weight: 800, fill: theme.onAccent, anchor: 'middle' });
  ctx.add('</g>');
  ctx.text(84, 57, name, { size: nameSize, weight: 700, fill: theme.text, cls: 'fade', style: animStyle(0.16, T) });

  ctx.add(`<g class="pop" style="${animStyle(0.46, T)}"><rect x="${w - 70}" y="26" width="38" height="38" rx="10" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);
  ctx.add(`<path d="M${w - 59} 55 L${w - 41} 37 M${w - 51} 37 H${w - 41} V47" stroke="${theme.accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`);

  const descSize = 15.5;
  const maxChars = Math.floor((w - 64) / (descSize * 0.6));
  let lines = wrapText(project.description || '', maxChars);
  if (lines.length > 3) {
    lines = lines.slice(0, 3);
    lines[2] = truncate(`${lines[2]}...`, maxChars);
  }
  if (lines.length === 0) lines = ['No description yet.'];
  lines.forEach((line, i) => {
    ctx.text(32, 110 + i * 24, line, { size: descSize, weight: 500, fill: theme.muted, cls: 'fade', style: animStyle(0.3 + i * 0.1, T) });
  });

  ctx.add(`<line x1="32" y1="184" x2="${w - 32}" y2="184" stroke="${theme.border}" stroke-width="1.5" stroke-dasharray="3 7" stroke-linecap="round"/>`);

  const lang = String(project.language || 'Code');
  const langColor = visibleLanguageColor(lang, theme);
  ctx.add(`<g class="fade" style="${animStyle(0.58, T)}">`);
  ctx.add(`<rect x="32" y="217" width="12" height="12" rx="3" fill="${langColor}"/>`);
  ctx.text(52, 228.5, lang, { size: 13, weight: 600, fill: theme.text });
  ctx.add('</g>');

  const langWidth = 20 + lang.length * 7.8;
  let tagX = 32 + langWidth + 16;
  const tags = (project.tags || []).slice(0, 3);
  tags.forEach((tag, i) => {
    const label = String(tag);
    const chipW = Math.ceil(label.length * 7.1) + 22;
    if (tagX + chipW > w - 30) return;
    const delay = 0.68 + i * 0.1;
    ctx.add(`<g class="pop" style="${animStyle(delay, T)}">`);
    ctx.add(`<rect x="${n(tagX)}" y="211" width="${chipW}" height="28" rx="8" fill="${theme.tagBg}" stroke="${theme.border}" stroke-width="1.5"/>`);
    ctx.text(tagX + 11, 229.5, label, { size: 12, weight: 600, fill: theme.text });
    ctx.add('</g>');
    tagX += chipW + 8;
  });

  ctx.add(`<rect x="32" y="${h - 15}" width="30" height="4" rx="2" fill="${theme.squares[2]}"/>`);
  ctx.add(`<rect x="66" y="${h - 15}" width="12" height="4" rx="2" fill="${theme.border}"/>`);

  return [ctx.id, await ctx.finish()];
}

async function makeLink(theme, link, index) {
  const T = 10;
  const slug = slugify(link.label || link.icon || `link-${index + 1}`);
  const ctx = new Card({ id: `link-${slug}-${theme.mode}`, w: 300, h: 112, title: `${link.label} link`, theme, loop: T });
  const color = brandIconColor(link.icon, theme);
  const detail = truncate(link.detail || link.url || '', 25);

  ctx.add(`<g class="pop" style="${animStyle(0.08, T)}"><rect x="22" y="33" width="46" height="46" rx="12" fill="${theme.panel2}" stroke="${theme.border}" stroke-width="1.5"/>`);
  ctx.add(iconMarkup(link.icon, 32, 43, 26, color, theme));
  ctx.add('</g>');

  ctx.text(82, 52, String(link.label || 'Link'), { size: 16, weight: 700, fill: theme.text, cls: 'fade', style: animStyle(0.2, T) });
  ctx.text(82, 73, detail, { size: 10.5, weight: 500, fill: theme.muted, cls: 'fade', style: animStyle(0.3, T) });

  ctx.add(`<g class="pop" style="${animStyle(0.42, T)}"><rect x="256" y="20" width="24" height="24" rx="7" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`);
  ctx.add(`<path d="M263 33 L273 23 M266 23 H273 V30" stroke="${theme.accent}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></g>`);

  ctx.add(`<rect x="22" y="20" width="5" height="5" rx="1.5" fill="${theme.accent}"/>`);
  ctx.add(`<rect x="30" y="20" width="5" height="5" rx="1.5" fill="${theme.squares[2]}"/>`);
  return [ctx.id, await ctx.finish()];
}

async function makeFooter(theme) {
  const T = 12;
  const ctx = new Card({ id: `footer-${theme.mode}`, w: 1280, h: 180, title: 'git push origin main - everything up-to-date', theme, loop: T });

  ctx.add(`<g class="fade" style="${animStyle(0.08, T)}">`);
  ctx.add(`<rect x="46" y="43" width="10" height="10" rx="2.5" fill="${theme.accent}"/>`);
  ctx.text(66, 54, '$', { size: 18, weight: 700, fill: theme.accent });
  ctx.text(86, 54, 'git push origin main', { size: 18, weight: 600, fill: theme.text });
  ctx.add('</g>');
  ctx.text(1234, 54, 'origin/main', { size: 10.5, weight: 600, fill: theme.muted, anchor: 'end', letterSpacing: 1.4, cls: 'fade', style: animStyle(0.16, T) });

  const cells = 44;
  const cell = 20;
  const gap = (1134 - cells * cell) / (cells - 1);
  const barX = (1280 - (cells * cell + (cells - 1) * gap)) / 2;
  const barY = 80;
  for (let i = 0; i < cells; i++) {
    const x = barX + i * (cell + gap);
    const fill = i < 6 ? theme.accentSoft : i < 36 ? theme.accent : theme.accentDeep;
    const delay = 0.55 + i * 0.045;
    ctx.add(`<rect x="${n(x)}" y="${barY}" width="${cell}" height="${cell}" rx="4" fill="${theme.squares[0]}"/>`);
    ctx.add(`<rect class="barFill" x="${n(x)}" y="${barY}" width="${cell}" height="${cell}" rx="4" fill="${fill}" style="${animStyle(delay, T)}"/>`);
  }

  ctx.text(barX, 132, 'Writing objects: 100% (44/44), done.', { size: 11.5, weight: 500, fill: theme.muted, cls: 'fade', style: animStyle(0.28, T) });

  ctx.add(`<g class="fade" style="${animStyle(2.65, T)}">`);
  const status = 'Everything up-to-date';
  ctx.add(`<rect x="${n(1236 - status.length * 10.8 - 20)}" y="131" width="10" height="10" rx="2.5" fill="${theme.accent}"/>`);
  ctx.text(1236, 141, status, { size: 18, weight: 700, fill: theme.text, anchor: 'end' });
  ctx.add('</g>');

  return [ctx.id, await ctx.finish()];
}

function buildCardsForTheme(theme) {
  return (async () => {
    const out = [];
    out.push(await makeHeader(theme));
    out.push(await makeAbout(theme));
    out.push(await makeStack(theme));
    out.push(await makeStats(theme));
    out.push(await makeLanguages(theme));
    out.push(await makeStreak(theme));
    out.push(await makeProjectsHeading(theme));
    for (let i = 0; i < config.projects.length; i++) out.push(await makeProject(theme, config.projects[i], i));
    for (let i = 0; i < config.links.length; i++) out.push(await makeLink(theme, config.links[i], i));
    out.push(await makeFooter(theme));
    return out;
  })();
}

const [lightCards, darkCards] = await Promise.all([buildCardsForTheme(THEMES.light), buildCardsForTheme(THEMES.dark)]);
const cardFiles = new Map([...lightCards, ...darkCards]);
const cardsDir = path.join(PROFILE_DIR, 'cards');
await mkdir(cardsDir, { recursive: true });
for (const [id, svg] of cardFiles) {
  await writeFile(path.join(cardsDir, `${id}.svg`), svg, 'utf8');
}

const projectSlugs = config.projects.map((project, index) => slugify(project.name || `project-${index + 1}`));
const linkSlugs = config.links.map((link, index) => slugify(link.label || link.icon || `link-${index + 1}`));

function imageMarkup(id, alt, width, preview, themeMode) {
  const base = path.basename(id);
  if (preview) {
    return `<img alt="${esc(alt)}" src="/profile/cards/${base}-${themeMode}.svg" width="${width}" />`;
  }
  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${base}-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${base}-light.svg" />`,
    `  <img alt="${esc(alt)}" src="profile/cards/${base}-light.svg" width="${width}" />`,
    '</picture>'
  ].join('\n');
}

function pairRow(entries) {
  return ['<div align="center">', entries.join(' '), '</div>'].join('\n');
}

function previewHeaderMarkup(alt, themeMode) {
  const geo = headerGeometry();
  const pct = (value, total) => `${((value / total) * 100).toFixed(3)}%`;
  const zones = geo.zones
    .map((zone) => `<span class="replay-zone replay-${zone.key}" data-replay-zone title="Hover to replay the load-in animation" style="left:${pct(zone.x, geo.width)};top:${pct(zone.y, geo.height)};width:${pct(zone.w, geo.width)};height:${pct(zone.h, geo.height)}"></span>`)
    .join('');
  return `<div class="interactive-header">${imageMarkup('header', alt, '100%', true, themeMode)}${zones}</div>`;
}

function buildReadmeBody({ preview, themeMode }) {
  const img = (base, alt, width = '100%') => imageMarkup(base, alt, width, preview, themeMode);
  const headerAlt = `${config.name} - ${config.role}`;
  const headerBlock = preview ? previewHeaderMarkup(headerAlt, themeMode) : img('header', headerAlt, '100%');
  const projectEntries = projectSlugs.map((slug, index) => {
    const project = config.projects[index];
    return `<a href="${esc(project.url)}">${img(`project-${slug}`, `${project.name}: ${project.description}`, '49%')}</a>`;
  });
  const linkEntries = linkSlugs.map((slug, index) => {
    const link = config.links[index];
    return `<a href="${esc(link.url)}">${img(`link-${slug}`, `${link.label} link`, '23%')}</a>`;
  });

  const projectRows = [];
  for (let i = 0; i < projectEntries.length; i += 2) {
    projectRows.push(`<div align="center">\n${[projectEntries[i], projectEntries[i + 1]].filter(Boolean).join('\n')}\n</div>`);
  }

  const linksRow = ['<div align="center">', ...linkEntries, '</div>'].join('\n');

  return [
    '<div align="center">',
    headerBlock,
    '</div>',
    '',
    img('about', `Git log graph about ${config.name}`, '100%'),
    '',
    img('stack', `Tech stack: ${config.stack.map((s) => s.name).join(', ')}`, '100%'),
    '',
    pairRow([
      img('stats', 'GitHub stats: commits, pull requests, issues, stars and repositories', '49%'),
      img('languages', 'Most used languages as a 10 by 10 grid with a legend', '49%')
    ]),
    '',
    img('streak', 'Contribution calendar for the last 12 months with an animated snake, total contributions, current streak and longest streak', '100%'),
    '',
    img('projects-heading', 'Selected work', '100%'),
    '',
    ...projectRows.flatMap((row) => [row, '']),
    linksRow,
    '',
    img('footer', 'git push origin main - everything up-to-date', '100%'),
    ''
  ].join('\n');
}

const readme = [
  '<!-- Generated by profile/render.mjs. Edit profile/config.json, then run `npm run build`. -->',
  '',
  buildReadmeBody({ preview: false }),
  ''
].join('\n');
await writeFile(path.join(ROOT_DIR, 'README.md'), readme, 'utf8');

const previewCss = `
*{box-sizing:border-box}
html{background:#e8e2dd}
body{margin:0;color:#1f2328;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
.top{max-width:1072px;margin:0 auto;padding:34px 30px 18px}
.top h1{margin:0 0 8px;font-size:26px;letter-spacing:-.02em}
.top p{margin:0;color:#57606a;font-size:14px;line-height:1.55}
.wrap{width:1072px;margin:0 auto;padding:10px 0 64px}
.sheet{border-radius:14px;padding:20px 30px 26px;margin:0 0 30px;box-shadow:0 8px 30px rgba(31,35,40,.12)}
.sheet.light{background:#ffffff;border:1px solid #d0d7de}
.sheet.dark{background:#0d1117;border:1px solid #30363d}
.sheet .label{display:flex;align-items:center;gap:10px;margin:0 0 16px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.sheet.light .label{color:#57606a}
.sheet.dark .label{color:#8b949e}
.sheet .label i{display:inline-block;width:10px;height:10px;border-radius:3px;background:#E1141A}
.sheet .label span{font-weight:500;letter-spacing:0;text-transform:none;font-size:12px}
.readme{width:1012px}
.readme picture,.readme img{display:inline-block;vertical-align:top}
.readme img{max-width:100%;height:auto;transform:translateY(0) scale(1);transform-origin:center;transition:transform .3s cubic-bezier(.2,.8,.2,1),filter .3s ease}
.readme img:hover{transform:translateY(-4px) scale(1.012);filter:drop-shadow(0 14px 20px rgba(225,20,26,.24)) brightness(1.03)}
.readme a img:hover{transform:translateY(-5px) scale(1.018);filter:drop-shadow(0 16px 24px rgba(225,20,26,.42)) saturate(1.08) brightness(1.05)}
.readme a{text-decoration:none}
.interactive-header{position:relative;display:inline-block;width:100%;line-height:0;vertical-align:top;transform:translateY(0) scale(1);transition:transform .3s cubic-bezier(.2,.8,.2,1),filter .3s ease}
.interactive-header:hover{transform:translateY(-4px) scale(1.012);filter:drop-shadow(0 14px 20px rgba(225,20,26,.24)) brightness(1.03)}
.interactive-header img{display:block;width:100%;height:auto;transition:none}
.interactive-header img:hover,.interactive-header:hover img{transform:none;filter:none}
.replay-zone{position:absolute;display:block;border-radius:16px;background:transparent;transition:background .2s ease,box-shadow .2s ease}
.replay-zone:hover{background:rgba(225,20,26,.05);box-shadow:inset 0 0 0 1.5px rgba(225,20,26,.38)}
.sheet.dark .replay-zone:hover{background:rgba(255,90,94,.07);box-shadow:inset 0 0 0 1.5px rgba(255,90,94,.5)}
@media (prefers-reduced-motion:reduce){.readme img,.interactive-header{transition:none}.readme img:hover,.readme a img:hover,.interactive-header:hover{transform:none}.interactive-header:hover{filter:none}}
@media (max-width:1100px){.wrap,.top{width:100%;max-width:100%;padding-left:16px;padding-right:16px}.sheet{padding:14px;overflow-x:auto}.readme{width:1012px}}
`;

const previewHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(config.name)} - profile cards preview</title>
<style>${previewCss}</style>
</head>
<body>
<header class="top">
  <h1>${esc(config.name)} / profile cards</h1>
  <p>Local preview at GitHub's README width (1012px). Light and dark are shown side by side in the page, using the same layout as README.md. Hover the avatar or the HUY PHAN name to replay the intro right here without reloading the page, hover any card for lift/glow, and watch the snake crawl slowly square by square through the whole contribution graph. GitHub plays README SVG animations only once per page load and strips hover interactivity from images, so this hover replay works in the local preview.${sample ? ' GitHub data was not fetched, so cards that use numbers are labelled <strong>Sample data</strong>.' : ''}</p>
</header>
<main class="wrap">
  <section class="sheet light">
    <div class="label"><i></i>Light <span>README layout at 1012px</span></div>
    <div class="readme">
${buildReadmeBody({ preview: true, themeMode: 'light' })}
    </div>
  </section>
  <section class="sheet dark">
    <div class="label"><i></i>Dark <span>README layout at 1012px</span></div>
    <div class="readme">
${buildReadmeBody({ preview: true, themeMode: 'dark' })}
    </div>
  </section>
</main>
<script>
(() => {
  document.querySelectorAll('.interactive-header').forEach((stage) => {
    let token = 0;
    const replay = () => {
      const img = stage.querySelector('img');
      if (!img) return;
      const base = (img.dataset.base || img.getAttribute('src')).split('?')[0];
      img.dataset.base = base;
      const run = ++token;
      const next = img.cloneNode(false);
      next.dataset.base = base;
      next.addEventListener('load', () => {
        if (run === token) img.replaceWith(next);
      }, { once: true });
      next.src = base + '?replay=' + Date.now();
    };
    stage.querySelectorAll('[data-replay-zone]').forEach((zone) => {
      zone.addEventListener('mouseenter', replay);
      zone.addEventListener('click', replay);
    });
  });
})();
</script>
</body>
</html>
`;

await writeFile(path.join(PROFILE_DIR, 'preview.html'), previewHtml, 'utf8');

console.log(`Rendered ${cardFiles.size} SVG cards (${sample ? 'sample data' : 'GitHub data'}), README.md and profile/preview.html.`);
