# Tasks — B0.2 Commit-Time Hard Gate

brick: B0.2
status: draft
based-on: spec.md + plan.md (B0.2) + constitution v1.0.1
ordering: hook → activation → docs → validation (gate artifact before its wiring)

Each task is file-specific and independently validatable where noted.
Trace columns map to spec FR/GR/US and success criteria SC-1..SC-5.

---

## T-1 — Create the tracked pre-commit hook

- **File:** `.githooks/pre-commit` (NEW)
- **Do:** Write a POSIX-sh (`#!/bin/sh`) hook that prints the Art. 2 banner,
  runs `npm run --silent check:anti-scope`, captures `$?`, and `exit`s with that
  exact code. On non-zero, print a clear blocking message naming the violation
  and stating this is the Art. 2 hard gate / commit aborted, then exit non-zero.
  No derogation/escape path. No tests, no build, no guards — scanner only.
- **Validate:** `sh .githooks/pre-commit` on a clean tree exits 0 and prints the
  banner; injecting a forbidden import (temp staged fixture) makes it exit
  non-zero with the named violation.
- **Trace:** FR-1, FR-2, FR-4, GR-1, GR-3, GR-4 → SC-2, SC-3

## T-2 — Set the executable bit on the hook and track it

- **File:** `.githooks/pre-commit` (mode)
- **Do:** `chmod +x .githooks/pre-commit` and stage it so git records mode
  `100755`. Confirm the file is tracked (not gitignored).
- **Validate:** `git ls-files -s .githooks/pre-commit` shows mode `100755`;
  `git ls-files .githooks` lists the hook.
- **Trace:** FR-1, FR-4, GR-3 → SC-5

## T-3 — Add the setup:hooks npm script

- **File:** `package.json` (EDIT — `scripts`)
- **Do:** Add `"setup:hooks": "git config core.hooksPath .githooks"`. No
  postinstall auto-wire; activation stays explicit (spec §2, D-3).
- **Validate:** `npm run setup:hooks` then `git config core.hooksPath` prints
  `.githooks` (SC-1).
- **Trace:** FR-3, GR-1, GR-4 → SC-1

## T-4 — Document the gate in the README

- **File:** `README.md` (NEW or stub — "Commit-time hard gate" section)
- **Do:** Document: what the gate is (Art. 2 anti-scope at commit time);
  one-time activation `npm run setup:hooks` + verification; scope = scanner only;
  and the stated limitation (GR-2) — `git commit --no-verify` bypasses it and the
  hook is not auto-applied on clone; non-bypassable CI gate deferred until a
  remote exists (local half of F3 only). English only.
- **Validate:** README contains the activation command and an explicit
  `--no-verify` / CI-deferred limitation statement.
- **Trace:** FR-3, GR-2, GR-4, US-2 → SC-1 (documented), SC-4 (documented)

## T-5 — Verify activation (SC-1)

- **Do:** Run `npm run setup:hooks`; assert `git config core.hooksPath` ==
  `.githooks`.
- **Validate:** Output equals `.githooks`.
- **Trace:** FR-3, US-2 → SC-1

## T-6 — Verify rejection of a forbidden-import commit (SC-2)

- **Do:** Stage a throwaway file under `packages/core/src` containing a forbidden
  import (e.g. `import 'node:fs'`); attempt `git commit`. Confirm the hook runs
  the scanner, the scanner names the violation, the Art. 2 message prints, and the
  commit aborts non-zero. Unstage/discard the fixture afterward (no real core
  change — SC-5).
- **Validate:** Commit is aborted; scanner violation line + Art. 2 message shown.
- **Trace:** FR-2, GR-1, US-1 → SC-2

## T-7 — Verify acceptance of a clean commit (SC-3)

- **Do:** Stage a clean change (e.g. the README/hook themselves); `git commit`.
  Confirm the hook exits 0 and the commit proceeds.
- **Validate:** Commit succeeds; hook exited 0.
- **Trace:** FR-2 → SC-3

## T-8 — Demonstrate and record the --no-verify bypass (SC-4)

- **Do:** With the same forbidden-import staged commit from T-6, run
  `git commit --no-verify`; confirm the commit succeeds (hook skipped). Confirm
  the README documents this as the known local-hook limitation (T-4). Discard the
  bypass commit afterward.
- **Validate:** `--no-verify` commit succeeds; limitation is documented (GR-2
  proven real, not hidden).
- **Trace:** GR-2 → SC-4

## T-9 — Verify no change to core or scanner (SC-5)

- **Do:** Inspect the brick's diff: confirm it touches only `.githooks/pre-commit`,
  `package.json` (scripts), and `README.md`; no file under `packages/core` and no
  change to `scripts/check-anti-scope.mjs` or its rules. Confirm the hook is
  tracked, mode `100755`, and English.
- **Validate:** `git diff --name-only` lists only the three affected files; hook
  is executable, tracked, English.
- **Trace:** FR-1, FR-4, GR-3, GR-4 → SC-5

---

## Traceability matrix

| Success criterion | Covered by |
|-------------------|------------|
| SC-1 — setup:hooks sets core.hooksPath=.githooks | T-3, T-5 |
| SC-2 — forbidden-import commit rejected | T-1, T-6 |
| SC-3 — clean commit accepted | T-1, T-7 |
| SC-4 — --no-verify bypass demonstrated + documented | T-4, T-8 |
| SC-5 — hook tracked/executable/English; core+scanner unchanged | T-2, T-9 |

| Functional/Governance req | Covered by |
|---------------------------|------------|
| FR-1 tracked .githooks/ hook | T-1, T-2 |
| FR-2 runs check:anti-scope, propagates exit code + message | T-1, T-6, T-7 |
| FR-3 setup:hooks script + README | T-3, T-4 |
| FR-4 POSIX-sh, executable, tracked | T-1, T-2 |
| GR-1 hard gate, no derogation | T-1, T-3, T-6 |
| GR-2 honest limit (--no-verify, CI deferred) | T-4, T-8 |
| GR-3 no I/O added to core; scanner untouched | T-9 |
| GR-4 English-only | T-1, T-3, T-4, T-9 |
| US-1 governance: core-I/O commit rejected | T-6 |
| US-2 developer: one documented setup command | T-4, T-5 |
| US-3 maintainer: hook tracked/reviewable | T-2 |
