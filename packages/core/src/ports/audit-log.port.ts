// AuditLog port — the durable append-only journal seam for envelope
// lifecycles (B0.4, FR-3, FR-12). INTERFACE ONLY: no concrete adapter in
// core (the cli JSONL adapter implements it). Mirrors the B0.1 OutboxStore /
// EnvelopeStore port pattern: persistence is an injected capability, never
// imported by core. No fs, no I/O — the Art. 2 scanner denylist (unchanged)
// keeps core pure (GR-4 / SC-6).
//
// The port speaks RAW LINES (D-3): append(line) writes one opaque line;
// read(id) returns the ordered raw lines for one envelope. All domain logic
// (encode, decode, fold, reject-and-halt) stays pure in core; the cli
// adapter performs only the three irreducible I/O acts (append+fsync,
// read-file->lines, system clock). Append order = line position (FR-9).

import type { EnvelopeId } from '../contracts/deliverable-envelope.js';

export interface AuditLog {
  append(line: string): Promise<void>;
  read(id: EnvelopeId): Promise<readonly string[]>;
}
