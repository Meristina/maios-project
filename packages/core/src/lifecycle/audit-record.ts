// Audit record union + pure encode (B0.4, T-4).
// FR-1, FR-2, FR-4. Pure: no I/O. One discriminated line schema.
//
// Record kinds:
//   - genesis — envelope identity + family + creator actor + timestamp; seeds
//     the reducer at `draft`. Exactly one, as line 1 (FR-1, clarif 8.1). NOT a
//     B0.3 transition event -> FR-4 (event union untouched) holds.
//   - event — wraps one B0.3 LifecycleEvent + top-level actor + timestamp;
//     eventType is in the B0.3 union exactly (FR-2).
//
// EVERY record carries a top-level `actor` (Validator, reused as the opaque
// acting identity token — D-9) and `timestamp` (Timestamp). For
// human_validate / release_without_validation the record's actor/timestamp
// mirror the event's embedded validatedBy/validatedAt (resp.
// derogatedBy/derogatedAt); for genesis/submit they are caller-supplied (the
// B0.3 submit event carries neither).
//
// Append order = line position (FR-9); it is NOT stored as a field. The
// record is JSON-serializable: encode() produces one JSON line (no trailing
// newline — the adapter owns line framing).

import type {
  EnvelopeId,
  Family,
  Timestamp,
  Validator,
} from '../contracts/deliverable-envelope.js';
import type { LifecycleEvent } from './events.js';

// --- Record union ------------------------------------------------------
// `kind` discriminates genesis vs event. The `event` variant wraps the B0.3
// LifecycleEvent verbatim (no fork — FR-4); the top-level actor/timestamp
// are the record metadata, the event's embedded fields are the event payload.

export type AuditRecord =
  | {
      readonly kind: 'genesis';
      readonly envelopeId: EnvelopeId;
      readonly family: Family;
      readonly actor: Validator;
      readonly timestamp: Timestamp;
    }
  | {
      readonly kind: 'event';
      readonly envelopeId: EnvelopeId;
      readonly event: LifecycleEvent;
      readonly actor: Validator;
      readonly timestamp: Timestamp;
    };

// --- encode (pure) -----------------------------------------------------
// Serializes a record to a single JSON line (no trailing newline). Pure: no
// I/O, no clock, no mutation. The shape is a plain JSON object; the brand
// types (EnvelopeId/Validator/Timestamp) are structurally string/number at
// runtime, so JSON.stringify carries them through without casting.

export function encode(record: AuditRecord): string {
  return JSON.stringify(record);
}
