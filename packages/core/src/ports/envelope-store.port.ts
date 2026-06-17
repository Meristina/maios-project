// EnvelopeStore port — the persistence seam for lifecycle envelopes (B0.3, FR-6).
// INTERFACE ONLY: no concrete adapter in this brick (spec §2; plan §5 R-5).
// Mirrors the B0.1 OutboxStore port pattern: persistence is an injected
// capability, never imported by core. No fs, no I/O — the Art. 2 scanner
// denylist (unchanged) keeps core pure (GR-4). A concrete adapter (and its fs
// access, which must live outside core per the B0.1 fs-lives-in-adapters
// rule) is deferred to a later brick.

import type {
  DeliverableEnvelope,
  EnvelopeId,
} from '../contracts/deliverable-envelope.js';

export interface EnvelopeStore {
  load(id: EnvelopeId): Promise<DeliverableEnvelope | null>;
  save(env: DeliverableEnvelope): Promise<void>;
  list(): Promise<readonly DeliverableEnvelope[]>;
}
