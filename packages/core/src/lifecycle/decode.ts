// decode — pure line decoder (B0.4, T-5, FR-13).
// Pure: no I/O. Parses one JSON line into an AuditRecord, validating the
// shape. Any malformed input (bad JSON, missing fields, wrong kinds, empty
// actor, non-number timestamp, unknown event type) -> Result.err. This is
// the first corruption-detection gate; project() reject-and-halts on the
// first err (FR-13 / SC-9).
//
// No `as` cast forges a record (R-1): the decoder builds records ONLY via
// the public type shape and the guarded brand factories
// (makeEnvelopeId/makeValidator/makeTimestamp), which validate content
// (non-empty string, finite non-negative epoch) and throw on invalid input.
// A thrown factory call is caught and surfaced as a decode error — never a
// silent skip.

import type {
  EnvelopeId,
  Family,
  Timestamp,
  Validator,
} from '../contracts/deliverable-envelope.js';
import {
  makeEnvelopeId,
  makeValidator,
  makeTimestamp,
} from '../contracts/deliverable-envelope.js';
import type { LifecycleEvent } from './events.js';
import type { AuditRecord } from './audit-record.js';
import type { Result } from './events.js';
import { err, ok } from './events.js';

export type DecodeError =
  | { readonly kind: 'invalid_json'; readonly line: string; readonly reason: string }
  | { readonly kind: 'invalid_shape'; readonly reason: string };

export function decode(line: string): Result<AuditRecord, DecodeError> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch (e) {
    return err({ kind: 'invalid_json', line, reason: e instanceof Error ? e.message : String(e) });
  }

  if (!isRecord(parsed)) {
    return err({ kind: 'invalid_shape', reason: 'record is not an object' });
  }
  const obj = parsed;

  const kind = obj['kind'];
  if (kind !== 'genesis' && kind !== 'event') {
    return err({ kind: 'invalid_shape', reason: `unknown record kind: ${String(kind)}` });
  }

  // Common required fields. Use the guarded factories to validate + brand;
  // a throw surfaces as a decode error (no silent skip).
  try {
    const envelopeIdRaw = obj['envelopeId'];
    const actorRaw = obj['actor'];
    const timestampRaw = obj['timestamp'];
    if (typeof envelopeIdRaw !== 'string') {
      return err({ kind: 'invalid_shape', reason: 'envelopeId missing or not a string' });
    }
    if (typeof actorRaw !== 'string') {
      return err({ kind: 'invalid_shape', reason: 'actor missing or not a string' });
    }
    if (typeof timestampRaw !== 'number') {
      return err({ kind: 'invalid_shape', reason: 'timestamp missing or not a number' });
    }
    const envelopeId: EnvelopeId = makeEnvelopeId(envelopeIdRaw);
    const actor: Validator = makeValidator(actorRaw);
    const timestamp: Timestamp = makeTimestamp(timestampRaw);

    if (kind === 'genesis') {
      const familyRaw = obj['family'];
      const family = toFamily(familyRaw);
      if (family === null) {
        return err({ kind: 'invalid_shape', reason: `invalid family: ${String(familyRaw)}` });
      }
      const record: AuditRecord = { kind: 'genesis', envelopeId, family, actor, timestamp };
      return ok(record);
    }

    // kind === 'event': decode the wrapped B0.3 LifecycleEvent.
    const eventRaw = obj['event'];
    if (!isRecord(eventRaw)) {
      return err({ kind: 'invalid_shape', reason: 'event missing or not an object' });
    }
    const eventObj = eventRaw;
    const eventType = eventObj['type'];
    if (eventType !== 'submit' && eventType !== 'human_validate' && eventType !== 'release_without_validation') {
      return err({ kind: 'invalid_shape', reason: `unknown event type: ${String(eventType)}` });
    }

    let event: LifecycleEvent;
    if (eventType === 'submit') {
      event = { type: 'submit' };
    } else if (eventType === 'human_validate') {
      const validatedByRaw = eventObj['validatedBy'];
      const validatedAtRaw = eventObj['validatedAt'];
      if (typeof validatedByRaw !== 'string') {
        return err({ kind: 'invalid_shape', reason: 'human_validate.validatedBy missing or not a string' });
      }
      if (typeof validatedAtRaw !== 'number') {
        return err({ kind: 'invalid_shape', reason: 'human_validate.validatedAt missing or not a number' });
      }
      const validatedBy = makeValidator(validatedByRaw);
      const validatedAt = makeTimestamp(validatedAtRaw);
      event = { type: 'human_validate', validatedBy, validatedAt };
    } else {
      // release_without_validation
      const derogatedByRaw = eventObj['derogatedBy'];
      const derogatedAtRaw = eventObj['derogatedAt'];
      const reasonRaw = eventObj['reason'];
      if (typeof derogatedByRaw !== 'string') {
        return err({ kind: 'invalid_shape', reason: 'release_without_validation.derogatedBy missing or not a string' });
      }
      if (typeof derogatedAtRaw !== 'number') {
        return err({ kind: 'invalid_shape', reason: 'release_without_validation.derogatedAt missing or not a number' });
      }
      if (typeof reasonRaw !== 'string') {
        return err({ kind: 'invalid_shape', reason: 'release_without_validation.reason missing or not a string' });
      }
      const derogatedBy = makeValidator(derogatedByRaw);
      const derogatedAt = makeTimestamp(derogatedAtRaw);
      event = { type: 'release_without_validation', derogatedBy, derogatedAt, reason: reasonRaw };
    }

    const record: AuditRecord = { kind: 'event', envelopeId, event, actor, timestamp };
    return ok(record);
  } catch (e) {
    return err({ kind: 'invalid_shape', reason: e instanceof Error ? e.message : String(e) });
  }
}

// Type guard: narrows an unknown to a string-keyed record WITHOUT an `as`
// cast (R-1). Returns false for null, primitives, arrays (arrays are objects
// but not records in this schema). Used at the two record-shape narrowing
// sites (the top-level record and the wrapped event object).
function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Type guard: narrows an unknown to Family (1..10) WITHOUT an `as` cast
// (R-1). Returns null for anything outside the closed literal set.
function toFamily(value: unknown): Family | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  switch (value) {
    case 1: case 2: case 3: case 4: case 5:
    case 6: case 7: case 8: case 9: case 10:
      return value;
    default:
      return null;
  }
}
