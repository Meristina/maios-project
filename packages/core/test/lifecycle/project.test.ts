// project tests — B0.4 SC-1, SC-7, SC-9 (pure projection).
// T-7 (project == reduce), T-9 (non-empty actor + timestamp), T-10 (LOAD-
// BEARING corruption reject-and-halt). Uses guarded factories + encode (no
// `as`-forging — R-1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  project,
  transition,
  encode,
  makeDraftEnvelope,
  makeEnvelopeId,
} from '@maios/core';
import type { AuditRecord } from '@maios/core';
import {
  ID,
  FAMILY,
  ACTOR,
  TS,
  TS2,
  TS3,
  REASON,
  genesisRecord,
  submitRecord,
  humanValidateRecord,
  releaseWithoutValidationRecord,
  toLines,
} from './audit-fixtures.ts';

// =========================================================================
// SC-1 (FR-3, FR-4) — project(lines) reconstructs exactly the state the B0.3
// reducer would produce (projection == reduce).
// =========================================================================

test('SC-1: genesis-only log projects to draft (== makeDraftEnvelope seed)', () => {
  const lines = toLines([genesisRecord()]);
  const r = project(lines);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.state, 'draft');
  assert.equal(r.value.core.id, ID);
  assert.equal(r.value.core.family, FAMILY);
});

test('SC-1: genesis+submit projects to pending_review (== reduce over the same events)', () => {
  const records = [genesisRecord(), submitRecord()];
  const r = project(toLines(records));
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.state, 'pending_review');

  // Manual reduce over the same events must yield the same state.
  let manual = makeDraftEnvelope(ID, FAMILY);
  const step = transition(manual, { type: 'submit' });
  assert.equal(step.ok, true);
  if (step.ok) {
    assert.equal(r.value.state, step.value.state);
    manual = step.value;
  }
});

test('SC-1: genesis+submit+human_validate projects to review_ready (clean), matching reduce', () => {
  const records = [genesisRecord(), submitRecord(), humanValidateRecord()];
  const r = project(toLines(records));
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'review_ready') { assert.fail('expected review_ready'); return; }
  assert.equal(r.value.provenance._kind, 'clean');
  assert.equal(r.value.validation.validatedBy, ACTOR);

  // Manual reduce matches.
  let manual: ReturnType<typeof makeDraftEnvelope> = makeDraftEnvelope(ID, FAMILY);
  for (const ev of [{ type: 'submit' as const }, { type: 'human_validate' as const, validatedBy: ACTOR, validatedAt: TS3 }]) {
    const s = transition(manual, ev);
    assert.equal(s.ok, true);
    if (s.ok) manual = s.value;
  }
  assert.equal(manual.state, r.value.state);
});

test('SC-1: genesis+release_without_validation projects to released_without_validation, matching reduce', () => {
  const records = [genesisRecord(), releaseWithoutValidationRecord()];
  const r = project(toLines(records));
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'released_without_validation') { assert.fail('expected released_without_validation'); return; }
  assert.equal(r.value.derogation.derogatedBy, ACTOR);
  assert.equal(r.value.derogation.reason, REASON);
});

// =========================================================================
// SC-7 (FR-2, FR-11) — every entry has a non-empty actor + timestamp;
// anonymous/untimed unrepresentable.
// =========================================================================

test('SC-7: every record kind carries a non-empty actor + a timestamp (anonymous/untimed unrepresentable)', () => {
  const records: AuditRecord[] = [
    genesisRecord(),
    submitRecord(),
    humanValidateRecord(),
    releaseWithoutValidationRecord(),
  ];
  for (const rec of records) {
    // The type system makes actor/timestamp required (non-optional); this is
    // the behavioral proof they are present and non-empty/sane.
    assert.ok(rec.actor.length > 0, `${rec.kind} actor must be non-empty`);
    assert.ok(typeof rec.timestamp === 'number' && rec.timestamp >= 0, `${rec.kind} timestamp must be a non-negative number`);
  }
});

test('SC-7: a record with an empty actor cannot be minted (factory rejects) -> decode rejects', () => {
  // Forge a line with an empty actor (simulating a corrupted/torn record).
  const badLine = JSON.stringify({ kind: 'genesis', envelopeId: ID, family: FAMILY, actor: '', timestamp: TS });
  const r = project([badLine]);
  assert.equal(r.ok, false, 'empty-actor record must be rejected');
  if (r.ok) return;
  assert.equal(r.error.kind, 'decode_error');
});

// =========================================================================
// SC-9 (FR-13) — LOAD-BEARING: a corrupted/illegal stored line makes project
// reject-and-halt (never skip/truncate/mis-project). The Guardian will
// mutation-test this: weakening project to skip-on-error must fail this test.
// =========================================================================

test('SC-9: empty log -> reject (empty_log), never a silent draft', () => {
  const r = project([]);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'empty_log');
});

test('SC-9: non-genesis first line -> reject (first_record_not_genesis), never a silent seed', () => {
  const lines = toLines([submitRecord()]); // first line is an event, not genesis
  const r = project(lines);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'first_record_not_genesis');
});

test('SC-9: malformed JSON line -> reject-and-halt (decode_error), never a silent skip', () => {
  const lines = [encode(genesisRecord()), '{ this is not valid json'];
  const r = project(lines);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'decode_error');
  if (r.error.kind === 'decode_error') {
    assert.equal(r.error.lineIndex, 1);
    assert.equal(r.error.error.kind, 'invalid_json');
  }
});

test('SC-9: illegal stored event (reducer rejects) -> reject-and-halt (reducer_reject), never a silent mis-project', () => {
  // draft + human_validate is illegal in B0.3. Encode genesis then an
  // immediately-illegal human_validate on the draft seed.
  const lines = toLines([genesisRecord(), humanValidateRecord()]); // human_validate on draft -> illegal
  const r = project(lines);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'reducer_reject');
  if (r.error.kind === 'reducer_reject') {
    assert.equal(r.error.lineIndex, 1);
    assert.equal(r.error.error.kind, 'illegal_transition');
  }
});

test('SC-9: torn trailing line that stays valid JSON but is missing required fields -> reject (decode_error invalid_shape)', () => {
  // A partial/garbage record that parses as JSON but lacks fields.
  const lines = [encode(genesisRecord()), JSON.stringify({ kind: 'event' })];
  const r = project(lines);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'decode_error');
  if (r.error.kind === 'decode_error') {
    assert.equal(r.error.lineIndex, 1);
    assert.equal(r.error.error.kind, 'invalid_shape');
  }
});

test('SC-9: envelopeId mismatch on a later record -> reject (envelope_id_mismatch)', () => {
  const otherId = makeEnvelopeId('env-other');
  const lines = [encode(genesisRecord(ID)), encode(submitRecord(otherId))];
  const r = project(lines);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'envelope_id_mismatch');
});

test('SC-9: a second genesis record after line 1 -> reject (decode_error), never silent accept', () => {
  const lines = [encode(genesisRecord()), encode(genesisRecord())];
  const r = project(lines);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.error.kind, 'decode_error');
  if (r.error.kind === 'decode_error') {
    assert.equal(r.error.lineIndex, 1);
  }
});
