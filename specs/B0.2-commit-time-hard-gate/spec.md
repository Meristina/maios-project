# Spec — B0.2 Commit-Time Hard Gate

brick: B0.2
status: draft
depends-on: constitution v1.0.1, B0.1 (anti-scope scanner)
route: heavy (sensitive surface: governance hard gate)

---

## 1. Scope

Close the commit-side half of the GR-3 hard gate (the F3 deferral from B0.1).

Wire a tracked, repo-local git pre-commit hook that runs the existing
anti-scope scanner and BLOCKS the commit if the scanner exits non-zero.
The hook travels with the repo via core.hooksPath, so any clone enforces
the wall at commit time after a single setup step.

---

## 2. Anti-scope (what this brick does NOT do)

- No husky or third-party git-hook manager (B0.1 section 8: in-house, transparent only).
- No CI pipeline (there is no remote yet — that is a later brick).
- No new guard skills and no new scanner rules (reuses B0.1's scanner unchanged).
- The hook runs ONLY check:anti-scope — not the test suite, not the build,
  not the guards. It stays fast and scoped to the GR-3 hard gate.
- No deliverable-production logic (that is B1).

---

## 3. User stories

- US-1 — As governance (Rakib), I want a commit that introduces an external-I/O
  capability into core to be rejected at commit time, so the Art. 2 wall is
  enforced even when a developer skips the build.
- US-2 — As a developer cloning the repo, I want one documented setup command
  to activate the hook, so enforcement is reproducible and not machine-specific.
- US-3 — As a maintainer, I want the hook tracked in the repo, so it is
  reviewable and version-controlled like any other governance artifact.

---

## 4. Functional requirements

- FR-1 — A tracked hook directory (.githooks/) committed to the repo,
  containing a pre-commit hook. The repo is NOT configured by editing
  .git/hooks (untracked); enforcement is via core.hooksPath pointing at the
  tracked directory.
- FR-2 — The pre-commit hook runs npm run check:anti-scope and exits with
  the scanner's exit code: commit proceeds on 0, commit is aborted on non-zero,
  with a clear message naming the violation and that this is the Art. 2 hard gate.
- FR-3 — A single setup step activates the hook: git config core.hooksPath
  .githooks, wrapped as an npm script (npm run setup:hooks), runnable once per
  clone. Documented in README.
- FR-4 — The hook is POSIX-sh; executable bit set and tracked.

---

## 5. Governance requirements

- GR-1 (Art. 6.2 / closes F3) — the anti-scope check is now a HARD gate at
  commit time, not only at build time. No derogation path in the hook.
- GR-2 (honest-limits) — the spec states that a local pre-commit hook is
  bypassable with git commit --no-verify; the non-bypassable guarantee
  requires CI, deferred until a remote exists. This brick closes the LOCAL
  half of F3 only.
- GR-3 (Art. 2) — the hook adds no external-I/O capability to core; it is a
  dev-tooling artifact outside packages/core, invoking the existing scanner.
- GR-4 (CLAUDE.md) — all files and messages in English.

---

## 6. Success criteria (mechanical — run before commit)

- SC-1 — After npm run setup:hooks, git config core.hooksPath returns .githooks.
- SC-2 — A staged commit containing a forbidden import in packages/core/src
  is REJECTED by the hook (commit aborts, non-zero, violation named).
- SC-3 — A staged clean commit is ACCEPTED (hook exits 0, commit proceeds).
- SC-4 — git commit --no-verify bypasses the hook on the same forbidden-import
  commit — demonstrated and documented as the known local-hook limitation
  (proves GR-2 is real, not hidden).
- SC-5 — The hook file is tracked, executable, and in English; no change to
  packages/core or the scanner itself.

---

## 7. Resolved decisions

- D-1 — Hook mechanism: native git core.hooksPath + tracked .githooks/, no husky.
- D-2 — Hook scope: anti-scope scanner only (not tests/build/guards), for speed.
- D-3 — Activation: explicit one-time npm run setup:hooks per clone
  (git does not auto-apply hooksPath on clone).
