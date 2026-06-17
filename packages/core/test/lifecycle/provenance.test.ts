// Provenance + monotonicity test — B0.3 SC-5 / GR-3.
// T-12: LOAD-BEARING for GR-3 (plan §9 R-3). The type system cannot force
// carry-forward CORRECTNESS (a reducer arm that wrote { _kind:'clean' } would
// typecheck). This test is what guarantees it behaviorally. It MUST assert
// BOTH:
//   (a) correctness, not just presence — released_without_validation then
//       human_validate yields review_ready with provenance._kind
//       'after-derogation' (NEVER 'clean'), carrying the ORIGINAL
//       DerogationTrace (same derogatedBy/derogatedAt/reason), and
//       wasEverReleasedWithoutValidation === true.
//   (b) monotonicity / no-clear — review_ready has NO outgoing transition, so
//       EVERY LifecycleEvent applied to the derogated-then-validated
//       review_ready returns illegal_transition; there is no path that
//       removes or rewrites provenance.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  transition,
  wasEverReleasedWithoutValidation,
} from '@maios/core';
import type { LifecycleEvent, LifecycleError } from '@maios/core';
import {
  releasedWithoutValidation,
  derogationTrace,
  VALIDATOR,
  OTHER_VALIDATOR,
  TS,
  TS2,
  REASON,
} from './fixtures.ts';

// --- (a) carry-forward correctness -------------------------------------------------

test('SC-5(a): released_without_validation -> human_validate yields review_ready with after-derogation provenance carrying the ORIGINAL trace', () => {
  const original = derogationTrace(VALIDATOR, TS, REASON);
  const released = releasedWithoutValidation(original);

  const r = transition(released, {
    type: 'human_validate',
    validatedBy: OTHER_VALIDATOR,
    validatedAt: TS2,
  });

  assert.equal(r.ok, true, 'human_validate on released_without_validation must succeed');
  if (!r.ok) return;
  assert.equal(r.value.state, 'review_ready', 'must reach review_ready');
  if (r.value.state !== 'review_ready') return;

  // The provenance MUST be 'after-derogation' and NEVER 'clean'. A reducer
  // arm that wrote { _kind: 'clean' } would typecheck but fail this assert.
  assert.equal(
    r.value.provenance._kind,
    'after-derogation',
    'provenance MUST be after-derogation, NEVER clean (GR-3 carry-forward correctness)'
  );
  assert.notEqual(r.value.provenance._kind, 'clean');

  // The carried trace is the ORIGINAL DerogationTrace — same evidence, not a
  // fresh/blank one. Field-by-field equality (not reference identity, in case
  // the reducer copies).
  if (r.value.provenance._kind === 'after-derogation') {
    const carried = r.value.provenance.derogation;
    assert.equal(carried.__kind, 'released-without-validation');
    assert.equal(carried.derogatedBy, original.derogatedBy, 'derogatedBy must match the original trace');
    assert.equal(carried.derogatedAt, original.derogatedAt, 'derogatedAt must match the original trace');
    assert.equal(carried.reason, original.reason, 'reason must match the original trace');
  }

  // The validation is the NEW human validation (distinct from the derogation).
  assert.equal(r.value.validation.validatedBy, OTHER_VALIDATOR);
  assert.equal(r.value.validation.validatedAt, TS2);

  // FR-5 derived predicate: was ever released without validation === true.
  assert.equal(
    wasEverReleasedWithoutValidation(r.value),
    true,
    'wasEverReleasedWithoutValidation must be true after the derogation path'
  );
});

test('SC-5(a): contrast — pending_review -> human_validate yields clean provenance (never after-derogation)', () => {
  // This anchors that 'after-derogation' is specific to the derogation path,
  // not produced on the clean path. (Companion to the correctness test above.)
  const r = transition(
    { state: 'pending_review', core: { id: releasedWithoutValidation().core.id, family: 2 } },
    { type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS2 }
  );
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'review_ready') return;
  assert.equal(r.value.provenance._kind, 'clean');
  assert.equal(wasEverReleasedWithoutValidation(r.value), false);
});

// --- (b) monotonicity / no-clear ---------------------------------------------------

test('SC-5(b): the derogated-then-validated review_ready has NO outgoing transition — EVERY event type returns illegal_transition (trace cannot be cleared/reset)', () => {
  // Build the derogated-then-validated review_ready via the reducer (the
  // legal path), then attempt every LifecycleEvent against it.
  const released = releasedWithoutValidation();
  const validated = transition(released, {
    type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS2,
  });
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  assert.equal(validated.value.state, 'review_ready');
  if (validated.value.state !== 'review_ready') return;
  assert.equal(validated.value.provenance._kind, 'after-derogation');

  // Enumerate ALL event types. review_ready has no outgoing edges, so each
  // must be rejected with illegal_transition — there is no path that removes
  // or rewrites provenance (GR-3 monotonicity).
  const allEvents: Array<{ event: LifecycleEvent; label: string }> = [
    { event: { type: 'submit' }, label: 'submit' },
    {
      event: { type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS2 },
      label: 'human_validate',
    },
    {
      event: {
        type: 'release_without_validation',
        derogatedBy: VALIDATOR,
        derogatedAt: TS,
        reason: REASON,
      },
      label: 'release_without_validation',
    },
  ];

  for (const { event, label } of allEvents) {
    const r = transition(validated.value, event);
    assert.equal(r.ok, false, `review_ready + ${label} must be illegal (no outgoing edge)`);
    if (r.ok) continue;
    const e: LifecycleError = r.error;
    assert.equal(e.kind, 'illegal_transition', `review_ready + ${label} must be illegal_transition`);
    if (e.kind === 'illegal_transition') {
      assert.equal(e.from, 'review_ready');
      assert.equal(e.event, event.type);
    }
  }

  // The provenance is unchanged after the rejected transitions: still
  // after-derogation, still carrying the original trace.
  assert.equal(validated.value.provenance._kind, 'after-derogation');
  if (validated.value.provenance._kind === 'after-derogation') {
    const carried = validated.value.provenance.derogation;
    assert.equal(carried.derogatedBy, released.derogation.derogatedBy);
    assert.equal(carried.derogatedAt, released.derogation.derogatedAt);
    assert.equal(carried.reason, released.derogation.reason);
  }
  assert.equal(wasEverReleasedWithoutValidation(validated.value), true);
});
