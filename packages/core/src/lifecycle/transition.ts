// transition — the single pure total reducer (B0.3, approach A1).
// FR-2, FR-3, FR-4, FR-5, GR-1, GR-2, GR-3, GR-4.
//
// One exhaustive switch over (env.state, event.type). Four legal arms build
// fresh envelope variants via object literals — the ONLY site where
// validation / derogation / provenance are attached. Any other (state, event)
// pair returns Result.err(illegal_transition). The default arm carries a
// `never` exhaustiveness assert whose throw is a DEFECT SIGNAL, not a control
// path: it can only fire if a new state/event is added without an arm.
//
// Pure: reads no clock, performs no I/O; validatedAt / derogatedAt arrive in
// the event payload (GR-4 / SC-1 / SC-6). Never mutates env; every field is
// readonly and a new value is returned (SC-6).

import type {
  DeliverableEnvelope,
  DerogationTrace,
} from '../contracts/deliverable-envelope.js';
import type { LifecycleError, LifecycleEvent, Result } from './events.js';
import { err, ok } from './events.js';

export function transition(
  env: DeliverableEnvelope,
  event: LifecycleEvent,
): Result<DeliverableEnvelope, LifecycleError> {
  switch (env.state) {
    case 'draft': {
      switch (event.type) {
        case 'submit':
          return ok({ state: 'pending_review', core: env.core });
        case 'release_without_validation':
          return ok({
            state: 'released_without_validation',
            core: env.core,
            derogation: {
              __kind: 'released-without-validation',
              derogatedBy: event.derogatedBy,
              derogatedAt: event.derogatedAt,
              reason: event.reason,
            },
          });
        case 'human_validate':
          return illegal(env.state, event.type);
        default:
          return assertNever(event);
      }
    }

    case 'pending_review': {
      switch (event.type) {
        case 'human_validate':
          return ok({
            state: 'review_ready',
            core: env.core,
            validation: {
              __kind: 'human-validated',
              validatedBy: event.validatedBy,
              validatedAt: event.validatedAt,
            },
            provenance: { _kind: 'clean' },
          });
        case 'release_without_validation':
          return ok({
            state: 'released_without_validation',
            core: env.core,
            derogation: {
              __kind: 'released-without-validation',
              derogatedBy: event.derogatedBy,
              derogatedAt: event.derogatedAt,
              reason: event.reason,
            },
          });
        case 'submit':
          return illegal(env.state, event.type);
        default:
          return assertNever(event);
      }
    }

    case 'released_without_validation': {
      switch (event.type) {
        case 'human_validate': {
          // GR-3 carry-forward (forced by graft #1 + this arm + T-12):
          // the released_without_validation -> review_ready arm sets
          // provenance._kind 'after-derogation' carrying the ORIGINAL
          // DerogationTrace — NEVER 'clean'. A reducer arm that wrote
          // { _kind: 'clean' } would typecheck but must fail T-12.
          const carriedDerogation: DerogationTrace = env.derogation;
          return ok({
            state: 'review_ready',
            core: env.core,
            validation: {
              __kind: 'human-validated',
              validatedBy: event.validatedBy,
              validatedAt: event.validatedAt,
            },
            provenance: { _kind: 'after-derogation', derogation: carriedDerogation },
          });
        }
        case 'submit':
        case 'release_without_validation':
          return illegal(env.state, event.type);
        default:
          return assertNever(event);
      }
    }

    case 'review_ready': {
      // review_ready has NO outgoing transitions (GR-3 monotonicity):
      // once the provenance trace is set it can never be stripped.
      switch (event.type) {
        case 'submit':
        case 'human_validate':
        case 'release_without_validation':
          return illegal(env.state, event.type);
        default:
          return assertNever(event);
      }
    }

    default:
      return assertNever(env);
  }
}

function illegal(
  from: DeliverableEnvelope['state'],
  event: LifecycleEvent['type'],
): Result<DeliverableEnvelope, LifecycleError> {
  return err<DeliverableEnvelope, LifecycleError>({
    kind: 'illegal_transition',
    from,
    event,
  });
}

// The never exhaustiveness assert: the only `throw`, a defect signal. If a
// new state or event is added without a matching arm, the `never` parameter
// of this function no longer typechecks (the unhandled case is not assignable
// to `never`) OR this throw fires at runtime — either way the gap is
// surfaced, never silently ignored (plan §2, T-5).
function assertNever(value: never): Result<DeliverableEnvelope, LifecycleError> {
  throw new Error(
    `transition: unhandled lifecycle state/event — ${JSON.stringify(value)}`,
  );
}
