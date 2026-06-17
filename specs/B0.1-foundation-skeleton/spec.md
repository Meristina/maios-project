# Spec — B0.1 Foundation Skeleton

brick: B0.1
status: draft (amended 2026-06-17 — rev 2: FR-2/FR-3/FR-4 reconciled with plan A3)
depends-on: constitution v1.0.1
route: heavy (foundation + sensitive surface: governance, anti-scope)

---

## 1. Scope

Establish the minimal, identity-defining foundation of MAIOS:

1. A TypeScript monorepo skeleton with three boundaries: core, cli, web (shell only).
2. A single typed configuration boundary inside core.
3. The anti-scope wall in code: a mechanical check that core holds zero
   external-I/O capability, plus an outbox that records external-world
   intents without ever executing them.

This brick lays the wall first (per the build philosophy) so that no later
brick can bypass it by accident.

---

## 2. Anti-scope (what this brick does NOT do)

- No deliverable-production logic (that is B1).
- No web UI implementation — apps/web is a declared placeholder only.
- No real CLI commands beyond version / status (wiring proof only).
- No network, email, publishing, payment, or scheduling code anywhere.
- No outbox dispatch/execution path — recording intents only.
- No guard hooks wired into settings.json yet (a later brick).

---

## 3. User stories

- US-1 — As the agency, I want core, cli, and web cleanly separated,
  with web declared but empty, so the architecture is headless-first.
- US-2 — As a developer, I want one typed config boundary so no module reads
  environment or secrets directly.
- US-3 — As governance (Rakib), I want the anti-scope wall enforced
  mechanically, so core cannot perform an external action even if someone
  writes code that tries.
- US-4 — As a future n8n workflow, I want a maios CLI entry point so MAIOS
  can be triggered programmatically later.

---

## 4. Functional requirements

- FR-1 — Monorepo via npm workspaces: packages/core, packages/cli,
  apps/web. All TypeScript. npm run build compiles core and cli.
- FR-2 — Config boundary: core defines and validates configuration in one
  place — the MaiosConfig type and a pure loadConfig() live in
  packages/core/src/config/. core never reads process.env; loadConfig() takes
  the raw environment as an argument and returns a typed, frozen object. cli is
  the single read site: cli/composition.ts reads process.env and passes the raw
  values into loadConfig(). No other module reads process.env, and the
  anti-scope scanner forbids process.env anywhere in packages/core/src to prove
  the separation.
- FR-3 — Anti-scope check (static): scripts/check-anti-scope.mjs scans
  packages/core/src for imports of forbidden capabilities
  (network, email, child_process, and filesystem: fs / node:fs /
  node:fs/promises) and exits non-zero on any match. Wired as
  npm run check:anti-scope. Filesystem is forbidden in core because the JSON
  store lives only in a cli adapter (fs-lives-in-adapters); core reaches
  persistence solely through the injected OutboxStore port.
- FR-4 — Outbox: a typed OutboxEntry contract and Outbox.record() that
  persists an intent to a local store behind an interface. The outbox has no
  execute path; recording an intent performs no external action. Read-only
  access (Outbox.pending() / OutboxStore.list()) exists solely to serve the
  US-4 n8n read seam — it enumerates recorded intents and still provides no
  execute/dispatch path.
- FR-5 — CLI shell: a maios command that runs and prints version/status,
  proving the core-cli wiring.
- FR-6 — Web shell: apps/web exists as a placeholder with a README stating
  it is not implemented in B0. No framework, no build in B0.1.

---

## 5. Governance requirements

- GR-1 (Art. 2) — core contains zero external-I/O capability; enforced by FR-3.
- GR-2 (Art. 2 + outbox) — any external-world action is represented only as an
  outbox intent, never executed (FR-4).
- GR-3 (Art. 6.2) — the anti-scope check is a HARD gate: build/commit fails if
  it fails. No derogation.
- GR-4 (CLAUDE.md) — all files, code, and artifacts in English.
- GR-5 (Art. 7) — guards (clean-code / test / docs) attach in a later brick;
  B0.1 introduces the first mechanical gate (anti-scope).

---

## 6. Success criteria (mechanical — run before commit)

- SC-1 — npm install succeeds at root (workspaces resolve).
- SC-2 — npm run build compiles core and cli with no TypeScript errors.
- SC-3 — npm run check:anti-scope exits 0 on the clean tree, and exits
  non-zero when a forbidden import is introduced into core.
- SC-4 — npm test passes, including a test asserting Outbox.record()
  stores an intent and performs no external action.
- SC-5 — maios runs and prints version/status.
- SC-6 — No non-English file in the repo (CLAUDE.md convention; review-checked).

---

## 7. Resolved clarifications

- CL-1 — Package manager: npm workspaces.
- CL-2 — Outbox persistence: small JSON-file store behind an interface.
- CL-3 — Node baseline: Node >=23.6 — native TS type-stripping lets `node --test` discover and run `.ts` tests without a custom loader.

## 8. Structural decisions

- Contracts live in core/src/contracts/ (not a separate package in B0.1).
- The anti-scope check is a transparent in-house script, not a third-party tool.
