# Plan — B0.2 Commit-Time Hard Gate

brick: B0.2
status: draft
based-on: spec.md (B0.2) + constitution v1.0.1 + B0.1 (anti-scope scanner)
approach: native git core.hooksPath + tracked .githooks/ — in-house, no third-party hook manager
route: heavy (sensitive surface: governance hard gate)

---

## 0. Chosen approach & rationale

This plan wires the **commit-side** half of the GR-3 hard gate by binding the
existing B0.1 scanner (`scripts/check-anti-scope.mjs`, invoked via
`npm run check:anti-scope`) to a git **pre-commit** hook.

Mechanism: a tracked `.githooks/pre-commit` POSIX-sh script, activated by
pointing `git config core.hooksPath` at the tracked directory. This is chosen
over `.git/hooks` (untracked, not reviewable, not version-controlled) and over
husky/lefthook/pre-commit-framework (spec §2; B0.1 §8 — in-house and
transparent only, no third-party hook manager, no added runtime/dev dep).

The scanner is reused **unchanged**: the hook is a thin invoker that runs
`npm run check:anti-scope` and propagates its exit code. No new scanner rules,
no new guard skills, no test/build/guard execution in the hook (spec §2, D-2 —
scoped and fast). Nothing is added to `packages/core` (GR-3 — the hook is
dev tooling outside core).

**Honest limit carried forward (GR-2 / SC-4):** a local pre-commit hook is
bypassable with `git commit --no-verify` and is not applied automatically on
clone (git requires the explicit `core.hooksPath` setup, D-3). This brick closes
only the **local** half of the F3 deferral. The non-bypassable guarantee
requires a CI required-status check, which is impossible until a remote exists
and is therefore deferred to a later brick. This limitation is stated plainly in
the spec (GR-2), demonstrated by SC-4, and documented in the README — it is real
and visible, not hidden.

---

## 1. The hook script (.githooks/pre-commit)

POSIX-sh (`#!/bin/sh`), executable bit set and tracked (FR-4). Behavior:

1. Print a one-line banner that this is the Art. 2 commit-time hard gate.
2. Run `npm run check:anti-scope` (the only command the hook runs — FR-2, D-2).
3. Capture its exit code and `exit` with that exact code:
   - exit 0 → hook prints nothing further; commit proceeds (SC-3).
   - non-zero → hook prints a clear blocking message naming the violation
     (the scanner already prints `anti-scope: <file>:<line> forbidden ... import`
     and a `HARD gate failed (Constitution Art. 2)` summary) plus a line stating
     this is the Art. 2 hard gate and that the commit is aborted; then `exit`
     with the scanner's non-zero code so git aborts the commit (SC-2).
4. No derogation path, no `--force` flag, no env-var escape inside the hook
   (GR-1 — hard gate, no deviation).

Sketch (illustrative, not final code):

```sh
#!/bin/sh
# MAIOS commit-time hard gate — Constitution Article 2 (anti-scope wall).
# Runs the B0.1 anti-scope scanner ONLY (spec B0.2 §2, D-2). No tests/build/guards.
echo "MAIOS pre-commit: Article 2 anti-scope hard gate"
npm run --silent check:anti-scope
code=$?
if [ "$code" -ne 0 ]; then
  echo "BLOCKED: anti-scope violation above. Constitution Art. 2 hard gate — commit aborted." >&2
  echo "(Known local-hook limit: 'git commit --no-verify' bypasses this; CI gate deferred until a remote exists.)" >&2
  exit "$code"
fi
exit 0
```

The hook is POSIX-sh (not bash) for portability; uses `$?` capture and `[ ]`
test only (FR-4). The scanner is run via `npm run` (not a direct node path) so
the hook stays decoupled from the scanner's location and reuses the script
defined in B0.1.

---

## 2. Activation (npm run setup:hooks)

A single npm script wraps the one-time activation (FR-3, D-3):

```json
"setup:hooks": "git config core.hooksPath .githooks"
```

- Runnable once per clone: `npm run setup:hooks`.
- After it runs, `git config core.hooksPath` returns `.githooks` (SC-1).
- Git does **not** auto-apply `core.hooksPath` on clone (D-3), so this step is
  mandatory per clone and is documented as such (US-2).
- No husky/postinstall auto-wiring (spec §2): activation is explicit and
  visible, never silent.

---

## 3. README documentation

A repo-root `README.md` (does not yet exist) gains a **"Commit-time hard gate"**
section documenting (FR-3, US-2, GR-2):

- What the gate is (Art. 2 anti-scope wall enforced at commit time via the B0.1
  scanner).
- Activation: run `npm run setup:hooks` once after cloning; verify with
  `git config core.hooksPath` → `.githooks`.
