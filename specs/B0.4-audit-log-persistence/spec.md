# Spec — B0.4 Audit Log / Persistence

> Event-sourced lifecycle journal. The append-only log is the authoritative
> record; envelope state is a projection over it via the B0.3 reducer.

- Brick: B0.4-audit-log-persistence
- Builds on: B0.3 (deliverable review lifecycle)
- Branch: foundation/B0
- Constitution: v1.0.1
- Status: SPEC FROZEN (clarify resolved) — ready to land in repo

## 1. Objective
Turn the in-envelope lifecycle trace from B0.3 into a durable, external,
append-only journal that is the single authoritative record of every
deliverable's lifecycle — who produced, submitted, validated, or derogated what,
and when — and from which current envelope state is reconstructed by replay.
This closes open debt §9 (B0.3 declared an EnvelopeStore port with no concrete
adapter) by realizing persistence as an event log, not a separate state store.

## 2. Scope
### 2.1 In scope
- A core port AuditLog (append + read), declared in core, never invoked by it.
- A concrete cli adapter implementing durable, append-only persistence on local disk.
- A concrete EnvelopeStore adapter (closes §9), realized as a projection over the AuditLog.
- Reconstruction of envelope state by folding recorded events through the existing B0.3 reducer.
- A core-declared clock capability (timestamp source), implemented only in the cli adapter.
### 2.2 Out of scope
- Remote / CI — F3's non-bypass guarantee stays deferred to the remote+CI brick.
- Authentication / identity resolution — actor identity is trusted input; no I/O lookup.
- Deletion, redaction, erasure, retention/rotation/compaction — immutability is the point;
  future GDPR-erasure tooling is explicitly NOT solved here (flagged tension, deferred).
- Concurrency beyond single-process append — multi-writer/distributed/locking deferred (R-note).
- Query/reporting layer or audit UI — apps/web stays a placeholder.
- Logging of rejected transitions, reads, or non-transition events.
- Source-content provenance (Art. 3) — that is deliverable sourcing, already handled by
  B0.3's provenance graft. This brick records process provenance only.

## 3. Functional Requirements
- FR-1 — Envelope creation MUST append a first (genesis) entry; thereafter every SUCCESSFUL
  lifecycle transition MUST append exactly one immutable entry. A REJECTED transition appends nothing.
- FR-2 — Each entry MUST carry: envelope identity, event type (drawn from the B0.3 transition
  vocabulary — no new event kinds), a non-empty opaque acting identity token, and an event timestamp.
- FR-3 — The audit log MUST be the single authoritative record of an envelope's lifecycle.
  Current state MUST be obtained by replaying its entries, never from separately stored state.
- FR-4 — Replay MUST use the existing B0.3 pure reducer as the projection function. B0.4 MUST NOT
  duplicate, fork, or modify the B0.3 reducer, envelope contracts, or event union.
- FR-5 — The concrete EnvelopeStore adapter (the B0.3 port left unimplemented) MUST be realized on
  top of the audit log: reading an envelope = replay; recording a transition = append. There MUST be
  no second, independent persistence of envelope state.
- FR-6 — Entries MUST be immutable and the log append-only: no operation to edit, reorder, or delete
  a recorded entry.
- FR-7 — A derogation event (release without human validation) MUST yield an entry structurally
  distinguishable from a human-validation entry, by inspection of the log alone (Art. 4).
- FR-8 — A derogation/provenance entry MUST remain present and identifiable after any later
  validation entry is appended (Art. 4: the trace survives).
- FR-9 — Entries for a given envelope MUST be totally ordered by append order; this order — not the
  timestamp — determines replay sequence, so reconstruction is deterministic under equal or
  non-monotonic timestamps.
- FR-10 — The log MUST be durable: an envelope's full lifecycle MUST be recoverable after a process restart.
- FR-11 — The acting identity is supplied with the event; the system MUST record it verbatim and MUST
  NOT authenticate, resolve, or look it up over any I/O channel (the wall).
- FR-12 — core MUST contain no persistence or clock I/O. AuditLog and the clock are ports declared in
  core, implemented only in cli. The anti-scope scanner MUST keep passing (Art. 2).
