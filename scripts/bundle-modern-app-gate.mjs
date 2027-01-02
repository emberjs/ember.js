#!/usr/bin/env node
// scripts/bundle-modern-app-gate.mjs — CI verdict + job summary for
// `node scripts/bundle-modern-app.mjs … --boot --json <file>` runs.
//
//   node scripts/bundle-modern-app-gate.mjs <strict.json> [<loose.json> …]
//     [--budgets scripts/modern-app-budgets.json]
//
// bundle-modern-app.mjs reports boot-checks but exits 0 when a variant fails to
// boot. This gate fails unless every variant in every given file (the compat
// `gxt` app built from source included) was boot-checked and passed all of its
// checks, and no `--assert-native` or `--assert-no-runtime-compiler` run
// reported a violation. It prints the boot-JS bytes (raw / gzip / brotli,
// gxt runtime brotli) per variant, each gxt-native variant against the classic
// one of the same flavor, and appends the table to GITHUB_STEP_SUMMARY when set.
//
// With `--budgets <file>` it also fails when the boot JS of a variant the file
// names is larger, in brotli bytes, than the size recorded there by more than
// the file's headroom. The message says what to write into the file to accept
// the new size.
import { appendFileSync, readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const budgetsAt = argv.indexOf('--budgets');
const budgetsFile = budgetsAt >= 0 ? argv[budgetsAt + 1] : null;
const files = budgetsAt >= 0 ? argv.filter((_, i) => i !== budgetsAt && i !== budgetsAt + 1) : argv;
if (files.length === 0) {
  console.error(
    'usage: node scripts/bundle-modern-app-gate.mjs <bundle-modern-app --json file>… [--budgets <file>]'
  );
  process.exit(2);
}

const fmt = (n) => n.toLocaleString('en-US');
const results = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
const problems = [];
const rows = [
  '| variant | flavor | boot JS raw | gzip | brotli | gxt runtime br | vs classic (br) | boot-check |',
  '|---|---|---|---|---|---|---|---|',
];
for (const r of results) {
  const classic = results.find(
    (c) => c.flavor === r.flavor && c.variant.startsWith('classic') && c !== r
  );
  const delta =
    classic && !r.variant.startsWith('classic')
      ? `${r.total.br - classic.total.br >= 0 ? '+' : ''}${fmt(r.total.br - classic.total.br)} (${(((r.total.br - classic.total.br) / classic.total.br) * 100).toFixed(1)} %)`
      : '';
  const boot = r.boot ? `${r.boot.passed}/${r.boot.total}` : 'not run';
  rows.push(
    `| ${r.variant} | ${r.flavor} | ${fmt(r.total.raw)} | ${fmt(r.total.gz)} | ${fmt(r.total.br)} | ${fmt(r.gxt.br)} | ${delta} | ${boot} |`
  );
  if (!r.boot) problems.push(`${r.variant}: not boot-checked (run with --boot)`);
  else if (!r.boot.ok || r.boot.total === 0 || r.boot.passed !== r.boot.total) {
    problems.push(
      `${r.variant}: boot-check ${boot}; first failure ${JSON.stringify(r.boot.firstFailure)}; first page error ${r.boot.firstPageError}`
    );
  }
  for (const v of r.assertNative?.violations ?? []) {
    problems.push(`${r.variant}: --assert-native violation ${v.id} [${v.reason}]`);
  }
  for (const v of r.assertNoRuntimeCompiler?.violations ?? []) {
    problems.push(`${r.variant}: --assert-no-runtime-compiler violation ${v.id} [${v.reason}]`);
  }
}

// The size budget of the variants that the budgets file names.
const budgetLines = [];
if (budgetsFile !== null) {
  const budgets = JSON.parse(readFileSync(budgetsFile, 'utf8'));
  const headroom = budgets.headroomPercent / 100;
  for (const [variant, recorded] of Object.entries(budgets.brotli)) {
    const result = results.find((r) => r.variant === variant);
    if (!result) {
      problems.push(`${variant}: ${budgetsFile} records a size for it, and it was not built`);
      continue;
    }
    const measured = result.total.br;
    const limit = Math.floor(recorded * (1 + headroom));
    const change = `${measured - recorded >= 0 ? '+' : ''}${fmt(measured - recorded)}`;
    if (measured > limit) {
      problems.push(
        `${variant}: boot JS is ${fmt(measured)} B brotli, ${change} B over the recorded ${fmt(recorded)} B and over its limit of ${fmt(limit)} B (+${budgets.headroomPercent} %). If the growth is meant, set "${variant}": ${measured} in ${budgetsFile}`
      );
    }
    budgetLines.push(
      `${variant}: ${fmt(measured)} B brotli, recorded ${fmt(recorded)} B (${change}), limit ${fmt(limit)} B`
    );
  }
  budgetLines.push(
    `to record these sizes in ${budgetsFile}: "brotli": ${JSON.stringify(
      Object.fromEntries(
        Object.keys(budgets.brotli).map((variant) => [
          variant,
          results.find((r) => r.variant === variant)?.total.br ?? budgets.brotli[variant],
        ])
      )
    )}`
  );
}

// The browser of the boot-checks (boot-check.mjs: Chromium, or the one that
// GXT_BROWSER names), with its version.
const browsers = [...new Set(results.map((r) => r.boot?.browser).filter(Boolean))];
const inBrowser = browsers.length ? ` in ${browsers.join(', ')}` : '';
const verdict = problems.length
  ? [`FAIL${inBrowser}: ${problems.length} problem(s)`, ...problems.map((p) => `- ${p}`)]
  : [`OK: every variant boots with all checks passing${inBrowser}`];
console.log(
  [...rows, '', ...budgetLines, ...(budgetLines.length ? [''] : []), ...verdict].join('\n')
);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Modern app from dist: boot JS bytes and boot-checks\n\n${rows.join('\n')}\n\n${budgetLines.length ? `${budgetLines.map((line) => `- ${line}`).join('\n')}\n\n` : ''}${verdict.join('\n')}\n`
  );
}
process.exit(problems.length ? 1 : 0);
