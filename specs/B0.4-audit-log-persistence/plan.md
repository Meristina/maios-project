# Plan — B0.4 Audit Log / Persistence

> Realizes the B0.4 spec. Mechanism: JSONL append-only (O_APPEND + fsync),
> event-sourced; projection pure in core; I/O confined to cli.

- Brick: B0.4-audit-log-persistence · Builds on: B0.3 · Branch: foundation/B0 · Constitution v1.0.1
- Status: DRAFT (plan) — paired with tasks.md; artifact-chain commit held until after analyze.

## 1. Technical context
- TypeScript, Node >= 23.6 (native type-stripping; `node --test` runs .ts). Tests: node:test.
- Workspaces: core (pure), cli (adapters + composition root; only place with fs/process.env), apps/web (untouched).
- Persistence: JSONL — one JSON record per line, append via O_APPEND, durability via fsync.
- No new runtime dependencies (SQLite/better-sqlite3 rejected: keep the log inspectable + dep-free — D-1).
- Carried constraints: the wall (Art. 2), no-cast (R-1), build-on-brick (do not modify B0.3, FR-4), implementer-never-commits.

## 2. Approach (event-sourced, max-pure core)
The durable medium is an append-only line log, one file per envelope. ALL domain logic — encode, decode,
fold, and the reject-and-halt decision — is pure and lives in core. The cli adapter performs only three
irreducible I/O acts: append a line (+fsync), read a file into lines, read the system clock. The wall is
then trivially provable: core imports no fs.

Flow:
- Persist a transition: caller builds a record (event + actor + clock timestamp); core encodes it to a
  line (pure); the AuditLog adapter appends the line (+fsync).
- Read an envelope: the AuditLog adapter reads the envelope's file into raw lines (I/O); core
  project(lines) decodes + folds through the B0.3 reducer (pure) -> Result<Envelope>.
- EnvelopeStore realized over the log (FR-5): load = project(read lines); record = append. No state
  snapshot, no second store.

Record kinds (one discriminated line schema):
- genesis — envelope identity + family + creator actor + timestamp; seeds the reducer at `draft`.
  Exactly one, as line 1 (FR-1, clarif 8.1). NOT a B0.3 transition event -> FR-4 (event union untouched) holds.
- event — wraps one B0.3 transition event + actor + timestamp; eventType is in the B0.3 union exactly (FR-2).

Append order = line position (FR-9). It is NOT stored as a field — storing it would create a second
source of truth that can diverge from actual position. (Reconciles spec section 4's conceptual
appendOrder as positional, not persisted — see analyze.)

## 3. Design decisions
- D-1 JSONL over SQLite — inspectable, grep-able, zero native dep; atomicity reduces to crash-during-append,
  handled by FR-13 reject-and-halt. (chosen)
- D-2 Pure project(lines) in core; cli does only read-lines / append-line+fsync / clock — maximizes
  provable purity, shrinks the cli surface to three I/O acts.
- D-3 Port speaks raw lines (append(line), read(id) -> lines) — keeps decode/fold/halt pure in core.
  Alternative (port speaks decoded entries) would pull decode into cli; rejected.
- D-4 One append-only file per envelope; filename derived from a sanitized/encoded envelope id —
  per-envelope total order = file order for free; sidesteps cross-envelope interleaving (R-2).
- D-5 Genesis as a distinct record kind (not an event) — satisfies FR-1 + 8.1 without touching the B0.3
  event union (FR-4).
- D-6 fsync after each append — durability (FR-10); cost accepted at B0 volumes (R-3).

## 4. Files (proposed; align to existing B0.3 conventions, STOP if conflict)
core (pure):
- packages/core/src/ports/audit-log.ts   — AuditLog port: append(line) / read(envelopeId) -> readonly lines.
- packages/core/src/ports/clock.ts        — Clock port: now() -> timestamp.
- packages/core/src/lifecycle/audit-record.ts — record union (genesis | event) + pure encode(record) -> string.
- packages/core/src/lifecycle/decode.ts   — pure decode(line) -> Result<record>.
- packages/core/src/lifecycle/project.ts  — pure project(lines) -> Result<Envelope>: require genesis at line 1,
  fold events via B0.3 transition, reject-and-halt on first decode-fail OR reducer-reject (FR-13).
- packages/core/test/                      — project (SC-1), distinguishability (SC-3/4), corruption
  load-bearing (SC-9), no-anonymous (SC-7).
cli (adapters + composition):
- packages/cli/src/adapters/jsonl-audit-log.ts        — concrete AuditLog: append (O_APPEND+fsync), read file->lines; safe filename from id.
- packages/cli/src/adapters/system-clock.ts           — Clock impl.
- packages/cli/src/adapters/audit-backed-envelope-store.ts — EnvelopeStore (B0.3 port) realized over AuditLog (FR-5).
- packages/cli/src/<composition root>                 — wire AuditLog + Clock + EnvelopeStore.
- packages/cli/test/                                  — durability/restart (SC-2), append-only (SC-5), torn-line reject-and-halt (SC-9 at adapter).

## 5. Wall / boundary analysis (Art. 2)
Pure (core, no fs/clock/process): encode, decode, project, all schemas, AuditLog & Clock interfaces.
I/O (cli only): append+fsync, read-file->lines, system clock now(). check:anti-scope must keep passing;
core imports no fs. (FR-12, SC-6)

## 6. Phases (wall-first, like B0.1)
- P0 — Verify B0.3 contracts (event union, reducer signature, EnvelopeStore port, id brand). Bind section 7
  assumptions. STOP-and-ask on mismatch.
- P1 — core ports (audit-log, clock), interfaces only; confirm wall still holds.
- P2 — core schema + encode + decode + project (pure) + tests (SC-1, SC-3, SC-4, SC-7, SC-9-pure).
- P3 — cli JSONL adapter + system clock; durability / append-only / torn-line tests (SC-2, SC-5, SC-9-adapter).
- P4 — cli EnvelopeStore-over-log + composition root (FR-5, SC-8).
- P5 — full acceptance gate: build, node --test (all green + new), check:anti-scope, 3 guards, grep no-cast; report every SC.

## 7. Assumptions binding to B0.3 (verify in P0; STOP if false)
- A-1 the B0.3 event union models forward transitions consumed by transition(envelope, event) -> Result.
- A-2 a reducer entry point is usable as the fold step without modification.
- A-3 EnvelopeStore exposes a load-by-id and a transition-recording write an append realization can satisfy;
  if it is state-snapshot-only, STOP and reconcile (do NOT modify B0.3).
- A-4 envelope id is an opaque brand from which a filesystem-safe name can be derived.
Any false -> STOP, report, do not improvise (FR-4 forbids redesigning B0.3).

## 8. Risks / limitations (honest R-notes)
- R-2 single-process append only; concurrent writers / interleaving out of scope.
- R-3 fsync-per-append cost accepted at B0 volumes; batching deferred.
- R-4 torn-line detection relies on decode failing on the partial trailing line; a torn line that stays
  valid JSON is a theoretical gap -> mitigated by required-field integrity in the record shape, documented not eliminated.
- R-5 filename derivation must avoid path traversal from id; encode, never interpolate raw.

## 9. Constitution re-check
Art. 2 OK (wall, FR-12) · Art. 4 OK (FR-7/8 at registry level) · Art. 5 OK (builds on B0.3, FR-4) ·
Art. 6.2 OK (anti-scope hard gate intact) · English-only OK.