- FR-13 — On replay, if a stored entry is malformed or would be rejected by the reducer (a corruption
  signal), the reader MUST reject-and-halt the read with a surfaced error — never silently skip,
  truncate, or mis-project.

## 4. Key Entities (contract-level — no format prescribed)
- Lifecycle event / audit entry — { envelopeId, eventType, actor (opaque token), timestamp,
  event-specific payload }. eventType is in the B0.3 event union exactly. Append order is the
  line position in the log (a positional fact, NOT a stored field).
- State space (inherited, unchanged) — draft → pending_review → review_ready (human validation)
  OR released_without_validation (derogation).
- AuditLog port (core) — append(event) and read(envelopeId) → ordered events. Pure interface.
- EnvelopeStore adapter (cli) — satisfies the B0.3 port; reads via projection, persists via append.
- Clock capability (port) — supplies the timestamp; injected, never called inside core.

## 5. Success Criteria
- SC-1 (FR-3, FR-4) — Replaying the log reconstructs exactly the state the B0.3 reducer would
  produce (projection == reduce).
- SC-2 (FR-10) — After a process restart, an envelope's full lifecycle is recoverable from the log alone.
- SC-3 (FR-7) — A validation entry and a derogation entry are distinguishable from the log alone.
- SC-4 (FR-8) — After a validation event following a derogation, the derogation entry is still present
  and identifiable.
- SC-5 (FR-6) — No code path mutates, reorders, or removes a recorded entry — provable structurally
  and by grep (same discipline as no-cast R-1).
- SC-6 (FR-12) — core performs no persistence/clock I/O; check:anti-scope passes (the wall holds).
- SC-7 (FR-2, FR-11) — Every entry carries a non-empty actor and a timestamp; no anonymous/untimed
  entry is representable.
- SC-8 (FR-5) — No independent persistence of envelope state; the EnvelopeStore read path is a replay
  over the log.
- SC-9 (FR-13) — A corrupted/illegal stored entry makes replay fail loudly, not silently mis-project
  (load-bearing test, mutation-tested by the Guardian).

## 6. Edge Cases
- Empty / genesis — an envelope with only its genesis entry projects to draft.
- Equal/non-monotonic timestamps — append order governs replay (FR-9); timestamp is metadata.
- Torn write / crash mid-append — a malformed trailing record triggers reject-and-halt (FR-13).
- Illegal stored event — a stored event the reducer rejects is corruption → surface error, never skip.
- Restart mid-lifecycle — recovery reconstructs state up to the last durably-appended entry (FR-10).

## 7. Constitution alignment
- Art. 2 (wall) — all persistence/clock I/O confined to cli adapters; core stays pure (FR-12).
- Art. 4 (human validation) — derogation distinguishable + trace survives, at registry level (FR-7, FR-8).
- Art. 5 (build in bricks) — one brick on top of B0.3, not merged; B0.3 consumed, not rewritten (FR-4).
- Art. 6.2 (gates) — anti-scope stays the hard gate; corruption surfacing is a behavioral guarantee.
- CLAUDE.md — this and all repo artifacts in English.

## 8. Clarifications (resolved)
- 8.1 Genesis — envelope creation emits the first entry (log is self-contained). RESOLVED.
- 8.2 Compensating events — out of scope for B0.4 (immutability only). RESOLVED.
- 8.3 Malformed trailing record — reject-and-halt, no silent truncation; recovery tooling deferred. RESOLVED.
- 8.4 Actor shape — opaque non-empty identity token, consistent with B0.3. RESOLVED.

## 9. Inherited non-negotiables (B0.1–B0.3)
- The wall (Art. 2): no I/O in core; scanner at build and commit.
- No-cast discipline (R-1): "unrepresentable" holds only without `as` casts; confined to brand factories, grepped.
- Build-on-brick: do not modify B0.3; consume its reducer/contracts as-is.
- Implementer never commits; on this sensitive surface the Guardian commits after independent review.
- Guards on every diff before commit: clean-code-guard, test-guard, docs-guard.
