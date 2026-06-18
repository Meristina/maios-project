// audit-composition.ts — the SOLE write path for envelope lifecycle events
// (B0.4, T-18, FR-5, FR-12, D-7). I/O lives ONLY here (composition root).
//
// On a successful transition it encodes the event-record (actor +
// makeTimestamp(Date.parse(clock.now())) — R-7 ISO->epoch branding at the
// boundary, pure cli, no B0.1 change) and calls AuditLog.append. It does NOT
// call EnvelopeStore.save to persist (D-7: save is a consistency guard only).
//
// core receives no I/O: AuditLog, Clock, and EnvelopeStore are injected
// ports/adapters; the only core functions called (transition, encode,
// project, makeTimestamp) are pure. The wall holds (FR-12 / SC-6).

import {
  transition,
  encode,
  makeTimestamp,
  makeDraftEnvelope,
} from '@maios/core';
import type {
  AuditLog,
  AuditRecord,
  Clock,
  DeliverableEnvelope,
  EnvelopeId,
  EnvelopeStore,
  Family,
  LifecycleEvent,
  Result,
  Validator,
  LifecycleError,
} from '@maios/core';

export interface AuditApp {
  readonly auditLog: AuditLog;
  readonly clock: Clock;
  readonly envelopeStore: EnvelopeStore;
  /** Create an envelope: append the genesis record, return the draft state. */
  createEnvelope(id: EnvelopeId, family: Family, creator: Validator): Promise<DeliverableEnvelope>;
  /** Apply a transition: on success append the event-record and return the new state. */
  applyTransition(env: DeliverableEnvelope, event: LifecycleEvent, actor: Validator): Promise<Result<DeliverableEnvelope, LifecycleError>>;
}

export function buildAuditApp(
  auditLog: AuditLog,
  clock: Clock,
  envelopeStore: EnvelopeStore
): AuditApp {
  return Object.freeze({
    auditLog,
    clock,
    envelopeStore,

    async createEnvelope(id: EnvelopeId, family: Family, creator: Validator): Promise<DeliverableEnvelope> {
      const timestamp = makeTimestamp(Date.parse(clock.now())); // R-7: ISO -> epoch at the boundary
      const record: AuditRecord = { kind: 'genesis', envelopeId: id, family, actor: creator, timestamp };
      await auditLog.append(encode(record));
      return makeDraftEnvelope(id, family);
    },

    async applyTransition(
      env: DeliverableEnvelope,
      event: LifecycleEvent,
      actor: Validator
    ): Promise<Result<DeliverableEnvelope, LifecycleError>> {
      const step = transition(env, event);
      if (!step.ok) {
        // Rejected transition appends NOTHING (FR-1). Surface the typed error.
        return step;
      }
      const timestamp = makeTimestamp(Date.parse(clock.now())); // R-7
      const record: AuditRecord = {
        kind: 'event',
        envelopeId: env.core.id,
        event,
        actor,
        timestamp,
      };
      await auditLog.append(encode(record)); // SOLE write path
      return step; // the new envelope state (Result.ok)
    },
  });
}
