# Tasks — B0.1 Foundation Skeleton

brick: B0.1
status: draft
based-on: plan.md (approach A3) + spec.md + constitution v1.0.1
order: wall-first build order (plan §7), success-criteria traceability (plan §8)

Conventions:
- Tasks are ordered; complete and validate each before the next where a
  dependency exists. Tasks marked `[parallel-ok]` have no hard dependency on
  their immediate sibling and may be done together.
- "Validate" = the concrete, mostly mechanical check that the task is done.
- Traceability columns map each task to the spec FR/SC and plan section.
- Tasks only — no implementation is performed here.

---

## Phase 0 — Repository scaffolding

### T1 — Root workspace manifest
- **Files:** `package.json` (root, new)
- **Do:** create a private root manifest with
  `"workspaces": ["packages/*","apps/*"]`; scripts: `build` (`tsc -b`),
  `test` (`node --test`), `check:anti-scope` (`node scripts/check-anti-scope.mjs`),
  and `prebuild` (`npm run check:anti-scope`). Set `"engines": { "node": ">=23.6" }`.
- **Validate:** file parses as JSON; `npm pkg get workspaces` lists both globs;
  `prebuild` script present.
- **Traces:** FR-1, CL-1, CL-3 · plan §3, §7.1

### T2 — TypeScript base + solution configs
- **Files:** `tsconfig.base.json` (new), `tsconfig.json` (root solution, new)
- **Do:** base config `strict: true`, `target/lib ES2022`, `module NodeNext`,
  `composite: true`, `declaration: true`. Solution file `references` core + cli
  only (NOT web), `"files": []`.
- **Validate:** `npx tsc -b --dry tsconfig.json` resolves references without
  error once T6/T13 packages exist (re-checked at T18); JSON parses now.
- **Traces:** FR-1 · plan §3

### T3 — Install & workspace resolution
- **Files:** none new (consumes T1)
- **Do:** run `npm install` at root once package manifests exist (re-run after
  T6/T13/T16 add packages).
- **Validate (SC-1):** `npm install` exits 0; `@maios/core` is symlinked into
  `packages/cli/node_modules` after T13/T16.
- **Traces:** SC-1 · plan §7.1

---

## Phase 1 — The wall first (before any core code)

### T4 — Anti-scope scanner: core denylist + walker
- **Files:** `scripts/check-anti-scope.mjs` (new), zero third-party deps
- **Do:** recursive-walk `packages/core/src/**/*.ts` as text; match import/require/
  dynamic-import specifiers against the denylist grouped by class:
  network (`node:http(s)`, `net`, `dgram`, `dns`, `tls`, `fetch`, `undici`,
  `axios`, `got`, `node-fetch`), email (`nodemailer`, `@sendgrid`, `smtp*`,
  `mailgun`, `ses`), process (`child_process`, `node:child_process`, `cluster`,
  `worker_threads`), filesystem (`fs`, `node:fs`, `node:fs/promises`). Match bare
  + `node:`-prefixed; print `file:line` + offending token; `process.exit(1)` on
  any match.
- **Validate (SC-3 baseline):** exits 0 on an empty/clean `packages/core/src`.
- **Traces:** FR-3, GR-1 · plan §2, §5, §7.2

### T5 — Anti-scope scanner: config-boundary + hardening + self-guards
- **Files:** `scripts/check-anti-scope.mjs` (extend T4)
- **Do:** in the same pass — (a) flag any `process.env` occurrence under
  `packages/core/src` (FR-2 resolution); (b) ban non-literal `require()`/`import()`
  arguments in core; (c) self-guards: assert denylist non-empty AND that the walk
  visited > 0 files; (d) assert `@maios/core/package.json` `dependencies` is empty.
- **Validate:** with a temporary `process.env` line in a core file → non-zero;
  with an empty/missing scan target → non-zero; clean tree → 0.
- **Traces:** FR-2 (resolution), FR-3, GR-1, GR-3, US-3 · plan §1, §5, §7.2

---

## Phase 2 — Core kernel (pure, no I/O)

### T6 — core package manifest + tsconfig
- **Files:** `packages/core/package.json` (new), `packages/core/tsconfig.json` (new)
- **Do:** `@maios/core`, `"type": "module"`, `"dependencies": {}` (load-bearing
  zero deps); tsconfig extends base, `composite: true`, `rootDir: src`,
  `outDir: dist`.
- **Validate:** `dependencies` is `{}` (also asserted by scanner T5); package
  resolves under workspaces after `npm install` (T3 re-run).
- **Traces:** FR-1, GR-1 · plan §3

### T7 — Outbox contracts (data shapes only) `[parallel-ok with T8]`
- **Files:** `packages/core/src/contracts/outbox.ts` (new),
  `packages/core/src/contracts/index.ts` (new)
