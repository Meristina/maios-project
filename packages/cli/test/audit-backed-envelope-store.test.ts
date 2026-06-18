// EnvelopeStore-over-log tests — B0.4 SC-8, T-17 (no second persistence;
// load is replay) + the save-as-guard divergence test (D-7).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  JsonlAuditLog,
} from '../dist/adapters/jsonl-audit-log.js';
import {
  AuditBackedEnvelopeStore,
} from '../dist/adapters/audit-backed-envelope-store.js';
import {
  encode,
  makeEnvelopeId,
  makeValidator,
  makeTimestamp,
  makeDraftEnvelope,
  transition,
} from '@maios/core';
import type { AuditRecord } from '@maios/core';

const ID = makeEnvelopeId('env-store-1');
const FAMILY = 3;
const ACTOR = makeValidator('Rakib');
const TS = makeTimestamp(1_700_000_000_000);
const TS2 = makeTimestamp(1_700_000_001_000);

function genesis(): AuditRecord {
  return { kind: 'genesis', envelopeId: ID, family: FAMILY, actor: ACTOR, timestamp: TS };
}
function submit(): AuditRecord {
  return { kind: 'event', envelopeId: ID, event: { type: 'submit' }, actor: ACTOR, timestamp: TS2 };
}

function withTempDir(fn: (dir: string) => Promise<void> | void): () => Promise<void> {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'maios-store-'));
    try {
      await fn(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

// =========================================================================
// SC-8 (FR-5) — no independent persistence of envelope state; the
// EnvelopeStore load path is a replay over the log.
// =========================================================================

test('SC-8: load(id) replays the log and projects current state (no separate state store)', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  await log.append(encode(genesis()));
  await log.append(encode(submit()));

  const store = new AuditBackedEnvelopeStore(log, dir);
  const env = await store.load(ID);
  assert.ok(env !== null, 'load must return the projected envelope');
  assert.equal(env?.state, 'pending_review', 'load = replay = projection');
  assert.equal(env?.core.id, ID);
}));

test('SC-8: load on a non-existent log returns null (no envelope, no state store)', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  const store = new AuditBackedEnvelopeStore(log, dir);
  const env = await store.load(ID);
  assert.equal(env, null);
}));

test('SC-8 (grep): AuditBackedEnvelopeStore writes NOTHING on load — it only reads the log (no second persistence)', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  await log.append(encode(genesis()));

  const store = new AuditBackedEnvelopeStore(log, dir);
  // load must not create any new file beyond what the log already has.
  const before = readdirSync(dir).length;
  await store.load(ID);
  const after = readdirSync(dir).length;
  assert.equal(before, after, 'load wrote nothing');
}));

// =========================================================================
// D-7 / T-16: save is a CONSISTENCY GUARD — writes nothing, errors on
// divergence. The SOLE write path is AuditLog.append at the composition root.
// =========================================================================

test('D-7: save on an envelope matching the log projection succeeds and writes NOTHING', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  await log.append(encode(genesis()));
  await log.append(encode(submit()));

  const store = new AuditBackedEnvelopeStore(log, dir);
  const current = await store.load(ID);
  assert.ok(current !== null);
  if (!current) return;

  // save(env matching the projection) -> resolves, writes nothing.
  const before = readdirSync(dir).length;
  await store.save(current); // should not throw
  const after = readdirSync(dir).length;
  assert.equal(before, after, 'save wrote nothing (guard only)');
}));

test('D-7: save on a DIVERGENT envelope throws and writes nothing', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  await log.append(encode(genesis())); // log projects to draft
  // ...but caller tries to save a pending_review envelope (divergence).
  const divergent = transition(makeDraftEnvelope(ID, FAMILY), { type: 'submit' });
  assert.equal(divergent.ok, true);
  if (!divergent.ok) return;

  const store = new AuditBackedEnvelopeStore(log, dir);
  const before = readdirSync(dir).length;
  await assert.rejects(
    () => store.save(divergent.value),
    /divergence/,
    'save on a divergent envelope must throw'
  );
  const after = readdirSync(dir).length;
  assert.equal(before, after, 'divergent save wrote nothing');
}));

test('D-7: save on an envelope with NO log throws (no silent creation)', withTempDir(async (dir) => {
  const log = new JsonlAuditLog(dir);
  const store = new AuditBackedEnvelopeStore(log, dir);
  await assert.rejects(
    () => store.save(makeDraftEnvelope(ID, FAMILY)),
    /no log/,
    'save with no log must throw (use AuditLog.append to create)'
  );
}));

test('SC-8 (structural grep): no envelope-state store besides the log — AuditBackedEnvelopeStore imports no writeFile/writeFile-from-promises', () => {
  const src = readFileSync(new URL('../dist/adapters/audit-backed-envelope-store.js', import.meta.url), 'utf8');
  // The adapter must not persist snapshots; it only reads (readdirSync) and
  // delegates writes to AuditLog. Confirm no snapshot writeFile.
  assert.ok(!/writeFile/.test(src) || src.includes('AuditLog.append') === false, 'no direct snapshot write; writes go through AuditLog');
  // Actually: the store must not call writeFile at all for state.
  assert.ok(!src.match(/\bwriteFile\b/), 'no writeFile call in the store (no snapshot persistence)');
});
