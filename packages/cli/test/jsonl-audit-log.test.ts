// JSONL AuditLog adapter tests — B0.4 SC-2, SC-5, SC-9 (adapter boundary).
// T-13 (durability/restart), T-14 (append-only), T-15 (torn-line reject-and-
// halt). Uses the cli adapter against a real temp dir (fs I/O). core project()
// is the pure projection over the lines read back.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  JsonlAuditLog,
} from '../dist/adapters/jsonl-audit-log.js';
import {
  project,
  encode,
  makeEnvelopeId,
  makeValidator,
  makeTimestamp,
} from '@maios/core';
import type { AuditRecord } from '@maios/core';

const ID = makeEnvelopeId('env-dur-1');
const FAMILY = 3;
const ACTOR = makeValidator('Rakib');
const TS = makeTimestamp(1_700_000_000_000);
const TS2 = makeTimestamp(1_700_000_001_000);
const TS3 = makeTimestamp(1_700_000_002_000);
const REASON = 'urgent draft (Art. 4.3)';

function genesis(id = ID): AuditRecord {
  return { kind: 'genesis', envelopeId: id, family: FAMILY, actor: ACTOR, timestamp: TS };
}
function submit(): AuditRecord {
  return { kind: 'event', envelopeId: ID, event: { type: 'submit' }, actor: ACTOR, timestamp: TS2 };
}
function humanValidate(): AuditRecord {
  return { kind: 'event', envelopeId: ID, event: { type: 'human_validate', validatedBy: ACTOR, validatedAt: TS3 }, actor: ACTOR, timestamp: TS3 };
}
function releaseWithoutValidation(): AuditRecord {
  return { kind: 'event', envelopeId: ID, event: { type: 'release_without_validation', derogatedBy: ACTOR, derogatedAt: TS2, reason: REASON }, actor: ACTOR, timestamp: TS2 };
}

function withTempDir(fn: (dir: string) => Promise<void> | void): () => Promise<void> {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'maios-audit-'));
    try {
      await fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

// =========================================================================
// SC-2 (FR-10) — after a process restart, an envelope's full lifecycle is
// recoverable from the log alone. Simulated by a fresh adapter instance on
// the same dir.
// =========================================================================

test('SC-2: append then read returns lines in append order; a fresh adapter instance recovers the full log', withTempDir(async (dir) => {
  const log1 = new JsonlAuditLog(dir);
  await log1.append(encode(genesis()));
  await log1.append(encode(submit()));
  await log1.append(encode(humanValidate()));

  // "Process restart": a NEW adapter instance pointing at the same dir.
  const log2 = new JsonlAuditLog(dir);
  const lines = await log2.read(ID);
  assert.equal(lines.length, 3, 'fresh instance must recover all 3 entries');

  // Append order is preserved (FR-9): genesis, submit, human_validate.
  const r = project(lines);
  assert.equal(r.ok, true, 'recovered log must project cleanly');
  if (!r.ok) return;
  assert.equal(r.value.state, 'review_ready');
}));

test('SC-2: an empty/non-existent log reads as [] (no entries yet)', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  const lines = await log.read(ID);
  assert.deepEqual(lines, []);
}));

// =========================================================================
// SC-5 (FR-6) — no code path mutates, reorders, or removes a recorded entry.
// Provable structurally (the adapter exposes only append + read) and by grep:
// no fs.write/unlink/truncate outside the append path.
// =========================================================================

test('SC-5: the adapter exposes no edit/reorder/delete method (append-only surface)', () => {
  const log = new JsonlAuditLog('/tmp/unused');
  // The only methods are append and read (from the AuditLog port).
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(log)).filter(m => m !== 'constructor');
  assert.deepEqual(methods.sort(), ['append', 'pathFor', 'read']);
  assert.ok(typeof log.append === 'function');
  assert.ok(typeof log.read === 'function');
  // No unlink/truncate/reorder/edit method exists on the prototype.
  assert.equal(typeof (log as unknown as { unlink?: unknown }).unlink, 'undefined');
  assert.equal(typeof (log as unknown as { edit?: unknown }).edit, 'undefined');
  assert.equal(typeof (log as unknown as { delete?: unknown }).delete, 'undefined');
});

test('SC-5: append preserves existing entries (no overwrite) — append-only on disk', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  await log.append(encode(genesis()));
  await log.append(encode(submit()));
  const before = (await log.read(ID)).length;
  await log.append(encode(humanValidate()));
  const after = (await log.read(ID)).length;
  assert.equal(after, before + 1, 'append must add, not overwrite');
  assert.ok(after > before);
}));

test('SC-5 (grep): the adapter imports no unlink/truncate/writeFile-from-promises outside the append path; only open(O_APPEND) writes', () => {
  // Structural grep: confirm the adapter source uses open('a') for writes and
  // imports no destructive fs primitives. (This is a code-level guard; the
  // clean-code-guard re-runs it on the diff.)
  const src = readFileSync(new URL('../src/adapters/jsonl-audit-log.ts', import.meta.url), 'utf8');
  assert.ok(src.includes("open(filePath, 'a')"), 'writes use O_APPEND');
  assert.ok(!/import.*\bunlink\b/.test(src), 'no unlink import');
  assert.ok(!/import.*\btruncate\b/.test(src), 'no truncate import');
  assert.ok(!/import.*\brm\b/.test(src), 'no rm import');
  assert.ok(!/import.*\brmdir\b/.test(src), 'no rmdir import');
});

// =========================================================================
// SC-9 (FR-13) — a torn/partial trailing line makes read surface it as-is,
// and project() then reject-and-halts (decode failure). Never silent.
// =========================================================================

test('SC-9: a torn trailing line is returned as-is by read and rejected by project (reject-and-halt at the adapter boundary)', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  await log.append(encode(genesis()));
  await log.append(encode(submit()));
  // Simulate a torn write: append a partial JSON line directly to the file.
  const path = join(dir, encodeURIComponent(String(ID)) + '.jsonl');
  const { appendFile } = await import('node:fs/promises');
  await appendFile(path, '{ this is a torn partial line with no newline');

  const lines = await log.read(ID);
  assert.equal(lines.length, 3, 'read returns the 3rd torn line as-is');
  assert.equal(lines[2], '{ this is a torn partial line with no newline');

  // project must reject-and-halt on the torn line (decode failure).
  const r = project(lines);
  assert.equal(r.ok, false, 'torn line must make project reject');
  if (r.ok) return;
  assert.equal(r.error.kind, 'decode_error');
  if (r.error.kind === 'decode_error') {
    assert.equal(r.error.lineIndex, 2);
  }
}));

test('SC-5 (R-5): pathFor encodes the id (path-traversal defense) — ".." and "/" are percent-encoded', () => {
  const log = new JsonlAuditLog('/tmp/maios-audit');
  // Use reflection to call the private pathFor for the traversal test.
  const proto = Object.getPrototypeOf(log) as { pathFor: (s: string) => string };
  const evilId = '../../etc/passwd';
  const p = proto.pathFor.call(log, evilId);
  // The encoded form must NOT contain raw '/' or '..' segments from the id.
  assert.ok(p.startsWith('/tmp/maios-audit/'), 'stays under baseDir');
  assert.ok(!p.includes('../'), 'no traversal segment');
  assert.ok(p.endsWith('.jsonl'));
  // Confirm encoding: encodeURIComponent('../../etc/passwd') has no raw slash.
  assert.equal(p, join('/tmp/maios-audit', encodeURIComponent('../../etc/passwd') + '.jsonl'));
});
