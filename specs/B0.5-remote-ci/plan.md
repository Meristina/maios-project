# Plan — B0.5 Remote + CI

> Realizes the B0.5 spec on GitHub + Actions (fork 1). Server-side gate on a protected
> main; a red required check blocks the merge. Closes F3's CI half.

- Brick: B0.5-remote-ci · Builds on: B0.4 (full foundation/B0 chain) · Branch: foundation/B0
- Host: GitHub + GitHub Actions (fork 1 resolved) · Constitution v1.0.1 · Closes: F3 CI half
- Status: DRAFT (plan) — paired with tasks.md; chain commit after analyze.

## 1. Technical context
- Monorepo: npm workspaces, Node >= 23.6 (native type-stripping -> `node --test` runs .ts).
- Existing scripts (reused verbatim, FR-4): `npm run build` (prebuild anti-scope scanner + tsc -b),
  `npm test` (node --test), `npm run check:anti-scope`. Local pre-commit hook (B0.2) stays.
- Host: GitHub + Actions. The ONLY in-repo code artifact is `.github/workflows/ci.yml`
  (+ a committed `package-lock.json` if absent). No new runtime dependencies.
- Everything else is owner operator setup (remote, branch protection) + owner acceptance — out of repo,
  out of T2's hands (the wall philosophy: the implementer authors no credentialed/account act).

