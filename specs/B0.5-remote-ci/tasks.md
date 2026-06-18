# Tasks — B0.5 Remote + CI

> Implementer authors ONLY the in-repo artifact (P1). Operator setup (P2) and acceptance (P3) are owner
> steps, out of T2's hands. Adopt spec + plan as the single source of truth. Do NOT commit.

## P0 — bind (verification gate; no production code)
- T-1 Confirm: a committed package-lock.json exists at repo root (A-1); the exact Node baseline in
  package.json `engines` (A-4); gate script names build/test/check:anti-scope (A-2); the anti-scope scanner
  scans core only and ignores .github/ (A-3). If the lockfile is absent -> proceed to T-3. STOP-and-report
  any other surprise. Validate: findings note, no code.

## P1 — author the CI artifact (T2)
- T-2 Create .github/workflows/ci.yml: trigger `pull_request` to the protected branch (main); one job
  `gate` on ubuntu-latest; steps in order — checkout (current major), setup-node (current major) pinned to
  the P0 Node baseline, `npm ci`, `npm run build`, `npm test`, `npm run check:anti-scope`;
  `permissions: contents: read`; `concurrency` cancel-in-progress; no secrets. [FR-2,3,4,5,7]
  Validate: YAML parses; run actionlint if available; steps invoke the existing scripts verbatim (no forked logic).
- T-3 (conditional, A-1) If P0 found no lockfile: generate package-lock.json (`npm install` once, no dep
  changes) and stage it for the chain. If a lockfile exists, SKIP. [FR-6] Validate: `npm ci` would succeed against it.

## P2 — operator setup (OWNER, out-of-repo, not T2)
- T-4 Create the private GitHub remote (no auto-init); add origin; push foundation/B0. [FR-8]
- T-5 Establish main at foundation/B0 HEAD (same SHA). [D-8]
- T-6 Bootstrap: run `gate` once (throwaway PR or workflow_dispatch) so the check is seen. [R-2]
- T-7 Protect main: require PR, require the `gate` check, no direct push for non-admins. [FR-1,3; SC-4]

## P3 — acceptance on the live remote (OWNER; the F3-closure proof)
- T-8 Push a throwaway change that introduces I/O into core (wall violation) on a PR to main -> confirm the
  anti-scope step fails and the PR is UNMERGEABLE. Then discard the branch. [SC-1]
- T-9 Open a clean PR -> confirm every gate step passes and it is mergeable (no false block); a
  build/test-breaking variant must also block. [SC-2, SC-3]
- T-10 Attempt a direct push to main as a non-admin -> confirm rejection. [SC-4]

## Traceability
- FR-1->T-7 · FR-2->T-2 · FR-3->T-2,T-7 · FR-4->T-2 · FR-5->T-1,T-2 · FR-6->T-1,T-3,T-2 · FR-7->T-2 · FR-8->T-2,T-4
- SC-1->T-8 · SC-2->T-9 · SC-3->T-9 · SC-4->T-7,T-10 · SC-5->T-2 · SC-6->T-2 · SC-7->T-2 · SC-8->R-1 (documented limit)
