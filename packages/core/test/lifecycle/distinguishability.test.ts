// Distinguishability + trace-survival tests — B0.4 SC-3, SC-4 (FR-7, FR-8).
// T-8. Proves a validation entry and a derogation entry are distinguishable
// from the log alone, and that a derogation entry remains present and
// identifiable after a later validation entry is appended.
//
// "From the log alone" = by inspecting the decoded AuditRecords (the lines),
// WITHOUT running the full projection. This is the registry-level Art. 4
// guarantee: an auditor reading the raw log can tell a derogation from a
// validation, and the derogation is still there after a later validation.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  project,
  decode,
  encode,
  wasEverReleasedWithoutValidation,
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
// SC-3 (FR-7) — a validation entry and a derogation entry are distinguishable
// from the log alone.
// =========================================================================

test('SC-3: a human_validate event record and a release_without_validation event record carry distinct event types (distinguishable from the log alone)', () => {
  const validationRec = humanValidateRecord();
  const derogationRec = releaseWithoutValidationRecord();

  // Decode each from its encoded line and assert the event types differ.
  const dv = decode(encode(validationRec));
  const dd = decode(encode(derogationRec));
  assert.equal(dv.ok, true);
  assert.equal(dd.ok, true);
  if (!dv.ok || !dd.ok) return;
  assert.equal(dv.value.kind, 'event');
  assert.equal(dd.value.kind, 'event');
  if (dv.value.kind !== 'event' || dd.value.kind !== 'event') return;
  assert.equal(dv.value.event.type, 'human_validate');
  assert.equal(dd.value.event.type, 'release_without_validation');
  assert.notEqual(dv.value.event.type, dd.value.event.type);
});

test('SC-3: a derogation record carries a reason + derogatedBy; a validation record carries validatedBy (structural distinction)', () => {
  const validationRec = humanValidateRecord();
  const derogationRec = releaseWithoutValidationRecord();
  assert.equal(derogationRec.kind, 'event');
  assert.equal(validationRec.kind, 'event');
  if (derogationRec.kind !== 'event' || validationRec.kind !== 'event') return;
  assert.equal(derogationRec.event.type, 'release_without_validation');
  assert.equal(validationRec.event.type, 'human_validate');
  // The derogation carries a reason; the validation does not.
  if (derogationRec.event.type === 'release_without_validation') {
    assert.equal(derogationRec.event.reason, REASON);
    assert.equal(derogationRec.event.derogatedBy, ACTOR);
  }
  if (validationRec.event.type === 'human_validate') {
    assert.equal(validationRec.event.validatedBy, ACTOR);
  }
});

// =========================================================================
// SC-4 (FR-8) — after a validation event following a derogation, the
// derogation entry is still present and identifiable.
// =========================================================================

test('SC-4: derogation -> human_validate: the derogation entry remains in the log and is identifiable after the validation is appended', () => {
  // Build the derogation-then-validation lifecycle.
  const records: AuditRecord[] = [
    genesisRecord(),
    releaseWithoutValidationRecord(ID, ACTOR, TS2),  // derogation
    humanValidateRecord(ID, ACTOR, TS3),             // later validation
  ];
  const lines = toLines(records);

  // From the log alone: the derogation entry (line 2, index 1) is still
  // present and decodes as a release_without_validation event.
  const d = decode(lines[1]);
  assert.equal(d.ok, true);
  if (!d.ok) return;
  assert.equal(d.value.kind, 'event');
  if (d.value.kind === 'event') {
    assert.equal(d.value.event.type, 'release_without_validation');
  }

  // The validation entry (line 3, index 2) is also present and distinct.
  const v = decode(lines[2]);
  assert.equal(v.ok, true);
  if (!v.ok) return;
  if (v.value.kind === 'event') {
    assert.equal(v.value.event.type, 'human_validate');
  }
});

test('SC-4: projecting the derogation-then-validation log yields review_ready with after-derogation provenance (the trace survives at the projection level too)', () => {
  const records: AuditRecord[] = [
    genesisRecord(),
    releaseWithoutValidationRecord(ID, ACTOR, TS2),
    humanValidateRecord(ID, ACTOR, TS3),
  ];
  const r = project(toLines(records));
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'review_ready') { assert.fail('expected review_ready'); return; }
  // The B0.3 reducer's after-derogation provenance proves the trace survived
  // the later validation (GR-3 carry-forward, exercised end-to-end via the log).
  assert.equal(r.value.provenance._kind, 'after-derogation');
  if (r.value.provenance._kind === 'after-derogation') {
    assert.equal(r.value.provenance.derogation.derogatedBy, ACTOR);
    assert.equal(r.value.provenance.derogation.reason, REASON);
  }
  assert.equal(wasEverReleasedWithoutValidation(r.value), true);
});

test('SC-4: contrast — a clean validation path (no prior derogation) has no derogation entry in the log', () => {
  const records: AuditRecord[] = [
    genesisRecord(),
    submitRecord(),
    humanValidateRecord(ID, ACTOR, TS3),
  ];
  const lines = toLines(records);
  // No line decodes as a release_without_validation event.
  for (const line of lines) {
    const d = decode(line);
    if (!d.ok) continue;
    if (d.value.kind === 'event') {
      assert.notEqual(d.value.event.type, 'release_without_validation', 'clean path must have no derogation entry');
    }
  }
  // Projection yields clean provenance.
  const r = project(lines);
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'review_ready') return;
  assert.equal(r.value.provenance._kind, 'clean');
  assert.equal(wasEverReleasedWithoutValidation(r.value), false);
});