- The scope: the hook runs the anti-scope scanner only — not tests/build/guards.
- The stated limitation (GR-2): `git commit --no-verify` bypasses local hooks,
  and the hook is not auto-applied on clone; a non-bypassable CI gate is deferred
  until a remote exists. This is the local half of F3 only.

If creating a full README is judged out of scope for this brick, the same
content is added to a `README.md` stub whose only required section for B0.2 is
this gate documentation; later bricks extend it. (Decision recorded as R-2 below.)

---

## 4. Affected files

| File | Change | Trace |
|------|--------|-------|
| `.githooks/pre-commit` | NEW — POSIX-sh hook, executable, tracked | FR-1, FR-2, FR-4 |
| `package.json` | EDIT — add `"setup:hooks"` script | FR-3 |
| `README.md` | NEW (or stub) — "Commit-time hard gate" section | FR-3, GR-2, US-2 |

Explicitly **unchanged** (GR-3, SC-5): `packages/core/**`,
`scripts/check-anti-scope.mjs`, and all scanner rules. The hook reuses the
scanner; it does not modify it.

---

## 5. Validation path (maps to SC-1..SC-5)

Run from a clean working tree:

1. `npm run setup:hooks` → then `git config core.hooksPath` prints `.githooks`
   (SC-1).
2. Stage a file under `packages/core/src` with a forbidden import (e.g.
   `import 'node:fs'`); `git commit` → hook runs scanner, scanner exits non-zero,
   hook prints the named violation + Art. 2 message, commit aborts (SC-2).
   (Use a throwaway staged fixture; unstage/discard after — no real core change.)
3. Stage a clean change; `git commit` → hook exits 0, commit proceeds (SC-3).
4. With the same forbidden-import staged commit, `git commit --no-verify` →
   commit succeeds, demonstrating the documented bypass (SC-4).
5. Confirm `.githooks/pre-commit` is tracked (`git ls-files .githooks`),
   executable (`git ls-files -s .githooks/pre-commit` shows mode `100755`), and
   English; confirm `git diff` touches no `packages/core` file and no scanner
   rule (SC-5).

All five are mechanical and run before any commit, per spec §6.

---

## 6. Governance mapping

- **GR-1 (Art. 6.2 / closes F3, local half):** anti-scope is now a HARD gate at
  commit time via the pre-commit hook; the hook has no derogation/escape path
  (§1).
- **GR-2 (honest-limits):** the `--no-verify` bypass and the non-auto-apply on
  clone are stated in the spec, demonstrated by SC-4, and documented in README
  (§3); CI gate explicitly deferred until a remote exists.
- **GR-3 (Art. 2):** the hook is dev tooling outside `packages/core`; it adds no
  external-I/O capability to core and does not touch the scanner (§4).
- **GR-4 (CLAUDE.md):** the hook, the npm script, and the README section are all
  in English.

---

## 7. Risks / constraints

- **R-1 — `--no-verify` bypass (accepted, documented).** Inherent to all local
  pre-commit hooks. Not a defect of this brick; closing it requires CI (deferred,
  GR-2). Surfaced in spec GR-2, SC-4, and README — not hidden.
- **R-6 — working-tree scan, not the git index (accepted, documented).** The
  hook runs the anti-scope scanner against the **working tree** (the on-disk
  files under `packages/core/src`), not the staged git index. A partially-staged
  commit could therefore pass or fail based on disk state rather than exactly
  what is staged (e.g. a forbidden import on disk but unstaged would still block;
  a staged forbidden import temporarily stashed on disk would not). This is an
  accepted limitation for B0.2 — paired here with R-1 so both honest-limits are
  stated together. Index-precise scanning (stash unstaged → scan → restore) is
  deferred to a future brick if partial-commit risk becomes real.
- **R-2 — README does not yet exist.** FR-3 requires README documentation. Plan
  decision: create a minimal `README.md` whose B0.2-required content is the
  "Commit-time hard gate" section; later bricks extend it. Keeps FR-3 satisfiable
  without scope creep into full project docs.
- **R-3 — clone does not auto-activate (D-3).** Mitigated by documenting the
  one-time `npm run setup:hooks` step (FR-3, US-2). A `postinstall` auto-wire is
  deliberately rejected (spec §2 — no silent activation, no husky-style magic).
- **R-4 — POSIX-sh portability.** The hook avoids bashisms (uses `[ ]`, `$?`,
  `#!/bin/sh`) so it runs under dash/sh on contributor machines (FR-4).
- **R-5 — scanner location coupling.** The hook calls `npm run check:anti-scope`
  rather than a hard-coded node path, so a future relocation of the scanner does
  not break the hook as long as the npm script name is stable.

---

## 8. Out of scope (unchanged from spec §2)

No husky/third-party hook manager; no CI pipeline; no new guard skills; no new
scanner rules; no test/build/guard execution in the hook; no change to
`packages/core` or the scanner; no deliverable-production logic.