## 2. Approach (gate-only CI, same scripts as local)
A single workflow `ci.yml` defines one job `gate` that re-runs the repo's existing gate on every PR
targeting the protected branch. It ships nothing (no deploy/CD). The job, in order:
1. checkout (actions/checkout, current major)
2. setup-node (actions/setup-node, current major) pinned to the repo Node baseline (FR-5)
3. `npm ci` — clean install from the committed lockfile (FR-6)
4. `npm run build` — compiles; the prebuild anti-scope scanner runs here too
5. `npm test` — full suite (currently 68, 0 skipped)
6. `npm run check:anti-scope` — explicit, named step so a wall breach surfaces distinctly in the CI log (SC-1 readability)
Hardening: `permissions: contents: read` (least privilege, FR-7); `concurrency` with cancel-in-progress;
trigger `pull_request` against the protected branch only (the gate's job is to block proposals into main, FR-2/FR-3).
The required-status-check binding and no-direct-push are GitHub branch-protection settings configured
server-side by the owner (FR-8) — not expressible in the workflow file.

## 3. Design decisions
- D-1 GitHub Actions, one workflow file `.github/workflows/ci.yml`, one job. (fork 1)
- D-2 Trigger = `pull_request` to the protected branch. No push-to-all-branches (cost + the gate blocks
  proposals into main). `workflow_dispatch` optional for manual bootstrap runs (R-2).
- D-3 Node pinned in the workflow to the repo baseline; the EXACT version is read from `engines` in P0
  (do NOT hardcode from memory). 23.x is current, not LTS — setup-node provisions it from the Node registry (R-3).
- D-4 `npm ci` (not `npm install`) — reproducible, lockfile-driven; requires a committed lockfile (FR-6, T-1/T-3).
- D-5 CI invokes the EXISTING scripts verbatim (build/test/check:anti-scope) — no reimplemented gate, no drift (FR-4).
- D-6 Single runner, no matrix (out of scope §2). Original default `ubuntu-latest` — SUPERSEDED by D-10 (self-hosted).
- D-7 `permissions: contents: read`, no secrets referenced — the gate needs none (FR-7).
- D-8 Protected branch = `main`; foundation/B0 (never merged, stacked since B0.1) becomes main as the
  inaugural use of the model. main points at the current foundation HEAD (the chain was already guarded
  brick-by-brick) — NOT a giant re-validation PR. The first PR that exercises the required check is the
  SC-1 acceptance test. (resolves spec §8.2)
- D-9 Action versions pinned to current majors; the Guardian verifies the latest major at land (R-4) —
  do not assert a version from memory.
- D-10 (amendment, supersedes D-6's runner) Runner = `self-hosted` (owner's macOS M4) instead of
  `ubuntu-latest`. Driver: owner elects self-hosted to remove dependency on GitHub-hosted minutes
  (a billing/sovereignty choice). NOTE: this is contrary to R-5, which assessed hosted minutes as
  negligible — the switch is an owner preference, not a forced cost fix; recorded for traceability.
  Mandatory security guard travels with this decision — see R-6. The host stays GitHub (fork 1, D-1);
  only the execution surface moves. Node 23.6 pin (D-3/FR-5) is unchanged — setup-node provisions it on
  the self-hosted host; reproducibility caveat (macOS, not the clean ubuntu image) noted in R-6.

## 4. Files
- `.github/workflows/ci.yml` — NEW, the only code artifact (the gate workflow).
- `package-lock.json` — verify present at repo root (FR-6). If absent, generate + commit it within this
  brick (P0/T-3); `npm ci` cannot run without it.
- No core/cli source touched. No B0.1–B0.4 file touched (FR-4, Art. 5).

## 5. Operator setup sequence (OWNER, out-of-repo, GitHub-specific — NOT T2)
Performed by the owner with their GitHub account. T2 never does these.
1. Create a private GitHub repo (recommend WITHOUT auto-init, to avoid a divergent initial commit).
2. `git remote add origin <url>`; `git push -u origin foundation/B0`.
3. Establish `main` at the current foundation/B0 HEAD (push foundation/B0 also as main, or set default
   then fast-forward). main == foundation/B0 SHA; no divergence.
4. Bootstrap the check: run `gate` once (throwaway PR or workflow_dispatch) — GitHub only lets you
   *require* a status check after it has been seen (R-2).
5. Protect `main` (branch-protection rule or ruleset): require a PR before merging; require the `gate`
   check to pass; disallow direct pushes for non-admins.
6. From now on, bricks branch off `main` -> PR -> merge. foundation/B0's stacking role ends.

## 6. Phases
- P0 — bind: confirm lockfile presence (FR-6; if absent -> T-3), read the exact Node baseline from
  `engines`, confirm script names (build/test/check:anti-scope), confirm the anti-scope scanner targets
  core only and will NOT trip on `.github/`. STOP-and-report on any surprise.
- P1 — author `.github/workflows/ci.yml` per §2 (T-2); commit the lockfile if P0 found none (T-3).
- P2 — OWNER operator setup per §5 (T-4..T-7). Not T2; does not block the artifact-chain commit.
- P3 — OWNER acceptance on the live remote (T-8..T-10): the F3-closure proof.

## 7. Assumptions (verify in P0; STOP if false)
- A-1 a committed lockfile exists at repo root (else T-3 generates it within this brick).
- A-2 the gate scripts are named exactly build / test / check:anti-scope and run in a clean checkout.
- A-3 the anti-scope scanner's scan set is core sources; root-level `.github/` is outside it.
- A-4 the Node baseline in `engines` is a concrete `>=` floor a single CI pin can satisfy.

## 8. Risks / limitations (honest R-notes)
- R-1 (SC-8) a repo admin can override branch protection. F3 is closed against non-admin bypass and local
  `--no-verify`, NOT against a determined admin. Documented, not eliminated.
- R-2 required-check bootstrap: a check must run once before it can be *required*; operator step 4 sequences this.
- R-3 Node 23.x is current, not LTS; the runner must provision it via setup-node. If a future runner drops
  it, pin a still-available >=23.6 version.
- R-4 action versions (checkout/setup-node) drift; pin current majors and let the Guardian verify latest at land.
- R-5 CI minutes: a private repo has a free monthly quota; the gate is short. Negligible at this volume.
- R-6 (self-hosted exposure, from D-10) A self-hosted runner EXECUTES PR code on owner hardware — the
  single most-warned-against self-hosted pattern, and a direct tension with B0.5's purpose (the gate must
  not become a code-exec vector for the non-admins it constrains). In-repo mitigation: the `gate` job
  carries an `if` guard so it runs for `pull_request` ONLY when head repo == base repo — fork PRs never
  execute on the runner. Residual risk (a same-repo collaborator's branch PR) is bounded operator-side
  (P2): require workflow approval for non-trusted contributors and keep the runner non-privileged.
  Availability caveat: the required check passes only while the self-hosted host is online with the runner
  registered; if it is down, non-admin PRs are unmergeable (fail-closed — acceptable for a gate).
  Reproducibility caveat: execution moves off the clean `ubuntu-latest` image to macOS; the Node pin holds
  but the OS/toolchain is the owner's machine, not a pinned image.

## 9. Constitution re-check
Art. 2 OK — CI is repo infra, not core I/O; this brick STRENGTHENS the wall (server-side enforcement).
Art. 5 OK — one brick on B0.4; no prior code modified. Art. 6.2 OK — anti-scope hard gate now mechanical
beyond the local hook. F3 — CI half closed. English-only OK.
