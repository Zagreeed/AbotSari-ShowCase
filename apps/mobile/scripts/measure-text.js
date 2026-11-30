// Measures how wide a string actually renders in Plus Jakarta Sans, by reading the
// advance widths out of the TTFs the app ships. Layout budgets in this codebase are
// tight enough that "does this fit on one line?" has to be measured, not guessed.
const { readFileSync } = require('node:fs');
const { resolve: resolvePath } = require('node:path');
const tokens = require('../src/theme/tokens.json');

const FONT_DIR = resolvePath(
  __dirname,
  '..',
  'node_modules',
  '@expo-google-fonts',
  'plus-jakarta-sans',
);
const FILES = {
  400: '400Regular/PlusJakartaSans_400Regular.ttf',
  500: '500Medium/PlusJakartaSans_500Medium.ttf',
  600: '600SemiBold/PlusJakartaSans_600SemiBold.ttf',
  700: '700Bold/PlusJakartaSans_700Bold.ttf',
  800: '800ExtraBold/PlusJakartaSans_800ExtraBold.ttf',
};

/** Reads the three tables needed for advance widths: head, hhea/hmtx, cmap format 4. */
function readFont(file) {
  const buf = readFileSync(resolvePath(FONT_DIR, file));
  const tables = {};
  for (let i = 0; i < buf.readUInt16BE(4); i += 1) {
    const at = 12 + i * 16;
    tables[buf.toString('ascii', at, at + 4)] = buf.readUInt32BE(at + 8);
  }
  const unitsPerEm = buf.readUInt16BE(tables.head + 18);
  const metrics = buf.readUInt16BE(tables.hhea + 34);
  const advances = [];
  for (let i = 0; i < metrics; i += 1)
    advances.push(buf.readUInt16BE(tables.hmtx + i * 4));

  let subtable = null;
  for (let i = 0; i < buf.readUInt16BE(tables.cmap + 2); i += 1) {
    const at = tables.cmap + 4 + i * 8;
    const platform = buf.readUInt16BE(at);
    const encoding = buf.readUInt16BE(at + 2);
    if (
      (platform === 3 && (encoding === 1 || encoding === 10)) ||
      platform === 0
    )
      subtable = tables.cmap + buf.readUInt32BE(at + 4);
  }
  const segments = buf.readUInt16BE(subtable + 6);
  const ends = subtable + 14;
  const starts = ends + segments + 2;
  const deltas = starts + segments;
  const ranges = deltas + segments;
  const glyphs = new Map();
  for (let s = 0; s < segments / 2; s += 1) {
    const end = buf.readUInt16BE(ends + s * 2);
    const start = buf.readUInt16BE(starts + s * 2);
    const delta = buf.readInt16BE(deltas + s * 2);
    const rangeOffset = buf.readUInt16BE(ranges + s * 2);
    for (let code = start; code <= end && code !== 0xffff; code += 1) {
      let glyph;
      if (rangeOffset === 0) glyph = (code + delta) & 0xffff;
      else {
        const at = ranges + s * 2 + rangeOffset + (code - start) * 2;
        if (at + 1 >= buf.length) continue;
        glyph = buf.readUInt16BE(at);
        if (glyph) glyph = (glyph + delta) & 0xffff;
      }
      if (glyph) glyphs.set(code, glyph);
    }
  }
  return { unitsPerEm, advances, glyphs, metrics };
}

const loaded = new Map();
const font = (weight) => {
  if (!loaded.has(weight)) loaded.set(weight, readFont(FILES[weight]));
  return loaded.get(weight);
};

/** Rendered width of `text` in points. */
function measure(text, size, weight) {
  const { unitsPerEm, advances, glyphs, metrics } = font(weight);
  let total = 0;
  for (const character of text) {
    const glyph = glyphs.get(character.codePointAt(0));
    total +=
      glyph == null
        ? advances[0]
        : advances[glyph < metrics ? glyph : metrics - 1];
  }
  return (total / unitsPerEm) * size;
}