- **Do:** `OutboxIntentKind` (descriptive labels only); `NewOutboxIntent
  { kind; summary; payload: Readonly<Record<string,unknown>> }`; `OutboxEntry`
  extends it with `readonly id`, `readonly recordedAt`, `readonly status:
  'recorded'` (only literal). No transport fields (no url/recipient/credentials).
- **Validate:** `tsc` type-checks; grep confirms no `'sent'`/`'dispatched'`
  status and no url/recipient/credential fields.
- **Traces:** FR-4, GR-2 · plan §4.2

### T8 — Ports (interfaces only) `[parallel-ok with T7]`
- **Files:** `packages/core/src/ports/outbox-store.port.ts` (new),
  `packages/core/src/ports/clock.port.ts` (new)
- **Do:** `OutboxStore { append(entry): Promise<void>; list(): Promise<readonly
  OutboxEntry[]> }` — append/list only, no send/flush/dispatch/execute.
  `Clock { now(): string }`.
- **Validate:** `tsc` type-checks; grep confirms the port exposes no outbound
  verb.
- **Traces:** FR-4, GR-2, US-4 (read-back seam) · plan §4.2

### T9 — Config: type + pure loader (FR-2 resolution)
- **Files:** `packages/core/src/config/schema.ts` (new),
  `packages/core/src/config/load.ts` (new)
- **Do:** `MaiosConfig` readonly type (`env`, `outboxStorePath`, `appVersion`).
  `loadConfig(rawEnv: Record<string,string|undefined>): MaiosConfig` — pure,
  hand-written plain-TS guards (NO zod), returns `Object.freeze`d config, throws
  `ConfigError` aggregating all invalid keys. Must NOT name `process.env`.
- **Validate:** `npm run check:anti-scope` passes (no `process.env` in core);
  unit behavior checked in T11.
- **Traces:** FR-2 (resolution), US-2 · plan §1, §4.1

### T10 — Outbox recorder (no execute path)
- **Files:** `packages/core/src/outbox/outbox.ts` (new)
- **Do:** `Outbox` class; constructor injects `store: OutboxStore` + `clock:
  Clock`; `record(intent)` builds entry (`id`, `recordedAt` from clock,
  `status:'recorded'`) and calls `store.append` (its only effect), returns the
  entry; `pending()` returns `store.list()`. No dispatch/send/execute anywhere.
- **Validate:** `tsc` type-checks; grep confirms no execute/send/dispatch method;
  `npm run check:anti-scope` passes (no I/O import in this file).
- **Traces:** FR-4, GR-2 · plan §4.2

### T11 — Core public surface + fs-rule documentation
- **Files:** `packages/core/src/index.ts` (new)
- **Do:** re-export contracts, ports, `Outbox`/`buildOutbox`, and `loadConfig`.
  Add a header comment stating the "fs-lives-in-adapters" rule (core must never
  import fs; persistence only via injected `OutboxStore`).
- **Validate:** `tsc` type-checks; the fs-rule comment is present.
- **Traces:** FR-4, GR-1 · plan §2, §4

---

## Phase 3 — Core tests

### T12 — Config unit test `[parallel-ok with T13]`
- **Files:** `packages/core/test/config.test.ts` (new, `node:test`)
- **Do:** assert `loadConfig` rejects bad/missing env (throws `ConfigError`
  listing all bad keys) and returns a frozen, typed config for valid input.
- **Validate (part of SC-4):** `node --test packages/core` passes this file.
- **Traces:** FR-2, SC-4 · plan §4.1, §7.5

### T13 — Outbox unit test (records, no external action)
- **Files:** `packages/core/test/outbox.test.ts` (new),
  in-memory fake `OutboxStore` (in test file or `test/fakes/`)
- **Do:** with the in-memory fake, assert `record()` returns an entry with
  `status:'recorded'`, that it is retrievable via `pending()`/`list()`, and that
  no external action occurs (the type graph has no execute path; the anti-scope
  gate over core is the structural proof).
- **Validate (SC-4):** `node --test packages/core` passes; test asserts the
  stored entry and absence of any outbound effect.
- **Traces:** FR-4, GR-2, SC-4 · plan §4.2, §7.5

### T14 — Scanner teeth regression test
- **Files:** `packages/core/test/anti-scope.test.ts` (new) OR
  `scripts/__tests__/anti-scope.test.mjs` (new)
- **Do:** write a fixture file (temp dir) containing a forbidden import (e.g.
  `import 'node:http'`), run the scanner against it, assert non-zero exit; assert
  exit 0 on a clean fixture. Clean up the temp fixture.
- **Validate (SC-3):** test passes — proves the gate actually bites and that a
  clean tree passes.
- **Traces:** FR-3, GR-3, SC-3 · plan §5, §7.6

---

## Phase 4 — CLI composition root (only place with adapters + process.env)

