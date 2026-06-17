# Plan — B0.1 Foundation Skeleton

brick: B0.1
status: draft
based-on: spec.md (B0.1) + constitution v1.0.1
approach: A3 — Ports-and-Capabilities Core (Hexagonal), with convention-minimal tooling
route: heavy (foundation + sensitive surface: governance, anti-scope)

---

## 0. Chosen approach & rationale

This plan implements **Approach A3 — Ports-and-Capabilities Core (Hexagonal)**:
`core` is a pure deterministic kernel that imports **no** external-I/O modules
(including `node:fs`) and receives all side-effecting power as injected ports.
`cli` is the only composition root that constructs concrete adapters.

Why A3: the anti-scope wall is the brick's identity property (Constitution
Art. 2; GR-1, GR-3 — a HARD gate with no derogation). A3 makes the wall
**structural** — core has no I/O handle to call, so an escape requires three
independent failures (add a forbidden import AND defeat the scanner AND rewire
injection in cli) rather than a single scanner bypass. The toolchain is kept at
the floor (tsc project references + `node:test` + one in-house scanner), so A3
honors spec §8 ("transparent in-house script, not a third-party tool") and §2
("no guard hooks wired yet") without ESLint, dependency-cruiser, husky, or zod.

Grafted from the runner-up approaches:
- Plain-TS validation guards in the config loader (no zod).
- The single scanner also enforces the config boundary in the same pass.
- Zero-runtime-deps assertion on `core/package.json` + scanner self-guards.
- `list()` on the `OutboxStore` port and a versioned `maios` CLI framing as the
  future n8n read-back seam.
- `OutboxEntry` kept transport-field-free with `status: 'recorded'` as the only
  literal, making execution unrepresentable at the type level.

---

## 1. FR-2 resolution (config boundary) — DECIDED

The spec's "config boundary lives in core" requirement is resolved as follows
and is binding for this brick:

- **`MaiosConfig` (type) and `loadConfig()` live physically in
  `packages/core/src/config/`.** Core **defines and validates** configuration.
- **`loadConfig(rawEnv)` is a pure function**: it takes the raw environment as
  an explicit argument (`Record<string, string | undefined>`), validates and
  normalizes it, and returns a frozen `MaiosConfig` (or throws `ConfigError`
  listing every invalid/missing key at once). It never names `process.env`.
- **`cli` reads `process.env`** in exactly one physical place
  (`cli/src/composition.ts`) and passes the raw values into `loadConfig`.
- **The anti-scope scanner forbids `process.env` inside `packages/core/src`**
  (any occurrence is a hard failure), mechanically proving the separation:
  core owns validation; cli owns environment access.

