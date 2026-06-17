// State-indexed wrapper helpers (B0.3, graft #2).
// FR-3 (ergonomics), US-4. Thin helpers that DELEGATE to the single
// transition() reducer but constrain their INPUT argument types so B1 gets
// compile-time rejection at statically-typed call sites (e.g. submit() on a
// review_ready envelope does not typecheck). The reducer remains the single
// source of truth; these helpers add NO rules of their own.
//
// Return type: the helpers return the SAME broad Result<DeliverableEnvelope,
// LifecycleError> the reducer returns — no `as`-narrowing, in keeping with
// the no-cast convention (R-1). Callers that need the specific target variant
// narrow with a type guard on r.value.state. The compile-time guarantee is on
// the INPUT side (illegal source states do not typecheck); the reducer is the
// single authority on the output.
//
// The dynamic/event-driven path (replay, HTTP) continues to call transition()
// directly — one uniform entry point.

import type {
  DraftEnvelope,
  PendingReviewEnvelope,
  ReleasedWithoutValidationEnvelope,
  DeliverableEnvelope,
  Timestamp,
  Validator,
} from '../contracts/deliverable-envelope.js';
import type { LifecycleError, Result } from './events.js';
import { transition } from './transition.js';

// draft -> pending_review (submit)
export function submit(
  env: DraftEnvelope,
): Result<DeliverableEnvelope, LifecycleError> {
  return transition(env, { type: 'submit' });
}

// pending_review | released_without_validation -> review_ready (human_validate)
// The reducer arm decides provenance: 'clean' for pending_review,
// 'after-derogation' (carrying the original DerogationTrace) for
// released_without_validation.
export function humanValidate(
  env: PendingReviewEnvelope | ReleasedWithoutValidationEnvelope,
  by: Validator,
  at: Timestamp,
): Result<DeliverableEnvelope, LifecycleError> {
  return transition(env, {
    type: 'human_validate',
    validatedBy: by,
    validatedAt: at,
  });
}

// draft | pending_review -> released_without_validation (release_without_validation)
export function releaseWithoutValidation(
  env: DraftEnvelope | PendingReviewEnvelope,
  by: Validator,
  at: Timestamp,
  reason: string,
): Result<DeliverableEnvelope, LifecycleError> {
  return transition(env, {
    type: 'release_without_validation',
    derogatedBy: by,
    derogatedAt: at,
    reason,
  });
}

// released_without_validation -> review_ready (human_validate, after-derogation arm)
// Convenience alias for the derogation-then-validate path; identical to
// humanValidate on a ReleasedWithoutValidationEnvelope but named for clarity.
export function validateAfterDerogation(
  env: ReleasedWithoutValidationEnvelope,
  by: Validator,
  at: Timestamp,
): Result<DeliverableEnvelope, LifecycleError> {
  return transition(env, {
    type: 'human_validate',
    validatedBy: by,
    validatedAt: at,
  });
}
