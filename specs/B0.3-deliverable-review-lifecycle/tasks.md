# Tasks — B0.3 Deliverable Review Lifecycle

brick: B0.3
status: draft
based-on: spec.md + plan.md (B0.3, approach A1 + grafts #1/#2) + constitution v1.0.1
ordering: contracts/union types → reducer → wrapper helpers → store port → tests → convention guard

Each task is file-specific and independently validatable where noted.
Trace columns map to spec FR/GR/US and success criteria SC-1..SC-7.

---

## T-1 — Branded identity + evidence types (contracts)

- **File:** `packages/core/src/contracts/deliverable-envelope.ts` (NEW, part 1)
- **Do:** Define branded `EnvelopeId`, `Validator`, `Timestamp`, the closed
  `Family = 1..10` union, and the two **nominally disjoint** evidence types
  `DerogationTrace` (`__kind:'released-without-validation'`) and `HumanValidation`
  (`__kind:'human-validated'`). All fields `readonly`. No I/O imports.
- **Validate:** `tsc -b` typechecks; the two `__kind` literals differ; neither
  evidence type is assignable to the other (a deliberate cross-assign fails to
  compile).
- **Trace:** FR-1, FR-5, GR-2, GR-5 → SC-1

## T-2 — ReviewProvenance discriminant + DeliverableEnvelope union (Graft #1)

- **File:** `packages/core/src/contracts/deliverable-envelope.ts` (NEW, part 2)
- **Do:** Define `ReviewProvenance = { _kind:'clean' } | { _kind:'after-derogation'; derogation: DerogationTrace }`
  (REQUIRED — no optional `priorDerogation`). Define the `state`-keyed
  `DeliverableEnvelope` union: `draft` / `pending_review` carry neither evidence;
  `released_without_validation` carries required `derogation`; `review_ready`
  carries required `validation` AND required `provenance`.
- **Validate:** `tsc -b` typechecks; a `review_ready` object literal missing
  `validation` does NOT compile; one missing `provenance` does NOT compile
  (proves graft #1 structurally forces the trace decision).
- **Trace:** FR-1, FR-4, FR-5, GR-1, GR-3, GR-5 → SC-1, SC-4 (type leg), SC-5 (structural leg)

## T-3 — wasEverReleasedWithoutValidation predicate + contracts export

- **Files:** `packages/core/src/contracts/deliverable-envelope.ts` (NEW, part 3),
  `packages/core/src/contracts/index.ts` (EDIT)
- **Do:** Add the pure derived predicate
  `wasEverReleasedWithoutValidation(env)` = `state==='released_without_validation'
  || (state==='review_ready' && provenance._kind==='after-derogation')`. Re-export
  the new contract from `contracts/index.ts`. No stored redundant flag.
- **Validate:** `tsc -b`; unit-level truth table for the predicate over all four
  states + both provenances.
- **Trace:** FR-5, GR-3 → SC-1, SC-5

## T-4 — LifecycleEvent + LifecycleError + Result (lifecycle events)

- **File:** `packages/core/src/lifecycle/events.ts` (NEW)
- **Do:** Define `Result<T,E>`, the `LifecycleEvent` union (`submit` |
  `human_validate{validatedBy,validatedAt}` | `release_without_validation{
  derogatedBy,derogatedAt,reason}`), and `LifecycleError =
  { kind:'illegal_transition'; from; event } | { kind:'empty_validator' }`. All
  `readonly`. No I/O imports; time/validator carried in payload only.
- **Validate:** `tsc -b`; `LifecycleError` is a discriminated union on `kind`.
- **Trace:** FR-2, FR-3, GR-4, GR-5 → SC-1, SC-3

## T-5 — The transition reducer

- **File:** `packages/core/src/lifecycle/transition.ts` (NEW)
- **Do:** Implement `transition(env, event): Result<DeliverableEnvelope, LifecycleError>`
  as one exhaustive `switch` over `(env.state, event.type)`. Four legal arms
  (FR-3); each builds a fresh variant via object literal (the ONLY site attaching
  `validation`/`derogation`/`provenance`). The `released_without_validation +
  human_validate` arm sets `provenance: { _kind:'after-derogation', derogation:
  env.derogation }` (forced carry-forward). `pending_review + human_validate`
  arm sets `provenance: { _kind:'clean' }`. Any other pair → `Result.err
  illegal_transition`. `default` arm with a `never` exhaustiveness assert (the
  only `throw`, a defect signal). No mutation of `env`; no clock; no I/O.
- **Validate:** `tsc -b`; `check:anti-scope` passes (no I/O import); manual read
  confirms time/validator come only from `event`.
- **Trace:** FR-2, FR-3, FR-4, FR-5, GR-1, GR-2, GR-3, GR-4 → SC-1, SC-2, SC-3, SC-6

## T-6 — State-indexed wrapper helpers (Graft #2)

- **File:** `packages/core/src/lifecycle/helpers.ts` (NEW)
- **Do:** Implement `submit`, `humanValidate`, `releaseWithoutValidation`,
  `validateAfterDerogation`, each type-narrowed to its legal source state(s),
  each building a `LifecycleEvent` and DELEGATING to `transition()` (no rules of
  their own). `humanValidate` accepts `pending_review | released_without_validation`;
  the reducer arm decides provenance.
- **Validate:** `tsc -b`; an illegal static call (e.g. `submit(reviewReadyEnv)`)
  does NOT compile; helpers return the same `Result` the reducer returns.
- **Trace:** FR-3 (ergonomics), US-4 → SC-1, SC-2

## T-7 — Lifecycle module public surface

- **File:** `packages/core/src/lifecycle/index.ts` (NEW)
- **Do:** Re-export `transition`, the helpers, `LifecycleEvent`, `LifecycleError`,
  `Result` as the lifecycle module's public surface.
- **Validate:** `tsc -b`; imports resolve from `@maios/core`.
- **Trace:** FR-2, US-4 → SC-1

## T-8 — EnvelopeStore port (interface only, FR-6)

- **Files:** `packages/core/src/ports/envelope-store.port.ts` (NEW),
  `packages/core/src/ports/index.ts` (NEW or EDIT)
- **Do:** Define `interface EnvelopeStore { load; save; list }` over
  `DeliverableEnvelope`. INTERFACE ONLY — no concrete adapter, no `fs`, no I/O
  (B0.1 fs-lives-in-adapters rule). Re-export from `ports/index.ts`.
- **Validate:** `tsc -b`; `check:anti-scope` passes; grep confirms no `fs`/I/O
  import and no class implementing the interface in this brick.
- **Trace:** FR-6, GR-4, GR-5 → SC-1, SC-7

## T-9 — Core public surface export

- **File:** `packages/core/src/index.ts` (EDIT)
- **Do:** Export contracts + lifecycle module + `EnvelopeStore` port from core's
  public surface. Confirm `@maios/core` `dependencies` stays `{}`.
- **Validate:** `npm run build` (prebuild scanner + `tsc -b`) passes; core deps
  still `{}`.
- **Trace:** FR-1, FR-2, FR-6, GR-4 → SC-1

## T-10 — Allowed-transition + illegal-transition tests

- **File:** `packages/core/test/lifecycle/transition.test.ts` (NEW, part 1)
- **Do:** Assert every ALLOWED transition (the four FR-3 rows) succeeds and the
  returned envelope has correct `state` + metadata (SC-2). Assert a representative
  set of ILLEGAL pairs (`draft+human_validate`, `review_ready+submit`,
  `pending_review+submit`, `review_ready+release_without_validation`) each return
  `{ ok:false, error.kind:'illegal_transition' }` (SC-3).
- **Validate:** `npm test` green.
- **Trace:** FR-2, FR-3 → SC-2, SC-3

## T-11 — review_ready-requires-validator test (FR-4 / GR-1)

- **File:** `packages/core/test/lifecycle/transition.test.ts` (NEW, part 2)
- **Do:** Assert no runtime path produces `review_ready` without
  `validation.validatedBy` + `validatedAt`; assert both human_validate arms carry
  them from the event. Note in a comment that the type leg (a `review_ready`
  literal without `validation` does not compile) is the structural guarantee;
  this test is the behavioral proof on the event-driven path.
- **Validate:** `npm test` green.
- **Trace:** FR-4, GR-1 → SC-4

## T-12 — Derogation-path + monotonicity test (FR-5 / GR-3)

- **File:** `packages/core/test/lifecycle/provenance.test.ts` (NEW)
- **Do:** This test is **load-bearing for GR-3** (plan §9 R-3) — it proves the
  carry-forward correctness the type system cannot force. It MUST assert BOTH:
  - **(a) correctness, not just presence:** drive `released_without_validation`
    then `human_validate`; assert the result is `review_ready` with
    `provenance._kind === 'after-derogation'` carrying the **original**
    `DerogationTrace` (same `derogatedBy`/`derogatedAt`/`reason`). Assert
    **explicitly that provenance is `'after-derogation'` and NEVER `'clean'`** on
    this path (a reducer arm that wrote `{ _kind:'clean' }` would typecheck but
    must fail this test). Assert `wasEverReleasedWithoutValidation` is `true`.
  - **(b) monotonicity / no-clear:** assert the trace CANNOT be cleared or reset —
    `review_ready` has **no outgoing transition**, so EVERY `LifecycleEvent`
    applied to the derogated-then-validated `review_ready` returns
    `illegal_transition` (enumerate all event types) and there is no path that
    removes or rewrites `provenance`.
- **Validate:** `npm test` green; the `'after-derogation' and never 'clean'`
  assertion and the per-event `illegal_transition` enumeration are both present.
- **Trace:** FR-5, GR-3, US-3 → SC-5

## T-13 — Purity test (SC-6)

- **File:** `packages/core/test/lifecycle/transition.test.ts` (NEW, part 3)
- **Do:** Deep-freeze an input envelope; call `transition()`; assert input is not
  mutated and a NEW value is returned. Assert no external effect (no clock/I/O —
  reinforced by the scanner; the function reads time from the event).
- **Validate:** `npm test` green; frozen-input mutation would throw.
- **Trace:** FR-2, GR-4 → SC-6

## T-14 — No-cast / factory-only-minting convention guard (R-1)

- **Files:** `packages/core/src/contracts/deliverable-envelope.ts` (doc comment on
  public surface), `specs/B0.3-deliverable-review-lifecycle/plan.md §9 R-1`
  (already documented), and the brick handoff (to be written at implementation).
- **Do:** Document the binding convention: structural invariants hold ONLY under a
  no-cast, factory-only-minting discipline — branded `Validator`/`Timestamp`/
  `EnvelopeId` are minted solely via guarded factories; NO `as`-cast may forge a
  `review_ready`/`released_without_validation` value; `readonly` is shallow, so no
  in-place edits. State WHERE it is enforced: **clean-code-guard (Art. 7)** flags
  `as`/`any`/casts in `packages/core` on every diff before commit; **SC-6 / the
  test suite** proves no-mutation; the convention is restated in the contract's
  public-surface comment and the handoff.
- **Validate:** Doc comment present on the contract surface; plan §9 R-1 cross-
  referenced; a `grep` for ` as ` / `: any` in the new core files returns nothing
  (clean-code-guard's mechanical hook). No type-system claim beyond the discipline.
- **Trace:** R-1 (plan §9), GR-4, Art. 2 posture, Art. 7 → SC-6, SC-7

## T-15 — Full gate run (SC-1, SC-7)

- **Do:** `npm run check:anti-scope` (HARD gate) + `npm run build` (`tsc -b`) +
  `npm test` all green; confirm `@maios/core` deps `{}`, no I/O import introduced,
  `scripts/check-anti-scope.mjs` and its rules unchanged; English-only review of
  all new files.
- **Validate:** All three commands exit 0; `git diff` touches no scanner file and
  no core I/O posture.
- **Trace:** GR-4, GR-5 → SC-1, SC-7

---

## Traceability matrix

| Success criterion | Covered by |
|-------------------|------------|
| SC-1 — build + anti-scope pass, deps {}, no I/O | T-1..T-9, T-15 |
| SC-2 — allowed transitions update state + metadata | T-5, T-6, T-10 |
| SC-3 — illegal transitions rejected (typed) | T-4, T-5, T-10 |
| SC-4 — review_ready unreachable w/o validatedBy+validatedAt | T-2, T-5, T-11 |
| SC-5 — derogation path → review_ready, trace monotonic | T-2, T-3, T-5, T-12 |
| SC-6 — transition() pure, input unmutated | T-5, T-13, T-14 |
| SC-7 — English-only; core I/O posture + scanner unchanged | T-8, T-14, T-15 |

| Functional/Governance req | Covered by |
|---------------------------|------------|
| FR-1 typed DeliverableEnvelope contract | T-1, T-2, T-3, T-9 |
| FR-2 pure total transition fn | T-4, T-5, T-7, T-9, T-13 |
| FR-3 allowed transitions only | T-4, T-5, T-6, T-10 |
| FR-4 review_ready always carries validator | T-2, T-5, T-11 |
| FR-5 derogation distinguishable + monotonic | T-1, T-2, T-3, T-5, T-12 |
| FR-6 EnvelopeStore port, no adapter | T-8 |
| GR-1 review_ready only via human validation | T-2, T-5, T-11 |
| GR-2 derogation explicit + marked | T-1, T-5, T-10 |
| GR-3 trace monotonic, survives validation | T-2, T-3, T-5, T-12 |
| GR-4 core pure, store is port, scanner passes | T-5, T-8, T-9, T-13, T-15 |
| GR-5 English-only | T-1..T-15 |
| US-1 review_ready needs validator+timestamp | T-11 |
| US-2 release only as marked derogation | T-10 |
| US-3 derogated-then-validated retains trace | T-12 |
| US-4 pure transition fn for B1 | T-5, T-6, T-7 |
