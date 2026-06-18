# B0.3 Amendment 01 — makeDraftEnvelope (initial-state constructor)

- Date: 2026-06-18 · Branch: foundation/B0 · Authorized by: project owner (FR-4)
- Change: add a pure guarded factory `makeDraftEnvelope(id: EnvelopeId, family: Family): DraftEnvelope`
  to packages/core/src/contracts/deliverable-envelope.ts, surfaced via the existing
  `export *` from contracts/index.ts. One new test: test/contracts/make-draft-envelope.test.ts.

## Why
B0.3 declared `DraftEnvelope` as a type and consumed it (helpers take it as a parameter)
but exposed NO public way to construct one. This is a completeness gap in B0.3's own
guarded-factory pattern: `makeEnvelopeId`, `makeValidator`, and `makeTimestamp` all exist,
but the constructor for the lifecycle's initial state was missing. The gap was surfaced by
B0.4's `project()`, the first code that creates an envelope ex nihilo (from a genesis
record) rather than evolving an existing one.

## Principle established
Construction → factory (draft only); every other state is reached ONLY via `transition()`.
This generalizes B0.3's "illegal states unrepresentable" stance: the initial state is minted
by one guarded factory; no other state is constructible directly.

## Boundary discipline
- Amending B0.3 requires owner approval under FR-4; granted 2026-06-18.
- Landed as a DISTINCT B0.3 amendment commit, BEFORE B0.4 implementation resumes.
- NO B0.4 artifact was modified. B0.4 task T-6 ("reuse B0.3's draft constructor") becomes
  satisfiable verbatim once this factory exists — the spec/plan/tasks of B0.4 stay frozen.
- Scope: only deliverable-envelope.ts (factory + header comment) and one new test file.
  contracts/index.ts unchanged (the existing wildcard re-export already surfaces the symbol).

## Independence
Implemented by T2 (GLM 5.2); independently guarded (re-run gate, shape check, convention
grep, importability proof, mutation-test of all 3 tests) and committed by T1 (Claude) — a
different engine. Cross-engine independence preserved, required on this data-model surface.
