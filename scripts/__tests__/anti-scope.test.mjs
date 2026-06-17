// Scanner teeth regression test (SC-3). Proves the anti-scope HARD gate
// actually bites: a forbidden import in a temp fixture must make the scanner
// exit non-zero, a clean fixture must exit 0, and an empty target must exit
// non-zero (self-guard). Lives in scripts/__tests__ (never scanned by the
// scanner, which targets packages/core/src).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCANNER = fileURLToPath(new URL('../check-anti-scope.mjs', import.meta.url));

function runScanner(target) {
  try {
    const out = execFileSync('node', [SCANNER, target], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status ?? 1, out: (err.stdout ?? '') + (err.stderr ?? '') };
  }
}

function withTempDir(fn) {
  return () => {
    const dir = mkdtempSync(join(tmpdir(), 'maios-anti-scope-'));
    try {
      fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

test('anti-scope scanner bites on a forbidden import (SC-3)', withTempDir((dir) => {
  writeFileSync(join(dir, 'bad.ts'), "import 'node:http';\n");
  const { code, out } = runScanner(dir);
  assert.notEqual(code, 0, 'scanner must exit non-zero on a forbidden import');
  assert.match(out, /forbidden network import/);
}));

test('anti-scope scanner exits 0 on a clean fixture (SC-3)', withTempDir((dir) => {
  writeFileSync(join(dir, 'ok.ts'), 'export const ok = 1;\n');
  const { code } = runScanner(dir);
  assert.equal(code, 0, 'scanner must pass a clean fixture');
}));

test('anti-scope scanner exits non-zero on an empty target (self-guard)', withTempDir((dir) => {
  const { code, out } = runScanner(dir);
  assert.notEqual(code, 0, 'scanner must fail on an empty target');
  assert.match(out, /self-guard/);
}));
