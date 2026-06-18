// Audit-log test fixtures (B0.4). Builds valid AuditRecords and encoded
// lines via the guarded factories + encode (no `as`-forging — R-1). Pure.

import {
  makeEnvelopeId,
  makeValidator,
  makeTimestamp,
} from '@maios/core';
import type {
  EnvelopeId,
  Family,
  Validator,
  Timestamp,
  AuditRecord,
} from '@maios/core';
import { encode } from '@maios/core';

export const ID: EnvelopeId = makeEnvelopeId('env-audit-1');
export const FAMILY: Family = 3;
export const ACTOR: Validator = makeValidator('Rakib');
export const OTHER_ACTOR: Validator = makeValidator('delegate');
export const TS: Timestamp = makeTimestamp(1_700_000_000_000);
export const TS2: Timestamp = makeTimestamp(1_700_000_001_000);
export const TS3: Timestamp = makeTimestamp(1_700_000_002_000);
export const REASON = 'urgent pre-meeting draft, case-by-case (Art. 4.3)';

export function genesisRecord(
  id: EnvelopeId = ID,
  family: Family = FAMILY,
  actor: Validator = ACTOR,
  timestamp: Timestamp = TS
): AuditRecord {
  return { kind: 'genesis', envelopeId: id, family, actor, timestamp };
}

export function submitRecord(
  id: EnvelopeId = ID,
  actor: Validator = ACTOR,
  timestamp: Timestamp = TS2
): AuditRecord {
  return { kind: 'event', envelopeId: id, event: { type: 'submit' }, actor, timestamp };
}

export function humanValidateRecord(
  id: EnvelopeId = ID,
  actor: Validator = ACTOR,
  timestamp: Timestamp = TS3
): AuditRecord {
  // Per T-4: the record's top-level actor/timestamp mirror the event's
  // embedded validatedBy/validatedAt for human_validate.
  return {
    kind: 'event',
    envelopeId: id,
    event: { type: 'human_validate', validatedBy: actor, validatedAt: timestamp },
    actor,
    timestamp,
  };
}

export function releaseWithoutValidationRecord(
  id: EnvelopeId = ID,
  actor: Validator = ACTOR,
  timestamp: Timestamp = TS2,
  reason: string = REASON
): AuditRecord {
  // Per T-4: the record's top-level actor/timestamp mirror the event's
  // embedded derogatedBy/derogatedAt for release_without_validation.
  return {
    kind: 'event',
    envelopeId: id,
    event: { type: 'release_without_validation', derogatedBy: actor, derogatedAt: timestamp, reason },
    actor,
    timestamp,
  };
}

export function toLines(records: readonly AuditRecord[]): string[] {
  return records.map(encode);
}