Net effect: the typed config module *is* in core (satisfying FR-2's intent),
core is testable with a literal object, and the boundary is enforced by the
same in-house script that enforces the anti-scope wall — no second tool.

---

## 2. "fs-lives-in-adapters" rule — DOCUMENTED

**Rule (binding for B0.1 and all later bricks):** `packages/core` must never
import the filesystem (`fs`, `node:fs`, `node:fs/promises`). All filesystem
access lives in `cli` adapters (e.g. the JSON-file outbox store). Core obtains
persistence only through an injected port (`OutboxStore`).

- This rule is enforced mechanically: `fs`/`node:fs`/`node:fs/promises` are on
  the scanner denylist for `core`.
- Consequence to anticipate: if a future brick naively adds file persistence
  inside core, the scanner will (correctly) hard-fail. This is intended.
- This rule will be restated prominently in `packages/core`'s public surface
  comment and in the repo README so future contributors are not surprised.

---

## 3. Target layout

npm workspaces, Node >=23.6 — native TS type-stripping lets `node --test` discover and run `.ts` tests without a custom loader, TypeScript project references. No bundler, no
Turborepo/Nx/Lerna, no ESLint/dependency-cruiser/husky/zod.

```
opencode-maios/
  package.json            # private; workspaces: ["packages/*","apps/*"]
                          # scripts: build (tsc -b), test (node --test),
                          #   check:anti-scope (node scripts/check-anti-scope.mjs),
                          #   prebuild -> check:anti-scope
  tsconfig.base.json      # strict, target/lib ES2022, module NodeNext,
                          #   composite, declaration
  tsconfig.json           # solution file: references core + cli (NOT web)
  scripts/
    check-anti-scope.mjs  # single in-house ESM scanner, zero deps (the HARD gate)
  packages/
    core/                 # PURE kernel — no I/O imports, no fs, capabilities injected
      package.json        # @maios/core, type:module, dependencies: {} (zero runtime deps)
      tsconfig.json       # extends base, composite, rootDir src
      src/
        index.ts          # public surface: contracts + ports + buildOutbox + loadConfig
                          #   (+ documents the fs-lives-in-adapters rule)
        config/
          schema.ts       # MaiosConfig (readonly type)
          load.ts         # loadConfig(rawEnv): pure; plain-TS guards; NO process.env, NO zod
        contracts/
          outbox.ts       # OutboxIntentKind, NewOutboxIntent, OutboxEntry (data only)
          index.ts
        ports/
          outbox-store.port.ts  # OutboxStore { append; list } — no execute verb
          clock.port.ts         # Clock { now(): string }
        outbox/
          outbox.ts       # Outbox class: ctor(store, clock); record(); pending() — NO execute
      test/
        outbox.test.ts    # in-memory fake store: record() persists + does nothing external
        config.test.ts    # loadConfig rejects bad config, freezes good config
    cli/                  # COMPOSITION ROOT — only place adapters + process.env live
      package.json        # @maios/cli, bin: { "maios": "./dist/bin/maios.js" }, deps: { @maios/core }
      tsconfig.json       # extends base, references ../core
      src/
        bin/maios.ts      # entrypoint: parse version|status, print, exit codes
        adapters/
          json-file-outbox-store.ts  # implements OutboxStore via fs/promises (fs lives ONLY here)
          system-clock.ts            # implements Clock
        composition.ts    # buildApp(): loadConfig(process.env) + adapters -> core Outbox
  apps/
    web/                  # PLACEHOLDER ONLY
      package.json        # @maios/web, private, no build script, no framework deps
      README.md           # "Not implemented in B0. Headless-first; web shell in a later brick."
```

Build wiring: root `npm run build` runs `prebuild` (the scanner) then
`tsc -b tsconfig.json` (compiles core then cli via references; web omitted).
`npm install` resolves all three workspaces; web pulls nothing.

---

## 4. Component design

### 4.1 Config boundary (core/src/config/)
- `MaiosConfig` — readonly type, e.g.
  `{ env: 'development'|'test'|'production'; outboxStorePath: string; appVersion: string }`.
- `loadConfig(rawEnv: Record<string,string|undefined>): MaiosConfig` — pure,
  validates with hand-written plain-TS guards, returns `Object.freeze`d config,
  throws `ConfigError` aggregating all invalid keys. Never reads `process.env`.
- `cli/src/composition.ts` is the only caller: `loadConfig(process.env)`.

### 4.2 Outbox (recording-only; execution unrepresentable)
- `contracts/outbox.ts`:
  - `OutboxIntentKind` — descriptive labels only
    (`'email' | 'message' | 'publish' | 'booking' | 'campaign' | 'payment' | 'press_release'`).
  - `NewOutboxIntent { kind; summary; payload: Readonly<Record<string,unknown>> }`.
  - `OutboxEntry extends NewOutboxIntent` with `readonly id`, `readonly recordedAt`
    (from injected `Clock`), `readonly status: 'recorded'` — the ONLY literal.
    No transport fields (no url/recipient/credentials), no terminal-action status.
- `ports/outbox-store.port.ts`: `OutboxStore { append(entry): Promise<void>;
  list(): Promise<readonly OutboxEntry[]> }` — append/list only; no
  send/flush/dispatch/execute.
- `outbox/outbox.ts`: `Outbox` class, constructor injects `store` + `clock`;
  `record(intent)` builds the entry and calls `store.append` (its only effect),
  returns the entry; `pending()` returns `store.list()`. No execute path anywhere
  in the type graph.
- Adapter: `cli/src/adapters/json-file-outbox-store.ts` implements `OutboxStore`
  via `fs/promises` read-modify-write of a JSON array at `config.outboxStorePath`.
- Core ships an in-memory fake of `OutboxStore` for tests (SC-4).

### 4.3 CLI shell (cli/src/bin/maios.ts)
- Real bin (`bin.maios -> dist/bin/maios.js`) parsing `version` | `status`,
  printing output and exiting with status codes (wiring proof only).
- Framed as a **versioned contract** (version/status now, more verbs later) so a
  future n8n Execute Command node can invoke it programmatically (US-4). No n8n
  or transport code is pre-wired in B0.1.

### 4.4 Web shell (apps/web)
- Placeholder only: `package.json` (private, no build) + README stating it is not
  implemented in B0. Excluded from the solution tsconfig references.

---

## 5. Anti-scope wall — placement & hardening

- **Location:** `scripts/check-anti-scope.mjs` at repo root, zero third-party
  deps (spec §8). Wired as `npm run check:anti-scope` AND as `prebuild`, so
  `npm run build` cannot complete without passing.
- **Structural leg (primary, un-bypassable):** core imports no I/O. Denylist
  covers network (`node:http(s)`, `net`, `dgram`, `dns`, `tls`, `fetch`,
  `undici`, `axios`, `got`, `node-fetch`), email (`nodemailer`, `@sendgrid`,
  `smtp*`, `mailgun`, `ses`), process (`child_process`, `node:child_process`,
  `cluster`, `worker_threads`), and filesystem (`fs`, `node:fs`,
  `node:fs/promises`). Core receives I/O only via injected ports.
- **Config-boundary leg (graft):** the same scan flags any `process.env` under
  `packages/core/src` (FR-2 resolution).
- **Scanner hardening:**
  - Match bare + `node:`-prefixed specifiers; substring/token backstop.
  - Ban non-literal `require()` / `import()` arguments in core (closes
    string-concatenation obfuscation).
  - Self-guards: assert denylist is non-empty AND that it visited > 0 files
    (so emptying/deleting core to force a green run also fails).
  - Assert `@maios/core/package.json` `dependencies` is empty (closes the
    install/transitive vector).
- **Teeth regression test:** a fixture introduces a forbidden import into a temp
  file and asserts the scanner exits non-zero (proves SC-3 actually bites);
  clean tree exits 0.

---

## 6. Governance mapping

- **GR-1 (Art. 2):** core has zero external-I/O capability — enforced by the
  scanner denylist + capability injection (§5).
- **GR-2 (Art. 2 + outbox):** any external-world action is only an `OutboxEntry`
  recorded to the JSON store; no execute path exists (§4.2).
- **GR-3 (Art. 6.2):** the anti-scope check is a HARD gate wired as `prebuild`;
  build fails if it fails. No derogation.
- **GR-4 (CLAUDE.md):** all files, code, and artifacts in English.
- **GR-5 (Art. 7):** guards (clean-code / test / docs) attach in a later brick;
  B0.1 introduces the first mechanical gate (anti-scope) only.

---

## 7. Build order (each step independently checkable)

1. **Root scaffolding** — root `package.json` (workspaces + scripts incl.
   `prebuild -> check:anti-scope`), `tsconfig.base.json`, solution `tsconfig.json`
   (references core + cli only). Verify `npm install` resolves all three
   workspaces (SC-1).
2. **Scanner first** (wall before code, per §1) — write
   `scripts/check-anti-scope.mjs`: denylist incl. fs, `process.env`-in-core rule,
   non-literal-import ban, self-guards, zero-deps assertion. Verify it exits 0 on
   the empty/clean tree.
3. **core contracts + ports** — data shapes + interfaces only.
4. **core config** — `schema.ts` + pure `loadConfig` (plain-TS guards);
   `config.test.ts` (rejects bad config, freezes good config).
5. **core outbox** — `Outbox` class + in-memory fake; `outbox.test.ts` asserts
   `record()` persists and does nothing external (SC-4); `index.ts` public
   surface (documents fs-lives-in-adapters rule).
6. **Scanner teeth test** — fixture proving non-zero exit on a forbidden import
   (SC-3).
7. **cli** — `composition.ts` (`loadConfig(process.env)` + adapters), JSON-file
   store + system clock adapters, `bin/maios.ts` (version|status with exit codes).
   Verify `maios` runs (SC-5).
8. **apps/web placeholder** — `package.json` (private, no build) + README;
   confirm excluded from solution references.
9. **Full gate run** — `npm run build` (triggers prebuild scanner) -> `tsc -b`
   compiles core then cli (SC-2); `npm test` (SC-4); `npm run check:anti-scope`
   standalone (SC-3); English-only review (SC-6).

---

## 8. Success-criteria traceability

| Criterion | Satisfied by |
|-----------|--------------|
| SC-1 — `npm install` resolves workspaces | Step 1 (root scaffolding) |
| SC-2 — `npm run build` compiles core + cli, no TS errors | Step 9 (`tsc -b` via references) |
| SC-3 — anti-scope exits 0 clean / non-zero on forbidden import | Steps 2 + 6 (scanner + teeth test) |
| SC-4 — `npm test` incl. Outbox records, no external action | Step 5 (outbox test + in-memory fake) |
| SC-5 — `maios` prints version/status | Step 7 (cli bin) |
| SC-6 — no non-English file | Step 9 (English-only review) + CLAUDE.md |

---

## 9. Residual risks / notes for later bricks

- **No non-skippable merge gate in B0.1.** The wall runs via `prebuild` and
  `npm run check:anti-scope`, not a required CI status check (spec §2 defers
  hooks/CI). Flag for the later guard-hooks brick to add a required CI check.
- **CLI stdout format unspecified.** version/status emit human-readable text;
  an n8n node parsing CLI output (vs reading the JSON store) would need a later
  output-format brick. Low impact for B0.1; note for B1+.
- **Text-scanner residual blind spot.** Even with capability-starvation, the
  text scanner can be fooled by novel obfuscation; the structural injection leg
  is what ultimately holds. Keep both the non-literal-import ban and the teeth
  regression test.

---

## 10. Out of scope (unchanged from spec §2)

No deliverable-production logic; no web UI implementation; no CLI verbs beyond
version/status; no network/email/publishing/payment/scheduling code; no outbox
dispatch/execution path; no guard hooks wired into settings.json (later brick).