/**
 * Lines `text` needs inside `budget` points. Breaks after spaces and hyphens, which is
 * where UAX#14 lets React Native break; a word wider than the budget still counts as one
 * line here, but on device it breaks mid-word — so treat any such result as a failure.
 */
function linesIn(text, size, weight, budget) {
  let lines = 1;
  let used = 0;
  for (const chunk of text.split(/(?<=[\s–-])/)) {
    const width = measure(chunk, size, weight);
    const trimmed = measure(chunk.replace(/\s+$/, ''), size, weight);
    if (used > 0 && used + trimmed > budget) {
      lines += 1;
      used = width;
    } else used += width;
  }
  return lines;
}

/**
 * The widest run `linesIn` cannot break, using its own break rule. React Native does not
 * spare a word that is wider than its column: it breaks it mid-word, which is why this is
 * checked separately from how many lines a string takes.
 */
function longestWord(text, size, weight) {
  let widest = 0;
  for (const chunk of text.split(/(?<=[\s–-])/)) {
    const width = measure(chunk.replace(/\s+$/, ''), size, weight);
    if (width > widest) widest = width;
  }
  return widest;
}

// Tailwind class stem -> tokens.json type role, taken from the config that generates the
// classes rather than copied beside it.
const { typeRoles: CLASS_ROLES } = require('../tailwind.config.js');
const FAMILY_WEIGHTS = {
  'font-jakarta': 400,
  'font-jakarta-medium': 500,
  'font-jakarta-semibold': 600,
  'font-jakarta-bold': 700,
  'font-jakarta-extrabold': 800,
};
const TOKEN_WEIGHTS = {
  PlusJakartaSans_400Regular: 400,
  PlusJakartaSans_500Medium: 500,
  PlusJakartaSans_600SemiBold: 600,
  PlusJakartaSans_700Bold: 700,
  PlusJakartaSans_800ExtraBold: 800,
};

// Role -> [size, weight], read from type.* in src/theme/tokens.json so the two cannot drift.
/** @param {keyof typeof tokens.type} role @returns {[number, number]} */
const token = (role) => [
  tokens.type[role].fontSize,
  TOKEN_WEIGHTS[tokens.type[role].fontFamily],
];
const roles = {
  display: token('display'),
  screenTitle: token('screenTitle'),
  authTitle: token('authTitle'),
  sectionTitle: token('sectionTitle'),
  bodyShopper: token('bodyShopper'),
  bodyOwner: token('bodyOwner'),
  label: token('labelButton'),
  caption: token('caption'),
  metadata: token('metadata'),
  verificationCode: token('verificationCode'),
  moneyTabular: token('moneyTabular'),
  tallyCount: token('tallyCount'),
};

/**
 * What a class string actually renders at, as [size, weight].
 *
 * `type-*` carries its family with it; `text-*` carries only the size, so a `font-jakarta-*`
 * beside it changes the weight without changing the token. Measuring the token alone reads a
 * SemiBold value as Regular and under-measures it, so the classes are resolved rather than
 * looked up by role name.
 */
function resolve(className) {
  const classes = String(className).split(/\s+/).filter(Boolean);
  let size = null;
  let weight = null;
  for (const name of classes) {
    if (name in FAMILY_WEIGHTS) weight = FAMILY_WEIGHTS[name];
    const stem = name.startsWith('type-')
      ? name.slice(5)
      : name.startsWith('text-')
        ? name.slice(5)
        : null;
    if (stem && stem in CLASS_ROLES) {
      const role = tokens.type[CLASS_ROLES[stem]];
      size = role.fontSize;
      // `type-*` sets the family too, so it also decides the weight unless a font class
      // appears after it — which is why this is not overwritten when one already did.
      if (name.startsWith('type-'))
        weight = TOKEN_WEIGHTS[role.fontFamily] ?? weight;
      else if (weight === null) weight = TOKEN_WEIGHTS[role.fontFamily] ?? null;
    }
  }
  if (size === null || weight === null)
    throw new Error(`No type role in ${JSON.stringify(className)}`);
  return [size, weight];
}

module.exports = { measure, linesIn, longestWord, resolve, roles };
