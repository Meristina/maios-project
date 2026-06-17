// Lifecycle transition tests — B0.3 SC-2, SC-3, SC-4, SC-6.
// T-10 (allowed + illegal), T-11 (review_ready requires validator),
// T-13 (purity). Uses the guarded factories (no `as`-forging — R-1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  transition,
  wasEverReleasedWithoutValidation,
} from '@maios/core';
import type { DeliverableEnvelope, LifecycleError } from '@maios/core';
import {
  draft,
  pendingReview,
  releasedWithoutValidation,
  cleanReviewReady,
  afterDerogationReviewReady,
  derogationTrace,
  ID,
  FAMILY,
  VALIDATOR,
  OTHER_VALIDATOR,
  TS,
  TS2,
  REASON,
} from './fixtures.ts';

// =========================================================================
// SC-2 — every ALLOWED transition (FR-3's four rows) succeeds and updates
// state + metadata correctly.
// =========================================================================

test('SC-2: draft + submit -> pending_review', () => {
  const r = transition(draft(), { type: 'submit' });
  assert.equal(r.ok, true);
  if (!r.ok) return; // narrow
  assert.equal(r.value.state, 'pending_review');
  assert.equal(r.value.core.id, ID);
  assert.equal(r.value.core.family, FAMILY);
  // pending_review carries neither validation nor derogation
  assert.ok(!('validation' in r.value));
  assert.ok(!('derogation' in r.value));
});

