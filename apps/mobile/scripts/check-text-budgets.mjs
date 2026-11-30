#!/usr/bin/env node
// Every string this app draws has to fit the container it is drawn in, and the only way to
// know is to measure it — `__tests__/text-fits.test.ts` is where that measurement lives. The
// rule has been written down since 2026-09-19 and has still been skipped, because nothing
// checked it. This does.
//
// It answers one question per string: is it accounted for? A string is accounted for when it
// appears in the budgets test, or when `__tests__/text-budgets.json` says it wraps freely and
// why. Everything else is reported, and the exit code is 1.
//
// Usage:
//   node scripts/check-text-budgets.mjs [file...]   # all of src/, or just these files
//   node scripts/check-text-budgets.mjs --baseline  # re-record the debt list

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';

const MOBILE = resolve(import.meta.dirname, '..');
const SRC = join(MOBILE, 'src');
const GENERATED = join(SRC, 'generated');
const BUDGETS_TEST = join(MOBILE, '__tests__', 'text-fits.test.ts');
const BUDGETS_JSON = join(MOBILE, '__tests__', 'text-budgets.json');

/**
 * Names whose value is drawn on screen, as a JSX prop or as a field in a plain object that
 * ends up as one. `accessibilityLabel` and `accessibilityHint` are deliberately absent: they
 * are spoken, and a spoken string has no width.
 */
const DRAWN_PROPS = new Set([
  'label',
  'title',
  'detail',
  'description',
  'message',
  'value',
  'supporting',
  'placeholder',
  'summary',
  'heading',
  'eyebrow',
]);

const sourceFile = (file) =>
  ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

/** A template literal reduced to what is constant about it: `Parcel ${} received`. */
const skeleton = (node) =>
  node.head.text +
  node.templateSpans.map((span) => '${}' + span.literal.text).join('');

const drawable = (text) => text.trim().length > 1 && /\p{L}/u.test(text.trim());

/**
 * A map whose values are shopper-facing wording — `statusNames`, `sizeNames`, `varianceNames`
 * in draft.ts. Their keys are backend enum values, so the drawn string is the value.
 */
const isLabelMap = (name) => /Names$/.test(name);

function drawnStrings(file) {
  const found = [];
  const sf = sourceFile(file);
  const at = (node) =>
    sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  const add = (text, node, template = false) => {
    if (drawable(text))
      found.push({ text: text.trim(), line: at(node), template });
  };
  const value = (expression) => {
    if (!expression) return;
    if (
      ts.isStringLiteral(expression) ||
      ts.isNoSubstitutionTemplateLiteral(expression)
    )
      add(expression.text, expression);
    else if (ts.isTemplateExpression(expression))
      add(skeleton(expression), expression, true);
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) add(node.text, node);
    if (
      ts.isJsxAttribute(node) &&
      node.name &&
      DRAWN_PROPS.has(node.name.getText(sf))
    ) {
      const init = node.initializer;
      value(init && ts.isJsxExpression(init) ? init.expression : init);
    }
    // A literal child: `<Text>{`Parcel ${n} received`}</Text>` is as drawn as plain JSX text.
    if (
      ts.isJsxExpression(node) &&
      node.parent &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    )
      value(node.expression);
    // `{ label: 'Take me there' }` reaches a button just as surely as a JSX prop does.
    if (
      ts.isPropertyAssignment(node) &&
      node.name &&
      DRAWN_PROPS.has(node.name.getText(sf).replace(/^['"]|['"]$/g, ''))
    )
      value(node.initializer);
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      isLabelMap(node.name.text) &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    )
      for (const property of node.initializer.properties)
        if (ts.isPropertyAssignment(property)) value(property.initializer);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** Every string literal the budgets test names, however it is nested in the tables. */
function budgetedStrings() {
  const covered = new Set();
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      covered.add(node.text.trim());
    ts.forEachChild(node, visit);
  };
  visit(sourceFile(BUDGETS_TEST));
  return covered;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A skeleton is covered when some budgeted string is an instance of it. */
const templateCovered = (shape, covered) => {
  const pattern = new RegExp(
    '^' + shape.split('${}').map(escape).join('.*') + '$',
  );
  for (const text of covered) if (pattern.test(text)) return true;
  return false;
};

function tsxFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (path !== GENERATED) out.push(...tsxFiles(path));
    } else if (/\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

const args = process.argv.slice(2);
const rewriteBaseline = args.includes('--baseline');
const targets = args
  .filter((arg) => !arg.startsWith('--'))
  .map((a) => resolve(a));
const files = (targets.length ? targets : tsxFiles(SRC)).filter(
  (file) => /\.tsx?$/.test(file) && !file.startsWith(GENERATED),
);

const declared = JSON.parse(readFileSync(BUDGETS_JSON, 'utf8'));
const exempt = new Set([
  ...declared.wraps.map((entry) => entry.text),
  ...declared.unbudgeted,
]);
const covered = budgetedStrings();

const missing = [];
for (const file of files)
  for (const found of drawnStrings(file)) {
    if (exempt.has(found.text)) continue;
    if (found.template) {
      if (templateCovered(found.text, covered)) continue;
    } else if (covered.has(found.text)) continue;
    missing.push({ ...found, file: relative(MOBILE, file) });
  }

if (rewriteBaseline) {
  const unbudgeted = [
    ...new Set([...declared.unbudgeted, ...missing.map((m) => m.text)]),
  ].sort();
  writeFileSync(
    BUDGETS_JSON,
    JSON.stringify({ ...declared, unbudgeted }, null, 2) + '\n',
  );
  console.log(
    `text-budgets: recorded ${unbudgeted.length} unbudgeted string(s).`,
  );
  process.exit(0);
}

if (!missing.length) {
  console.log(
    `text-budgets: ${files.length} file(s) clear. ${declared.unbudgeted.length} string(s) still carried as debt.`,
  );
  process.exit(0);
}

console.error(
  `text-budgets: ${missing.length} drawn string(s) with no width budget.\n` +
    `Measure each against the width its container actually leaves, add it to\n` +
    `__tests__/text-fits.test.ts, or record it in __tests__/text-budgets.json\n` +
    `under "wraps" with a reason if it is prose that may flow.\n`,
);
for (const entry of missing)
  console.error(`  ${entry.file}:${entry.line}  ${JSON.stringify(entry.text)}`);
process.exit(1);
