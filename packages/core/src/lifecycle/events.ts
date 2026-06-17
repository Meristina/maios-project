// Lifecycle events, typed errors, and Result (B0.3).
// FR-2, FR-3, GR-4, GR-5. Pure: no I/O imports; time and validator identity
// arrive in the event payload (never read from ambient state — plan §9 R-4).

import type { Timestamp, Validator } from '../contracts/deliverable-envelope.js';

// --- Result (reused by the reducer and the wrapper helpers) -------------

export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T, E>(value: T): Result<T, E> {
  return { ok: true, value };
}

export function err<T, E>(error: E): Result<T, E> {
  return { ok: false, error };
}

// --- LifecycleEvent union ----------------------------------------------
// The three events the transition reducer recognizes. Time and validator
// identity are carried in the payload, supplied by the caller (GR-4 / SC-1).

export type LifecycleEvent =
  | { readonly type: 'submit' }
  | {
      readonly type: 'human_validate';
      readonly validatedBy: Validator;
      readonly validatedAt: Timestamp;
    }
  | {
      readonly type: 'release_without_validation';
      readonly derogatedBy: Validator;
      readonly derogatedAt: Timestamp;
      readonly reason: string;
    };

// --- LifecycleError (discriminated union on `kind`) --------------------
// `illegal_transition` is RETURNED for any unmatched (state, event) pair
// (FR-3 last line; drives SC-3). `empty_validator` is only reachable from a
// malformed/forged Validator at the boundary (R-2) — not re-checked inside
// transition (the guarded factories mint valid brands). `throw` is reserved
// strictly for the impossible `never` exhaustiveness branch in the reducer
// (a defect signal, not control flow) — see transition.ts.

export type LifecycleError =
  | {
      readonly kind: 'illegal_transition';
      readonly from: DeliverableEnvelopeState;
      readonly event: LifecycleEvent['type'];
    }
  | { readonly kind: 'empty_validator' };

// The set of envelope states, derived from the union for the error shape.
export type DeliverableEnvelopeState =
  | 'draft'
  | 'pending_review'
  | 'released_without_validation'
  | 'review_ready';
