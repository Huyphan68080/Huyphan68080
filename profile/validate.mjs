import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { PROFILE_DIR, ROOT_DIR } from './lib/kit.mjs';

const cardsDir = path.join(PROFILE_DIR, 'cards');
const errors = [];
const warn = (file, message) => errors.push(`${file}: ${message}`);

function findTagEnd(svg, start) {
  let quote = null;
  for (let i = start; i < svg.length; i++) {
    const ch = svg[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

function checkXml(file, svg) {
  const stack = [];
  let i = 0;
  let rootCount = 0;

  while (i < svg.length) {
    const lt = svg.indexOf('<', i);
    if (lt === -1) {
      if (svg.slice(i).trim() && stack.length === 0) warn(file, 'text outside root element');
      break;
    }
    const text = svg.slice(i, lt);
    if (text.trim() && stack.length === 0) warn(file, 'text outside root element');

    if (svg.startsWith('<!--', lt)) {
      const end = svg.indexOf('-->', lt + 4);
      if (end === -1) {
        warn(file, 'unterminated comment');
        break;
      }
      i = end + 3;
      continue;
    }
    if (svg.startsWith('<![CDATA[', lt)) {
      const end = svg.indexOf(']]>', lt + 9);
      if (end === -1) {
        warn(file, 'unterminated CDATA');
        break;
      }
      i = end + 3;
      continue;
    }
    if (svg.startsWith('<?', lt)) {
      const end = svg.indexOf('?>', lt + 2);
      if (end === -1) {
        warn(file, 'unterminated processing instruction');
        break;
      }
      i = end + 2;
      continue;
    }

    const gt = findTagEnd(svg, lt + 1);
    if (gt === -1) {
      warn(file, `unterminated tag near offset ${lt}`);
      break;
    }
    const raw = svg.slice(lt + 1, gt).trim();
    if (raw.startsWith('/')) {
      const name = raw.slice(1).trim();
      if (!/^[A-Za-z_][\w:.-]*$/.test(name)) warn(file, `bad closing tag </${name}>`);
      const open = stack.pop();
      if (open !== name) warn(file, `mismatched closing tag </${name}> (expected </${open ?? 'none'}>)`);
      if (stack.length === 0) rootCount += 1;
      i = gt + 1;
      continue;
    }

    const selfClosing = raw.endsWith('/');
    const content = selfClosing ? raw.slice(0, -1).trim() : raw;
    const nameMatch = content.match(/^([A-Za-z_][\w:.-]*)/);
    if (!nameMatch) {
      warn(file, `bad tag near offset ${lt}`);
      break;
    }
    const name = nameMatch[1];
    const attrText = content.slice(name.length).trim();
    if (attrText) {
      const attrPattern = /([A-Za-z_:][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/g;
      let consumed = '';
      let match;
      const seen = new Set();
      while ((match = attrPattern.exec(attrText))) {
        consumed += match[0];
        if (seen.has(match[1])) warn(file, `duplicate attribute ${match[1]} on <${name}>`);
        seen.add(match[1]);
      }
      if (consumed.replace(/\s+/g, '') !== attrText.replace(/\s+/g, '')) {
        warn(file, `malformed attributes on <${name}>`);
      }
    }

    if (name === 'style' && !selfClosing) {
      const close = svg.indexOf('</style>', gt + 1);
      if (close === -1) {
        warn(file, 'unterminated <style>');
        break;
      }
      i = close + '</style>'.length;
      continue;
    }

    if (!selfClosing) stack.push(name);
    else if (stack.length === 0) rootCount += 1;
    i = gt + 1;
  }

  if (stack.length) warn(file, `unclosed tags: ${stack.join(', ')}`);
  if (rootCount !== 1) warn(file, `expected exactly one root element, found ${rootCount}`);
}

function checkSvg(file, svg) {
  checkXml(file, svg);

  if (!/^<svg\s/.test(svg)) warn(file, 'does not start with <svg');
  if (!/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg)) warn(file, 'missing SVG namespace');
  if (!/<svg[^>]*\bwidth="\d+"/.test(svg) || !/<svg[^>]*\bheight="\d+"/.test(svg) || !/<svg[^>]*\bviewBox="0 0 \d+ \d+"/.test(svg)) {
    warn(file, 'missing width, height or viewBox');
  }
  if (!/<title[^>]*>[^<]+<\/title>/.test(svg)) warn(file, 'missing <title>');
  if (!/@font-face\{[^}]*font-family:'JetBrains Mono'[^}]*data:font\/woff2;base64,[A-Za-z0-9+/=]+/.test(svg)) {
    warn(file, 'missing embedded JetBrains Mono WOFF2 subset');
  }
  if (!/@keyframes\s+\w+\{/.test(svg)) warn(file, 'missing CSS keyframes');
  if (!/@media \(prefers-reduced-motion: no-preference\)\{/.test(svg)) warn(file, 'missing reduced-motion media guard');
  for (const match of svg.matchAll(/@keyframes\s+(\w+)\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    const [, name, body] = match;
    if (name !== 'sweep' && /(?:5\d|6\d|7\d|8\d|9\d|100)%\{[^}]*opacity:0(?:[;.}]|$)/.test(body)) {
      warn(file, `@keyframes ${name} clears content before ending`);
    }
  }
  const infiniteMatches = svg.match(/animation-iteration-count\s*:\s*infinite|animation\s*:[^;}]*\binfinite\b/g) || [];
  if (infiniteMatches.length && !(infiniteMatches.length === 1 && /\.snakeSeg\{[^}]*animation-iteration-count\s*:\s*infinite/.test(svg))) {
    warn(file, 'animation must play once and hold (only the calendar snake may loop forever)');
  }
  if (/\.snakeSeg\{[^}]*animation-iteration-count\s*:\s*infinite/.test(svg) && !/\.snakeSeg\{[^}]*offset-path:path\(/.test(svg)) {
    warn(file, 'snake animation is missing its motion path');
  }

  const mediaIndex = svg.indexOf('@media (prefers-reduced-motion: no-preference){');
  if (mediaIndex !== -1) {
    const before = svg.slice(0, mediaIndex);
    if (/animation(?:-name|-duration|-delay)?\s*:/.test(before)) {
      warn(file, 'motion is applied outside the no-preference media query');
    }
  }

  const forbidden = [
    [/<script\b/i, 'contains <script>'],
    [/\son[a-z]+\s*=/i, 'contains an inline event handler'],
    [/javascript:/i, 'contains a javascript: URL'],
    [/<foreignObject\b/i, 'contains <foreignObject>'],
    [/<feImage\b/i, 'contains <feImage>'],
    [/<(?:a|xlink:a)\b/i, 'contains a link element inside the SVG'],
    [/\bsrc\s*=/i, 'contains src attribute'],
    [/@import\b/i, 'contains @import'],
    [/url\(\s*['"]?(?:https?:)?\/\//i, 'contains an external url() resource']
  ];
  for (const [pattern, message] of forbidden) if (pattern.test(svg)) warn(file, message);

  for (const match of svg.matchAll(/\b(?:xlink:)?href\s*=\s*["']([^"']*)["']/g)) {
    const value = match[1];
    if (!(value.startsWith('#') || /^data:image\/(?:gif|png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(value))) {
      warn(file, 'contains an external or unsupported href');
    }
  }
  for (const match of svg.matchAll(/<image\b[^>]*>/g)) {
    if (!/\bhref="data:image\/(?:gif|png|jpe?g|webp);base64,[A-Za-z0-9+/=]+"/.test(match[0])) {
      warn(file, 'contains <image> without embedded raster data');
    }
  }

  if (/animation-delay:\s*[\d.]+s/.test(svg)) {
    const delays = [...svg.matchAll(/animation-delay:([\d.]+)s/g)].map((m) => Number(m[1]));
    const max = Math.max(...delays);
    if (!(max >= 0 && max < 13.9)) warn(file, `animation delay out of range (${max}s)`);
  }
}

const files = (await readdir(cardsDir)).filter((name) => name.endsWith('.svg')).sort();
if (files.length === 0) errors.push('No SVG cards found in profile/cards.');
const svgSet = new Set(files);

for (const file of files) {
  const svg = await readFile(path.join(cardsDir, file), 'utf8');
  checkSvg(file, svg);
}

const readme = await readFile(path.join(ROOT_DIR, 'README.md'), 'utf8');
const referenced = new Set();

for (const match of readme.matchAll(/<img\b([^>]*)>/g)) {
  const attrs = match[1];
  const alt = attrs.match(/\balt="([^"]*)"/);
  if (!alt || !alt[1].trim()) errors.push(`README.md: <img> without alt text: ${match[0].slice(0, 80)}`);
  const src = attrs.match(/\bsrc="([^"]+)"/);
  if (!src) {
    errors.push('README.md: <img> without src');
    continue;
  }
  const full = path.join(ROOT_DIR, src[1]);
  try {
    await stat(full);
  } catch {
    errors.push(`README.md: image does not exist: ${src[1]}`);
  }
  const name = path.basename(src[1]);
  if (svgSet.has(name)) referenced.add(name);
  else errors.push(`README.md: unexpected local card: ${src[1]}`);
}
for (const match of readme.matchAll(/<source\b([^>]*)>/g)) {
  const srcset = match[1].match(/\bsrcset="([^"]+)"/);
  if (!srcset) errors.push('README.md: <source> without srcset');
  else {
    try {
      await stat(path.join(ROOT_DIR, srcset[1]));
      const name = path.basename(srcset[1]);
      if (svgSet.has(name)) referenced.add(name);
      else errors.push(`README.md: unexpected source card: ${srcset[1]}`);
    } catch {
      errors.push(`README.md: source does not exist: ${srcset[1]}`);
    }
  }
}
if (!/<picture>/.test(readme) || !/prefers-color-scheme: dark/.test(readme)) errors.push('README.md: missing <picture> dark-mode switching');
if (!/width="49%"/.test(readme)) errors.push('README.md: missing 49% paired layout');
if (!/width="23%"/.test(readme)) errors.push('README.md: missing 23% link buttons');
for (const file of files) {
  if (!referenced.has(file)) errors.push(`README.md: card not referenced: ${file}`);
}

try {
  const preview = await readFile(path.join(PROFILE_DIR, 'preview.html'), 'utf8');
  for (const match of preview.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) {
    const src = match[1];
    if (!src.startsWith('/profile/cards/')) errors.push(`profile/preview.html: unexpected image src: ${src}`);
    else if (!svgSet.has(path.basename(src))) errors.push(`profile/preview.html: missing card: ${src}`);
    else {
      try {
        await stat(path.join(ROOT_DIR, src));
      } catch {
        errors.push(`profile/preview.html: image does not exist: ${src}`);
      }
    }
  }
} catch {
  errors.push('profile/preview.html is missing');
}

if (errors.length) {
  console.error(`SVG validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}

console.log(`Validated ${files.length} self-contained SVG cards. README.md references all ${referenced.size} cards, every image has alt text, and profile/preview.html resolves every image.`);
