# Spec — B0.5 Remote + CI

> Closes the CI half of F3: the mechanical gate runs server-side on a protected target;
> a red check blocks the merge. The wall moves from locally-held to mechanically
> non-bypassable (for non-admins).

- Brick: B0.5-remote-ci
- Builds on: B0.4 (and the full foundation/B0 chain)
- Branch: foundation/B0 (this brick establishes the protected target it lands onto)
- Constitution: v1.0.1 · Closes: F3 CI half (open debt since B0.2)
- Status: DRAFT — host-agnostic; provider chosen at plan (§8.1)

## 1. Objective
B0.2 made the anti-scope wall a hard gate at commit time via a local git hook, but
documented an open gap (F3): `--no-verify` bypasses a local hook, so the guarantee is not
enforceable without a server-side check on a remote. B0.5 closes that half: a CI pipeline
runs the full mechanical gate on every change proposed to a protected target branch, and a
failing check blocks the merge. The wall becomes mechanically non-bypassable for the normal
(non-admin) path, not merely discipline + a skippable hook.

## 2. Scope
### 2.1 In scope
- A protected canonical target branch on a remote, reachable only through a reviewed/checked
  path (PR/MR), not direct push (for non-admins).
- A CI pipeline, defined as a tracked in-repo artifact, that runs the full mechanical gate on
  every change proposed to the protected branch.
- A required status check binding: a red gate blocks merge into the protected branch.
- The accumulated foundation/B0 chain becomes the basis of the protected branch as the first
  use of the new model (§8.2 covers landing mechanics).
### 2.2 Out of scope (exclusions)
- Deployment / release / CD — the pipeline is GATE-ONLY, never ships anything.
- Guards (clean-code/test/docs) in CI — judgment skills, no runnable command; they stay a
  human/Guardian responsibility (F3 closes the MECHANICAL half only).
- Secrets / credentialed integrations — the gate is install+build+test+scan; no secret needed.
- Multi-environment or build matrices beyond the single pinned Node baseline.
- Replacing the B0.2 local hook — CI is its server-side complement, not a replacement.
- Fixing the host/provider in the spec — host-agnostic; bound at plan (§8.1).

## 3. Functional Requirements
- FR-1 — A protected target branch MUST exist on a remote such that, for non-admins, changes
  land only via a reviewed/checked path (PR/MR), never direct push.
- FR-2 — A CI pipeline MUST run, on every change proposed to the protected branch, the FULL
  mechanical gate: clean dependency install, build, the complete test suite, and the anti-scope scanner.
- FR-3 — A failing gate step (any of: install, build, test, anti-scope) MUST block the change
  from merging into the protected branch (required status check).
- FR-4 — The CI MUST invoke the SAME gate the repo runs locally — it re-runs the existing
  scripts (build, test, check:anti-scope), never a reimplemented or forked gate. No drift local↔CI.
- FR-5 — The CI MUST run on a Node version pinned to the repo baseline (the `engines` constraint,
  >= 23.6) so native type-stripping executes the .ts tests.
- FR-6 — The clean install MUST be reproducible from a committed lockfile (`npm ci`); a committed
  lockfile is a prerequisite (verify at plan; commit it if absent).
- FR-7 — The CI gate MUST NOT require or expose any secret/credential to run; no network egress
  beyond package install.
- FR-8 — The CI configuration MUST be a tracked, reviewable in-repo artifact. The only out-of-repo
  acts are the irreducible account-level operator steps (remote creation, branch-protection rules,
  requiring the check) — performed by the owner, not the implementer.

## 4. Key entities (contract-level)
- Protected target branch — canonical branch with required-check + no-direct-push (non-admin).
- CI pipeline definition — a tracked file (provider dialect bound at plan) invoking the repo's gate scripts.
- Required status check — the binding that makes a red gate block the merge.
- Operator setup — the account-level acts (remote, protection, require-check) the owner performs.

## 5. Success Criteria
- SC-1 (operational, owner-run on the live remote) — A change that introduces I/O into core
  (violates the wall), pushed on a PR/MR against the protected branch, makes the CI anti-scope step
  fail and the change UNMERGEABLE. (The real F3 closure proof.)
- SC-2 — A change that breaks the build or any test makes CI fail and blocks merge.
- SC-3 — A clean change passes every gate step and is mergeable (no false block).
- SC-4 — Direct push to the protected branch by a non-admin is rejected; only the reviewed path merges.
- SC-5 — CI runs on Node >= 23.6 and the .ts tests execute (type-stripping works in CI).
- SC-6 — The CI definition is a tracked repo file; no gate step depends on a secret.
- SC-7 — The CI gate invokes the same scripts as local (build, test, check:anti-scope) — no forked gate logic.
- SC-8 (honest limit, documented — NOT a failure) — A repo admin can still override branch protection.
  F3 is closed against non-admin bypass and local `--no-verify`, NOT against a determined admin. (R-note.)

## 6. Edge cases
- No committed lockfile — `npm ci` fails without one; committing the lockfile is a prerequisite (FR-6).
- Node baseline on runners — 23.x is current, not LTS; the runner must provision it (plan check).
- Required-check bootstrap — some hosts only allow requiring a check after it has run once on the repo;
  initial setup may need one pipeline run before the protection rule can require it (operator sequencing).
- Anti-scope scanner scope — the scanner targets core sources; confirm the new CI config at repo root
  does NOT trip it (it should not — CI config is not core).

## 7. Constitution alignment
- Art. 2 (wall) — CI adds repo infrastructure, not core I/O; the scanner's domain (core) is unchanged.
  This brick STRENGTHENS Art. 2 by enforcing the hard gate server-side.
- Art. 5 (build in bricks) — one brick on top of B0.4; no prior brick's code is modified.
- Art. 6.2 (gates) — the anti-scope HARD gate becomes mechanically enforced beyond the local hook.
- F3 — closes the CI half documented as deferred in B0.2.
- CLAUDE.md — this and all repo artifacts in English.

## 8. Open clarifications [NEEDS CLARIFICATION]
- 8.1 — Host / provider (GitHub+Actions / GitLab+CI / self-hosted). Resolved at PLAN; spec is
  host-agnostic. Convenience/maturity vs. control/sovereignty axis — an owner decision.
- 8.2 — RESOLVED (plan D-8). main becomes the canonical protected branch at the current foundation/B0
  HEAD; the foundation was already guarded brick-by-brick, so there is no giant re-validation PR. The
  inaugural use of the required check is the SC-1 acceptance test (a throwaway wall-violating PR).
  foundation/B0's stacking role ends; future bricks branch off main.

## 9. Inherited non-negotiables (B0.1–B0.4)
- The wall (Art. 2): no I/O in core; scanner at build and commit — now also in CI.
- Implementer never authors credentialed/account-level acts; those are owner operator steps.
- The CI artifact (in-repo) goes through the normal loop: implementer authors, Guardian reviews, Guardian lands.
- Guards remain a human/Guardian judgment layer, out of CI.