test('SC-2: pending_review + human_validate -> review_ready (clean)', () => {
  const r = transition(pendingReview(), {
    type: 'human_validate',
    validatedBy: VALIDATOR,
    validatedAt: TS,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.state, 'review_ready');
  if (r.value.state !== 'review_ready') return;
  assert.equal(r.value.validation.validatedBy, VALIDATOR);
  assert.equal(r.value.validation.validatedAt, TS);
  assert.equal(r.value.provenance._kind, 'clean');
  assert.equal(wasEverReleasedWithoutValidation(r.value), false);
});

test('SC-2: draft + release_without_validation -> released_without_validation', () => {
  const r = transition(draft(), {
    type: 'release_without_validation',
    derogatedBy: VALIDATOR,
    derogatedAt: TS,
    reason: REASON,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.state, 'released_without_validation');
  if (r.value.state !== 'released_without_validation') return;
  assert.equal(r.value.derogation.derogatedBy, VALIDATOR);
  assert.equal(r.value.derogation.derogatedAt, TS);
  assert.equal(r.value.derogation.reason, REASON);
  assert.equal(r.value.derogation.__kind, 'released-without-validation');
  assert.equal(wasEverReleasedWithoutValidation(r.value), true);
});

test('SC-2: pending_review + release_without_validation -> released_without_validation', () => {
  const r = transition(pendingReview(), {
    type: 'release_without_validation',
    derogatedBy: OTHER_VALIDATOR,
    derogatedAt: TS2,
    reason: REASON,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.state, 'released_without_validation');
  if (r.value.state !== 'released_without_validation') return;
  assert.equal(r.value.derogation.derogatedBy, OTHER_VALIDATOR);
  assert.equal(r.value.derogation.derogatedAt, TS2);
});

test('SC-2: released_without_validation + human_validate -> review_ready (after-derogation)', () => {
  const trace = derogationTrace();
  const r = transition(releasedWithoutValidation(trace), {
    type: 'human_validate',
    validatedBy: VALIDATOR,
    validatedAt: TS2,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.value.state, 'review_ready');
  if (r.value.state !== 'review_ready') return;
  assert.equal(r.value.provenance._kind, 'after-derogation');
  if (r.value.provenance._kind === 'after-derogation') {
    assert.equal(r.value.provenance.derogation, trace); // same original trace object carried
  }
  assert.equal(wasEverReleasedWithoutValidation(r.value), true);
});

// =========================================================================
// SC-3 — a representative set of ILLEGAL pairs returns
// { ok:false, error.kind:'illegal_transition' } (typed value, never thrown).
// =========================================================================

function assertIllegal(
  env: DeliverableEnvelope,
  event: Parameters<typeof transition>[1],
  label: string,
): void {
  test(`SC-3: illegal ${label}`, () => {
    const r = transition(env, event);
    assert.equal(r.ok, false, `${label} must be rejected`);
    if (r.ok) return;
    const e: LifecycleError = r.error;
    assert.equal(e.kind, 'illegal_transition');
    if (e.kind === 'illegal_transition') {
      assert.equal(e.from, env.state);
      assert.equal(e.event, event.type);
    }
  });
}

assertIllegal(draft(), { type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS }, 'draft + human_validate');
assertIllegal(cleanReviewReady(), { type: 'submit' }, 'review_ready + submit');
assertIllegal(pendingReview(), { type: 'submit' }, 'pending_review + submit');
assertIllegal(cleanReviewReady(), {
  type: 'release_without_validation', derogatedBy: VALIDATOR, derogatedAt: TS, reason: REASON,
}, 'review_ready + release_without_validation');
assertIllegal(afterDerogationReviewReady(), {
  type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS2,
}, 'review_ready(after-derogation) + human_validate');
assertIllegal(releasedWithoutValidation(), { type: 'submit' }, 'released_without_validation + submit');
assertIllegal(releasedWithoutValidation(), {
  type: 'release_without_validation', derogatedBy: VALIDATOR, derogatedAt: TS, reason: REASON,
}, 'released_without_validation + release_without_validation');

// =========================================================================
// SC-4 — review_ready is unreachable without validatedBy + validatedAt
// (FR-4 / GR-1). The type leg (a review_ready literal without validation
// does not compile) is the structural guarantee, proven in T-2. This test is
// the BEHAVIORAL proof on the event-driven path: BOTH human_validate arms
// carry validatedBy + validatedAt from the event.
// =========================================================================

test('SC-4: pending_review + human_validate carries validatedBy + validatedAt from the event', () => {
  const r = transition(pendingReview(), {
    type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS,
  });
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'review_ready') { assert.fail('expected review_ready'); return; }
  assert.equal(r.value.validation.validatedBy, VALIDATOR);
  assert.equal(r.value.validation.validatedAt, TS);
});

test('SC-4: released_without_validation + human_validate carries validatedBy + validatedAt from the event', () => {
  const r = transition(releasedWithoutValidation(), {
    type: 'human_validate', validatedBy: OTHER_VALIDATOR, validatedAt: TS2,
  });
  assert.equal(r.ok, true);
  if (!r.ok || r.value.state !== 'review_ready') { assert.fail('expected review_ready'); return; }
  assert.equal(r.value.validation.validatedBy, OTHER_VALIDATOR);
  assert.equal(r.value.validation.validatedAt, TS2);
});

test('SC-4: no event type can produce review_ready without validation (event payload is the only source)', () => {
  // The only events that reach review_ready are human_validate (both arms);
  // submit and release_without_validation never produce review_ready. Since
  // validation is built from the event's validatedBy/validatedAt fields and
  // those are REQUIRED on human_validate, there is no path that omits them.
  // Enumerate the human_validate source states and confirm validation present.
  for (const env of [pendingReview(), releasedWithoutValidation()]) {
    const r = transition(env, { type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS });
    assert.equal(r.ok, true);
    if (!r.ok || r.value.state !== 'review_ready') { assert.fail('expected review_ready'); return; }
    assert.ok(r.value.validation.validatedBy.length > 0);
    assert.ok(typeof r.value.validation.validatedAt === 'number');
  }
});

// =========================================================================
// SC-6 — transition() is pure: input not mutated, new value returned, no
// external effect (no clock/I/O — reinforced by the scanner; time comes from
// the event payload).
// =========================================================================

test('SC-6: transition does not mutate the input envelope and returns a new value', () => {
  const input = draft();
  Object.freeze(input);
  Object.freeze(input.core);
  const r = transition(input, { type: 'submit' });
  assert.equal(r.ok, true);
  // input untouched (frozen object would throw on mutation)
  assert.equal(input.state, 'draft');
  assert.equal(input.core.id, ID);
  // a NEW value is returned (different reference)
  if (!r.ok) return;
  assert.notEqual(r.value, input);
  assert.equal(r.value.state, 'pending_review');
});

test('SC-6: transition is side-effect-free across all allowed arms (frozen inputs survive)', () => {
  const cases: Array<[DeliverableEnvelope, Parameters<typeof transition>[1]]> = [
    [draft(), { type: 'submit' }],
    [pendingReview(), { type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS }],
    [draft(), { type: 'release_without_validation', derogatedBy: VALIDATOR, derogatedAt: TS, reason: REASON }],
    [pendingReview(), { type: 'release_without_validation', derogatedBy: VALIDATOR, derogatedAt: TS, reason: REASON }],
    [releasedWithoutValidation(), { type: 'human_validate', validatedBy: VALIDATOR, validatedAt: TS2 }],
  ];
  for (const [env, ev] of cases) {
    Object.freeze(env);
    Object.freeze(env.core);
    if ('derogation' in env) Object.freeze(env.derogation);
    const before = JSON.stringify(env);
    const r = transition(env, ev);
    assert.equal(r.ok, true);
    assert.equal(JSON.stringify(env), before, 'input must be unchanged');
  }
});