### T15 — cli package manifest + tsconfig
- **Files:** `packages/cli/package.json` (new), `packages/cli/tsconfig.json` (new)
- **Do:** `@maios/cli`, `bin: { "maios": "./dist/bin/maios.js" }`, dependency
  `@maios/core` (workspace); tsconfig extends base, `references` `../core`.
- **Validate:** `npm install` links `@maios/core`; `bin` mapping present.
- **Traces:** FR-1, FR-5, US-4 · plan §3, §4.3

### T16 — Adapters (fs + clock live here)
- **Files:** `packages/cli/src/adapters/json-file-outbox-store.ts` (new),
  `packages/cli/src/adapters/system-clock.ts` (new)
- **Do:** `JsonFileOutboxStore implements OutboxStore` via `fs/promises`
  read-modify-write of a JSON array at `config.outboxStorePath` (this is the ONLY
  place fs is touched). `SystemClock implements Clock`.
- **Validate:** `tsc` type-checks; confirm `fs` import exists ONLY in cli, never
  in core (`npm run check:anti-scope` stays green).
- **Traces:** FR-4, GR-2 · plan §2, §4.2

### T17 — Composition root + CLI entry
- **Files:** `packages/cli/src/composition.ts` (new),
  `packages/cli/src/bin/maios.ts` (new)
- **Do:** `composition.ts` `buildApp()` calls `loadConfig(process.env)` (the only
  `process.env` read in the repo) and wires adapters into the core `Outbox`.
  `bin/maios.ts` parses `version` | `status`, prints output, exits with status
  codes. Versioned-contract framing (more verbs later).
- **Validate (SC-5):** after build, `maios version` and `maios status` run and
  print; `process.env` appears only here (scanner confirms none in core).
- **Traces:** FR-2 (resolution), FR-5, US-4, SC-5 · plan §1, §4.3, §7.7

---

## Phase 5 — Web placeholder

### T18 — apps/web placeholder
- **Files:** `apps/web/package.json` (new), `apps/web/README.md` (new)
- **Do:** `@maios/web`, `private: true`, no build script, no framework deps.
  README states "Not implemented in B0. Headless-first; web shell in a later
  brick." Confirm web is NOT in the solution tsconfig references (T2).
- **Validate (FR-6):** no build runs for web; excluded from references.
- **Traces:** FR-6, US-1 · plan §3, §4.4

---

## Phase 6 — Full gate run (acceptance)

### T19 — Build, test, gate, language review
- **Files:** none new (runs the whole brick)
- **Do:** run the full acceptance sequence and record results.
- **Validate:**
  - `npm install` exits 0 (SC-1)
  - `npm run build` → `prebuild` scanner passes, then `tsc -b` compiles core then
    cli with no TS errors (SC-2)
  - `npm run check:anti-scope` standalone exits 0 on clean tree, non-zero when a
    forbidden import is introduced into core (SC-3)
  - `npm test` passes incl. the Outbox record/no-external-action test (SC-4)
  - `maios` prints version/status (SC-5)
  - English-only review: no non-English file in the repo (SC-6, CLAUDE.md)
- **Traces:** SC-1…SC-6 · plan §7.9, §8

---

## Traceability summary

| Task | FR / GR / US | SC | Plan § |
|------|--------------|----|--------|
| T1 | FR-1 | SC-1 | §3, §7.1 |
| T2 | FR-1 | — | §3 |
| T3 | FR-1 | SC-1 | §7.1 |
| T4 | FR-3, GR-1 | SC-3 | §5, §7.2 |
| T5 | FR-2, FR-3, GR-1, GR-3, US-3 | SC-3 | §1, §5, §7.2 |
| T6 | FR-1, GR-1 | — | §3 |
| T7 | FR-4, GR-2 | — | §4.2 |
| T8 | FR-4, GR-2, US-4 | — | §4.2 |
| T9 | FR-2, US-2 | — | §1, §4.1 |
| T10 | FR-4, GR-2 | — | §4.2 |
| T11 | FR-4, GR-1 | — | §2, §4 |
| T12 | FR-2 | SC-4 | §4.1 |
| T13 | FR-4, GR-2 | SC-4 | §4.2 |
| T14 | FR-3, GR-3 | SC-3 | §5 |
| T15 | FR-1, FR-5, US-4 | — | §4.3 |
| T16 | FR-4, GR-2 | — | §4.2 |
| T17 | FR-2, FR-5, US-4 | SC-5 | §4.3 |
| T18 | FR-6, US-1 | — | §4.4 |
| T19 | all | SC-1…SC-6 | §7.9, §8 |

---

## Out of scope (per spec §2 / plan §10)

No deliverable-production logic; no web UI implementation; no CLI verbs beyond
version/status; no network/email/publishing/payment/scheduling code; no outbox
dispatch/execution path; no guard hooks wired into settings.json (later brick).
