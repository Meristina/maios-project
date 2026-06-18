# Plan — B0.4 Audit Log / Persistence

> Realizes the B0.4 spec. Mechanism: JSONL append-only (O_APPEND + fsync),
> event-sourced; projection pure in core; I/O confined to cli.

- Brick: B0.4-audit-log-persistence · Builds on: B0.3 · Branch: foundation/B0 · Constitution v1.0.1
- Status: DRAFT (plan), reconciled with P0 findings — paired with tasks.md; chain re-commit after analyze.

## 1. Technical context
- TypeScript, Node >= 23.6 (native type-stripping; `node --test` runs .ts). Tests: node:test.
- Workspaces: core (pure), cli (adapters + composition root; only place with fs/process.env), apps/web (untouched).
- Persistence: JSONL — one JSON record per line, append via O_APPEND, durability via fsync.
- No new runtime dependencies (SQLite/better-sqlite3 rejected: keep the log inspectable + dep-free — D-1).
- Clock: reuse B0.1's existing core Clock port; do NOT declare a new one (D-8).
- Carried constraints: the wall (Art. 2), no-cast (R-1), build-on-brick (do not modify B0.3, FR-4), implementer-never-commits.

## 2. Approach (event-sourced, max-pure core)
The durable medium is an append-only line log, one file per envelope. ALL domain logic — encode, decode,
fold, and the reject-and-halt decision — is pure and lives in core. The cli adapter performs only three
irreducible I/O acts: append a line (+fsync), read a file into lines, read the system clock. The wall is
then trivially provable: core imports no fs.

Flow:
- Persist a transition: the composition root — which holds the event right after calling transition —
  builds a record (event + actor + clock-derived Timestamp); core encodes it to a line (pure); the
  AuditLog adapter appends the line (+fsync). The composition root is the SOLE write path.
- Read an envelope: the AuditLog adapter reads the envelope's file into raw lines (I/O); core
  project(lines) decodes + folds through the B0.3 reducer (pure) -> Result<Envelope>.
- EnvelopeStore realized over the log (FR-5): load(id) = project(read lines); list() = replay all;
  save(env) = consistency GUARD (project the current log for env's id, assert env matches, write
  NOTHING, error on divergence). The reducer is non-invertible, so save cannot recover/append the
  event — all real writes go through AuditLog.append (D-7). No state snapshot, no second store.

Record kinds (one discriminated line schema):
- genesis — envelope identity + family + creator actor + timestamp; seeds the reducer at `draft`.
  Exactly one, as line 1 (FR-1, clarif 8.1). NOT a B0.3 transition event -> FR-4 (event union untouched) holds.
- event — wraps one B0.3 transition event + actor + timestamp; eventType is in the B0.3 union exactly (FR-2).

Append order = line position (FR-9). It is NOT stored as a field — storing it would create a second
source of truth that can diverge from actual position.

## 3. Design decisions
- D-1 JSONL over SQLite — inspectable, grep-able, zero native dep; atomicity reduces to crash-during-append,
  handled by FR-13 reject-and-halt. (chosen)
- D-2 Pure project(lines) in core; cli does only read-lines / append-line+fsync / clock — maximizes
  provable purity, shrinks the cli surface to three I/O acts.
- D-3 Port speaks raw lines (append(line), read(id) -> lines) — keeps decode/fold/halt pure in core.
- D-4 One append-only file per envelope; filename derived from a sanitized/encoded envelope id (R-5).
- D-5 Genesis as a distinct record kind (not an event) — satisfies FR-1 + 8.1 without touching the B0.3
  event union (FR-4).
- D-6 fsync after each append — durability (FR-10); cost accepted at B0 volumes (R-3).
- D-7 EnvelopeStore.save is a CONSISTENCY GUARD, not a snapshot writer — the B0.3 reducer is
  non-invertible (review_ready does not reveal the event that produced it), so save(env) cannot
  faithfully append an event. It writes nothing and only asserts env matches the journaled projection;
  all writes go through AuditLog.append at the composition root. Keeps FR-5/SC-8 structurally true
  (no code path snapshots state) and honors FR-4 (B0.3 EnvelopeStore interface unchanged). (resolves A-3)
- D-8 Reuse B0.1's existing Clock port (packages/core/src/ports/clock.port.ts); do NOT declare a second
  Clock. B0.1 Clock.now() returns an ISO string; brand it to Timestamp via makeTimestamp at the
  cli/composition boundary, as B0.3 already does. Drops the planned new clock port. (resolves P0 clock collision)
- D-9 Reuse Validator/makeValidator as the opaque actor token for genesis/submit actors (clarif 8.4:
  "consistent with B0.3"); a dedicated Actor brand is deferred (R-8).

## 4. Files (proposed; align to existing B0.3 conventions, STOP if conflict)
core (pure):
- packages/core/src/ports/audit-log.port.ts — AuditLog port: append(line) / read(envelopeId) -> readonly lines.
  (named .port.ts to match repo convention: envelope-store.port.ts, clock.port.ts)
