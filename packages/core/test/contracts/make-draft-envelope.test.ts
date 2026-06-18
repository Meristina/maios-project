// makeDraftEnvelope — minimal unit test (B0.3 contract amendment).
// Asserts the initial-state constructor echoes its inputs and honors B0.3's
// readonly-types-only immutability convention (no Object.freeze — same as the
// brand factories). Uses the guarded factories (no `as`-forging — R-1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeDraftEnvelope,
  makeEnvelopeId,
} from '@maios/core';
import type { Family } from '@maios/core';

test('makeDraftEnvelope returns a draft envelope echoing the given id and family', () => {
  const id = makeEnvelopeId('env-1');
  const family: Family = 2;
  const env = makeDraftEnvelope(id, family);

  assert.equal(env.state, 'draft');
  assert.equal(env.core.id, id);
  assert.equal(env.core.family, family);
});

test('makeDraftEnvelope honors B0.3 readonly-types-only convention (no Object.freeze)', () => {
  // B0.3's brand factories and wasEverReleasedWithoutValidation rely on
  // readonly types, not Object.freeze (confirmed: no freeze in core
  // contracts). The draft constructor matches that convention: the type is
  // readonly, the object is not deeply frozen. This test pins the convention
  // so a later freeze-injection would be caught as a drift.
  const env = makeDraftEnvelope(makeEnvelopeId('env-2'), 1);
  assert.equal(Object.isFrozen(env), false, 'B0.3 convention: readonly types, no freeze');
  assert.equal(env.state, 'draft');
});

test('makeDraftEnvelope works for every Family literal 1..10', () => {
  const families: Family[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  for (const f of families) {
    const env = makeDraftEnvelope(makeEnvelopeId(`env-${f}`), f);
    assert.equal(env.state, 'draft');
    assert.equal(env.core.family, f);
  }
});
