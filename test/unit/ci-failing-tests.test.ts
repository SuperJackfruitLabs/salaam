// scripts/ci-failing-tests.mjs: on the forge, which keeps no artifacts, a failed acceptance run
// names its failing tests in the log.
import { expect, test } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../../src/core/config.js';

interface Module {
  failuresIn: (
    report: unknown,
  ) => Array<{ file: string; name: string; status: string; first: string }>;
  report: (root: string) => string[];
}
const loaded: Module = await import(pathToFileURL(join(ROOT, 'scripts/ci-failing-tests.mjs')).href);
const { failuresIn, report } = loaded;

const vitestReport = {
  testResults: [
    {
      name: '/workspace/o/salaam/test/unit/a.test.ts',
      assertionResults: [
        { status: 'passed', fullName: 'fine', failureMessages: [] },
        {
          status: 'failed',
          fullName: 'breaks',
          failureMessages: ['Error: boom\n    at x (a.ts:1:1)'],
        },
      ],
    },
  ],
};

test('only the tests that did not pass, with the first line of their failure', () => {
  expect(failuresIn(vitestReport)).toEqual([
    {
      file: '/workspace/o/salaam/test/unit/a.test.ts',
      name: 'breaks',
      status: 'failed',
      first: 'Error: boom',
    },
  ]);
  expect(failuresIn({ evidence: 'not a vitest report' })).toEqual([]);
  expect(failuresIn(null)).toEqual([]);
});

test('reads the newest run directory and says so when nothing failed or nothing ran', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-failing-tests-'));
  try {
    expect(report(join(root, 'absent'))).toEqual([
      `no acceptance run under ${join(root, 'absent')}`,
    ]);
    const older = join(root, '2026-12-13T08-00-00.000Z-a');
    const newer = join(root, '2026-12-13T09-00-00.000Z-b');
    mkdirSync(older);
    mkdirSync(newer);
    writeFileSync(join(older, 'full-suite.json'), JSON.stringify(vitestReport));
    expect(report(root)).toEqual([`no failed test in the reports of ${newer}`]);
    writeFileSync(join(newer, 'full-suite.json'), JSON.stringify(vitestReport));
    writeFileSync(join(newer, 'manifest.json'), '{"not":"a report"}');
    writeFileSync(join(newer, 'broken.json'), '{');
    expect(report(root)).toEqual([
      'full-suite.json: failed test/unit/a.test.ts :: breaks',
      '    Error: boom',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