- (no new clock port — reuse B0.1 packages/core/src/ports/clock.port.ts; D-8)
- packages/core/src/lifecycle/audit-record.ts — record union (genesis | event) + pure encode(record) -> string.
- packages/core/src/lifecycle/decode.ts   — pure decode(line) -> Result<record>.
- packages/core/src/lifecycle/project.ts  — pure project(lines) -> Result<Envelope>: require genesis at line 1,
  seed the draft envelope via B0.3's draft constructor, fold events via B0.3 transition, reject-and-halt on
  first decode-fail OR reducer-reject (FR-13).
- packages/core/test/                      — project (SC-1), distinguishability (SC-3/4), corruption
  load-bearing (SC-9), no-anonymous (SC-7).
cli (adapters + composition):
- packages/cli/src/adapters/jsonl-audit-log.ts        — concrete AuditLog: append (O_APPEND+fsync), read file->lines; safe filename from id.
- packages/cli/src/adapters/system-clock.ts           — clock impl for B0.1's Clock port, ONLY if B0.1 ships none; else reuse B0.1's (verify P1, D-8).
- packages/cli/src/adapters/audit-backed-envelope-store.ts — EnvelopeStore (B0.3 port) over AuditLog:
  load/list via replay; save = consistency guard, no snapshot (FR-5, D-7).
- packages/cli/src/<composition root>                 — SOLE write path: wire AuditLog + B0.1 Clock + EnvelopeStore;
  on a successful transition, encode the event-record and AuditLog.append it (D-7).
- packages/cli/test/                                  — durability/restart (SC-2), append-only (SC-5), torn-line reject-and-halt (SC-9), save-guard divergence.

## 5. Wall / boundary analysis (Art. 2)
Pure (core, no fs/clock/process): encode, decode, project, all schemas, AuditLog interface. (Clock is B0.1's, already core-pure.)
I/O (cli only): append+fsync, read-file->lines, system clock now(). check:anti-scope must keep passing;
core imports no fs. (FR-12, SC-6)

## 6. Phases (wall-first, like B0.1)
- P0 — DONE (verification gate): A-1..A-4 confirmed against B0.3; see P0 findings report.
- P1 — core AuditLog port (interface only); reuse B0.1 Clock — verify B0.1 ships a concrete clock adapter
  (reuse) or add one; confirm makeTimestamp accepts B0.1 Clock.now()'s ISO (R-7). Confirm wall still holds.
- P2 — core schema + encode + decode + project (pure): seed draft via B0.3 constructor (reuse; STOP if not
  public). Tests SC-1, SC-3, SC-4, SC-7, SC-9-pure.
- P3 — cli JSONL adapter (+ clock impl only if needed); durability / append-only / torn-line tests (SC-2, SC-5, SC-9-adapter).
- P4 — cli EnvelopeStore-over-log (load/list replay; save guard) + composition root sole write path (FR-5, SC-8).
- P5 — full acceptance gate: build, node --test (all green + new), check:anti-scope, 3 guards, grep no-cast; report every SC.

## 7. Assumptions binding to B0.3 (P0 verified — recorded for trace)
- A-1 confirmed — LifecycleEvent (lifecycle/events.ts) consumed by transition(env, event) -> Result.
- A-2 confirmed — transition is pure and usable as the fold step unmodified.
- A-3 RESOLVED — EnvelopeStore.save is snapshot-shaped and the reducer is non-invertible. Resolution:
  writes go through AuditLog.append at the composition root; the adapter's save is a consistency guard
  (D-7). B0.3 interface untouched (FR-4).
- A-4 confirmed — EnvelopeId is an opaque branded string; cli derives a filesystem-safe name (R-5).

## 8. Risks / limitations (honest R-notes)
- R-2 single-process append only; concurrent writers / interleaving out of scope.
- R-3 fsync-per-append cost accepted at B0 volumes; batching deferred.
- R-4 torn-line detection relies on decode failing on the partial trailing line; a torn line that stays
  valid JSON is a theoretical gap -> mitigated by required-field integrity in the record shape, documented not eliminated.
- R-5 filename derivation must avoid path traversal from id; encode, never interpolate raw.
- R-6 save-as-guard: EnvelopeStore.save writes nothing (consistency check only); callers persist via
  AuditLog.append. Intentional (D-7).
- R-7 Clock branding: B0.1 Clock.now() is an ISO string; makeTimestamp must accept it. Verify in P1;
  if makeTimestamp expects a different shape, brand accordingly at the boundary (no change to B0.1).
- R-8 Validator reused as the opaque actor token for all actors incl. non-validators (creator/submitter);
  semantically broad but consistent with clarif 8.4; dedicated Actor brand deferred.

## 9. Constitution re-check
Art. 2 OK (wall, FR-12) · Art. 4 OK (FR-7/8 at registry level) · Art. 5 OK (builds on B0.3, FR-4) ·
Art. 6.2 OK (anti-scope hard gate intact) · English-only OK.
