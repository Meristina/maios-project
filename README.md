# MAIOS

MAIOS is a production machine for an agency's internal, review-ready
deliverables. It structures, researches, drafts, cites, traces, and prepares
review-ready deliverables. It performs no action toward the outside world
(Constitution Article 2 — the anti-scope wall).

The project constitution lives at `.specify/memory/constitution.md` and is the
single source of authority over all artifacts. All content in this repository
is in English (CLAUDE.md).

> This README is intentionally minimal in B0.2; later bricks extend it. The
> section below is the B0.2-required content.

## Commit-time hard gate

MAIOS enforces the Article 2 anti-scope wall at **commit time** via a tracked
git pre-commit hook. The hook runs the B0.1 anti-scope scanner
(`npm run check:anti-scope`) and **aborts the commit** if the scanner finds any
forbidden external-I/O capability in `packages/core/src` (network, email,
child process, or filesystem imports, plus direct host-environment access and
non-literal dynamic imports).

### One-time setup (after every clone)

Git does not auto-apply `core.hooksPath` on clone, so activate the hook once
per clone:

```sh
npm run setup:hooks
```

Verify it is active:

```sh
git config core.hooksPath   # prints: .githooks
```

The hook file lives at `.githooks/pre-commit` (tracked, executable, POSIX-sh),
so it is reviewable and version-controlled like any other governance artifact.

### Scope

The hook runs **only** the anti-scope scanner — not the test suite, not the
build, not the guards. It stays fast and scoped to the GR-3 hard gate
(spec B0.2 §2, D-2). The scanner itself is reused unchanged from B0.1.

### Known limitation (honest, not hidden)

A local pre-commit hook is **bypassable** with:

```sh
git commit --no-verify
```

This is inherent to all local git hooks, not a defect of this brick. The
**non-bypassable** guarantee requires a CI required-status check, which is
impossible until a remote exists and is therefore **deferred to a later
brick**. This brick closes only the **local** half of the F3 deferral
(spec GR-2). The `--no-verify` bypass is demonstrated by SC-4 and is stated
here plainly so it is visible, not hidden.

A second accepted limit: the hook scans the **working tree** (on-disk files
under `packages/core/src`), not the staged git index. A partially-staged
commit can therefore pass or fail based on disk state rather than exactly
what is staged. Index-precise scanning is deferred to a future brick if
partial-commit risk becomes real.
