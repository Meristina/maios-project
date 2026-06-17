// Test fixtures for the lifecycle tests — valid envelopes minted via the
// guarded factories (NO `as`-forging of envelopes/evidence; R-1 discipline).
// Pure helpers, no I/O.

import {
  makeEnvelopeId,
  makeValidator,
  makeTimestamp,
} from '@maios/core';
import type {
  DraftEnvelope,
  PendingReviewEnvelope,
  ReleasedWithoutValidationEnvelope,
  ReviewReadyEnvelope,
  Family,
  DerogationTrace,
  HumanValidation,
  ReviewProvenance,
} from '@maios/core';

export const ID = makeEnvelopeId('env-1');
export const FAMILY: Family = 2;
export const VALIDATOR = makeValidator('Rakib');
export const OTHER_VALIDATOR = makeValidator('delegate');
export const TS = makeTimestamp(1_700_000_000_000);
export const TS2 = makeTimestamp(1_700_000_001_000);
export const REASON = 'urgent pre-meeting draft, case-by-case (Art. 4.3)';

export function draft(): DraftEnvelope {
  return { state: 'draft', core: { id: ID, family: FAMILY } };
}

export function pendingReview(): PendingReviewEnvelope {
  return { state: 'pending_review', core: { id: ID, family: FAMILY } };
}

export function derogationTrace(
  by = VALIDATOR,
  at = TS,
  reason = REASON
): DerogationTrace {
  return { __kind: 'released-without-validation', derogatedBy: by, derogatedAt: at, reason };
}

export function releasedWithoutValidation(
  trace: DerogationTrace = derogationTrace()
): ReleasedWithoutValidationEnvelope {
  return {
    state: 'released_without_validation',
    core: { id: ID, family: FAMILY },
    derogation: trace,
  };
}

export function humanValidation(
  by = VALIDATOR,
  at = TS2
): HumanValidation {
  return { __kind: 'human-validated', validatedBy: by, validatedAt: at };
}

export function cleanReviewReady(
  validation: HumanValidation = humanValidation()
): ReviewReadyEnvelope {
  const provenance: ReviewProvenance = { _kind: 'clean' };
  return {
    state: 'review_ready',
    core: { id: ID, family: FAMILY },
    validation,
    provenance,
  };
}

export function afterDerogationReviewReady(
  trace: DerogationTrace = derogationTrace(),
  validation: HumanValidation = humanValidation()
): ReviewReadyEnvelope {
  return {
    state: 'review_ready',
    core: { id: ID, family: FAMILY },
    validation,
    provenance: { _kind: 'after-derogation', derogation: trace },
  };
}
