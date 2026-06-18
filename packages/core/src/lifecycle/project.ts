// project — pure projection of an envelope's audit log (B0.4, T-6).
// FR-3, FR-4, FR-9, FR-13. Pure: no I/O, no clock, no mutation.
//
// project(lines) decodes each line and folds the events through the B0.3
// reducer, reconstructing the current envelope state. The log is the single
// authoritative record (FR-3); current state is obtained ONLY by replay,
// never from separately stored state. Replay order = line position (FR-9),
// not the timestamp.
//
// Rules:
//   - Line 1 MUST be a genesis record. It seeds the draft envelope via
//     makeDraftEnvelope(genesis.id, genesis.family) — B0.3's initial-state
//     constructor (FR-4: reuse, do not hand-roll).
//   - Each subsequent line MUST be an event record whose envelopeId matches
//     the genesis; fold its event via B0.3 transition(env, event).
//   - Reject-and-halt on the FIRST: decode failure, missing/non-genesis line
//     1, envelopeId mismatch, OR a reducer rejection (illegal_transition /
//     empty_validator) (FR-13 / SC-9). Never silently skip, truncate, or
//     mis-project.
//
// Uses the B0.3 reducer UNMODIFIED (FR-4). No `as` cast forges an envelope
// (R-1): the seed comes from makeDraftEnvelope, every later state from
// transition().

import type {
  DeliverableEnvelope,
  EnvelopeId,
} from '../contracts/deliverable-envelope.js';
import { makeDraftEnvelope } from '../contracts/deliverable-envelope.js';
import type { LifecycleError } from './events.js';
import type { Result } from './events.js';
import { err, ok } from './events.js';
import { transition } from './transition.js';
import { decode } from './decode.js';
import type { DecodeError } from './decode.js';

export type ProjectError =
  | { readonly kind: 'empty_log' }
  | { readonly kind: 'first_record_not_genesis' }
  | { readonly kind: 'envelope_id_mismatch'; readonly expected: string; readonly got: string }
  | { readonly kind: 'decode_error'; readonly lineIndex: number; readonly error: DecodeError }
  | { readonly kind: 'reducer_reject'; readonly lineIndex: number; readonly error: LifecycleError };

export function project(lines: readonly string[]): Result<DeliverableEnvelope, ProjectError> {
  if (lines.length === 0) {
    return err({ kind: 'empty_log' });
  }

  // Line 1 must be genesis.
  const genesisDecode = decode(lines[0]);
  if (!genesisDecode.ok) {
    return err({ kind: 'decode_error', lineIndex: 0, error: genesisDecode.error });
  }
  if (genesisDecode.value.kind !== 'genesis') {
    return err({ kind: 'first_record_not_genesis' });
  }
  const genesis = genesisDecode.value;
  const expectedId: EnvelopeId = genesis.envelopeId;

  // Seed the draft via B0.3's initial-state constructor (FR-4: reuse).
  let env: DeliverableEnvelope = makeDraftEnvelope(genesis.envelopeId, genesis.family);

  // Fold subsequent event records through the B0.3 reducer.
  for (let i = 1; i < lines.length; i++) {
    const decoded = decode(lines[i]);
    if (!decoded.ok) {
      return err({ kind: 'decode_error', lineIndex: i, error: decoded.error });
    }
    const record = decoded.value;
    if (record.kind !== 'event') {
      // A second genesis (or any non-event after line 1) is corruption.
      return err({ kind: 'decode_error', lineIndex: i, error: { kind: 'invalid_shape', reason: `expected event record, got kind="${record.kind}"` } });
    }
    if (record.envelopeId !== expectedId) {
      return err({ kind: 'envelope_id_mismatch', expected: expectedId, got: record.envelopeId });
    }

    const step = transition(env, record.event);
    if (!step.ok) {
      // Reducer rejection -> corruption signal (FR-13). Reject-and-halt.
      return err({ kind: 'reducer_reject', lineIndex: i, error: step.error });
    }
    env = step.value;
  }

  return ok(env);
}

import { readFileSync } from 'node:fs';
