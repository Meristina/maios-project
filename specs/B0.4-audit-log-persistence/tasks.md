# Tasks — B0.4 Audit Log / Persistence

> Implementer: adopt spec + plan as the single source of truth. Implement in order.
> If anything is ambiguous or conflicts with B0.3, STOP and ask. Do NOT commit.

## P0 — bind to B0.3
- T-1 Read B0.3 contracts: event union, reducer signature, EnvelopeStore port, id brand. Confirm A-1..A-4.
  If any is false -> STOP. [A-1..A-4, FR-4] Validate: write findings to a scratch note; no code.

## P1 — core ports (wall first)
- T-2 core/src/ports/audit-log.ts: AuditLog interface append(line: string) / read(id) -> readonly string[].
  [FR-3, FR-12] Validate: build; check:anti-scope passes; core imports no fs.
- T-3 core/src/ports/clock.ts: Clock interface now() -> timestamp. [FR-2, FR-12] Validate: build; anti-scope.

## P2 — core domain (pure)
- T-4 core/src/lifecycle/audit-record.ts: record union (genesis | event) + pure encode(record) -> string.
  [FR-1, FR-2, FR-4] Validate: encode round-trips the shape.
- T-5 core/src/lifecycle/decode.ts: pure decode(line) -> Result<record>; malformed -> err. [FR-13]
  Validate: decode rejects garbage / missing fields.
- T-6 core/src/lifecycle/project.ts: pure project(lines) -> Result<Envelope>: require genesis at line 1,
  fold events via B0.3 transition, reject-and-halt on first decode-fail OR reducer-reject.
  [FR-3, FR-4, FR-9, FR-13] Validate: covered by T-7..T-10.
- T-7 test: project(lines) equals reduce over the same events (SC-1).
- T-8 test: validation vs derogation entries distinguishable; derogation survives a later validation (SC-3, SC-4; FR-7, FR-8).
- T-9 test: every entry has a non-empty actor + timestamp; anonymous/untimed unrepresentable (SC-7; FR-2, FR-11).
- T-10 LOAD-BEARING test: a corrupted/illegal stored line makes project reject-and-halt (never skip/truncate/mis-project)
  (SC-9; FR-13). Mark for Guardian mutation-test.

## P3 — cli adapters (I/O)
- T-11 cli/src/adapters/jsonl-audit-log.ts: append(line) via O_APPEND+fsync; read(id) -> lines; safe filename from id.
  [FR-6, FR-10, R-5] Validate: covered by T-13..T-15.
- T-12 cli/src/adapters/system-clock.ts: now() from system clock. [FR-2] Validate: returns a timestamp.
- T-13 test: append then read returns lines in append order; a fresh adapter instance recovers the full log (SC-2; FR-9, FR-10).
- T-14 test: no API to edit/reorder/delete (append-only) (SC-5; FR-6). grep: no fs.write/unlink/truncate outside the append path.
- T-15 test: torn/partial trailing line -> reject-and-halt at read (SC-9 adapter boundary; FR-13).

## P4 — EnvelopeStore over the log + composition
- T-16 cli/src/adapters/audit-backed-envelope-store.ts: load = project(read lines); record = append; NO state snapshot
  (FR-5, SC-8). Validate: T-17.
- T-17 test: no second persistence of state; the load path is a replay (SC-8). grep: no envelope-state store besides the log.
- T-18 cli composition root: wire AuditLog + Clock + EnvelopeStore; core receives no I/O (FR-12). Validate: build; anti-scope passes.

## P5 — acceptance gate (run all, report each SC)
- T-19 npm install/build; node --test (prior 32 + new, 0 skipped); npm run check:anti-scope.
- T-20 run the 3 guards (clean-code/test/docs) on the diff; grep `as ` casts (R-1) — confined to brand factories only.
- T-21 report SC-1..SC-9 PASS/FAIL with file:line. Do NOT commit (the Guardian lands the chain after independent review).

## Traceability
- FR-1->T-4 · FR-2->T-3,T-4,T-9,T-12 · FR-3->T-2,T-6 · FR-4->T-1,T-4,T-6 · FR-5->T-16 · FR-6->T-11,T-14 ·
  FR-7/8->T-8 · FR-9->T-6,T-13 · FR-10->T-11,T-13 · FR-11->T-9 · FR-12->T-2,T-3,T-18,T-19 · FR-13->T-5,T-6,T-10,T-15
- SC-1->T-7 · SC-2->T-13 · SC-3/4->T-8 · SC-5->T-14 · SC-6->T-2,T-18,T-19 · SC-7->T-9 · SC-8->T-17 · SC-9->T-10,T-15
