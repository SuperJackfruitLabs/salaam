#!/usr/bin/env node
// The failing tests of the newest acceptance run, printed to the log.
//
//   node scripts/ci-failing-tests.mjs [evidence-root]
//
// The forge keeps no artifacts, so a failed acceptance run there would otherwise say only
// "full-suite failed; inspect <a file nobody can open>". This reads every vitest JSON report in the
// newest run directory under .state/evidence/acceptance/ and prints each failed or skipped test
// with the first line of its failure. A diagnostic only: it always exits 0.
//
// Only node: imports, so it runs without an install.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_LINES = 200;

/** Every test in one vitest JSON report that did not pass, with the first line of its failure. */
export function failuresIn(vitest) {
  if (typeof vitest !== 'object' || vitest === null || !Array.isArray(vitest.testResults))
    return [];
  const out = [];
  for (const file of vitest.testResults) {
    for (const test of file.assertionResults ?? []) {
      if (test.status === 'passed') continue;
      const first = String(test.failureMessages?.[0] ?? '').split('\n')[0] ?? '';
      out.push({
        file: String(file.name ?? ''),
        name: String(test.fullName ?? test.title ?? ''),
        status: String(test.status),
        first,
      });
    }
  }
  return out;
}

/** The newest run directory under the evidence root (the names are ISO timestamps), or null. */
export function newestRun(root) {
  if (!existsSync(root)) return null;
  const dirs = readdirSync(root)
    .map((name) => join(root, name))
    .filter((p) => statSync(p).isDirectory())
    .toSorted();
  return dirs.at(-1) ?? null;
}

/** The lines to print for the newest run under the evidence root. */
export function report(root) {
  const run = newestRun(root);
  if (!run) return [`no acceptance run under ${root}`];
  const lines = [];
  for (const name of readdirSync(run)
    .filter((n) => n.endsWith('.json'))
    .toSorted()) {
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(join(run, name), 'utf8'));
    } catch {
      continue;
    }
    for (const f of failuresIn(parsed))
      lines.push(
        `${name}: ${f.status} ${f.file.replace(/^.*?\/(test|scripts)\//, '$1/')} :: ${f.name}`,
        `    ${f.first}`,
      );
  }
  if (lines.length === 0) return [`no failed test in the reports of ${run}`];
  return lines.length > MAX_LINES
    ? [...lines.slice(0, MAX_LINES), `… ${lines.length - MAX_LINES} more lines`]
    : lines;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const line of report(process.argv[2] ?? '.state/evidence/acceptance'))
    process.stdout.write(line + '\n');
}
