# Plan — B0.3 Deliverable Review Lifecycle

brick: B0.3
status: draft
based-on: spec.md (B0.3) + constitution v1.0.1 + B0.1 (pure core, contracts/ports pattern)
approach: A1 — single total reducer over a state-discriminated union, with both design-panel grafts
route: heavy (sensitive surface: Article 4 human-validation governance)

---

## 0. Chosen approach & rationale

This plan implements **Approach A1 — a single pure reducer
`transition(envelope, event)` over a state-discriminated `DeliverableEnvelope`
union** — the design-panel recommendation, carrying **both** grafts:

- **Graft #1 (mandatory, GR-3 — partial structural):** `review_ready` carries a
  **required provenance discriminant** — `{ _kind: 'clean' }` or
  `{ _kind: 'after-derogation'; derogation: DerogationTrace }`. There is no
  optional `priorDerogation`. Precisely: **omission** of the provenance decision
  is structural (a compile error — every `review_ready` construction site must
  state `clean` or `after-derogation`). Carry-forward **correctness** — that the
  `released_without_validation -> review_ready` arm sets `after-derogation` and
  not `clean` — is **not** type-forceable and is guaranteed by the reducer arm
  (T-5) plus the behavioral test (T-12, load-bearing). See §9 R-3 for the
  canonical statement.
- **Graft #2 (ergonomics):** thin **state-indexed wrapper helpers** (`submit`,
  `humanValidate`, `releaseWithoutValidation`, `validateAfterDerogation`) that
  delegate to the one `transition()` reducer, giving future B1 compile-time
  rejection at static call sites while the reducer remains the single source of
  truth for the event/dynamic path.

Why A1: the spec frames the contract as `transition(envelope, event) -> envelope`
(FR-2, US-4); A1 *is* that signature. It concentrates all rules in one pure,
exhaustively-tested function (SC-2/SC-3/SC-6 map onto one surface), keeps invariants
I and II structural (unrepresentable-if-violated), and — with graft #1 — makes
invariant III structural too. It adds **no** I/O: the store is a port, timestamps
and validator identity arrive via the caller-supplied event payload, so `core`
stays pure and the Art. 2 scanner keeps passing (GR-4, SC-1).

This brick operates on the **envelope** only (identity + family + state +
validation metadata), never on deliverable content (CL-3). No outbox, no adapter,
no UI, no family-gated branching (spec §2).

---

## 1. The discriminated-union envelope (core/src/contracts/)

The envelope is a union keyed on `state`; each variant carries **exactly** the
metadata legal in that state. Absent metadata is structurally non-existent on a
variant, not optional-absent.

```ts
// Branded identity / value types (minted only via guarded factories — see §5 risk)
type Family    = 1|2|3|4|5|6|7|8|9|10                  // closed union, not `number`
type EnvelopeId = string & { readonly __brand: 'EnvelopeId' }
type Validator  = string & { readonly __brand: 'ValidatorId' }  // non-empty by construction
type Timestamp  = number & { readonly __brand: 'EpochMillis' }

// Two NOMINALLY DISJOINT evidence types — distinct __kind discriminants, never interchangeable
type DerogationTrace = {
  readonly __kind: 'released-without-validation'
  readonly derogatedBy: Validator
  readonly derogatedAt: Timestamp
  readonly reason: string
}
type HumanValidation = {
  readonly __kind: 'human-validated'
  readonly validatedBy: Validator
  readonly validatedAt: Timestamp
}

// GRAFT #1: review_ready provenance is a REQUIRED discriminant, not an optional field
type ReviewProvenance =
  | { readonly _kind: 'clean' }
  | { readonly _kind: 'after-derogation'; readonly derogation: DerogationTrace }

type Core = { readonly id: EnvelopeId; readonly family: Family }

type DeliverableEnvelope =
  | { readonly state: 'draft';                       readonly core: Core }
  | { readonly state: 'pending_review';              readonly core: Core }
  | { readonly state: 'released_without_validation';
        readonly core: Core;
        readonly derogation: DerogationTrace }                 // REQUIRED here
  | { readonly state: 'review_ready';
        readonly core: Core;
        readonly validation: HumanValidation;                   // REQUIRED — validatedBy + validatedAt
        readonly provenance: ReviewProvenance }                 // REQUIRED — GRAFT #1
```

Key shape decisions:
- `validation` exists **only** on `review_ready` and is required → a validator-less
  `review_ready` is unrepresentable (FR-4 / GR-1 structural).
- `derogation` / `HumanValidation` are disjoint nominal types and never share a
  field → a derogation can never inhabit a `validation` slot (FR-5 / GR-2
  structural).
- `provenance` is **required** on `review_ready` → every construction site must
  declare `clean` or `after-derogation`; the trace decision cannot be silently
  omitted (FR-5 / GR-3 structural — graft #1).
- `draft` / `pending_review` carry neither validation nor derogation.

FR-5's queryable "was ever released without validation" is a **pure derived
predicate**, not stored redundantly:
`wasEverReleasedWithoutValidation(env) =
  env.state === 'released_without_validation' ||
  (env.state === 'review_ready' && env.provenance._kind === 'after-derogation')`.

---

## 2. The transition reducer (core/src/lifecycle/)

One total, side-effect-free function:

```ts
type Result<T, E> = { readonly ok: true; readonly value: T }
                  | { readonly ok: false; readonly error: E }

type LifecycleEvent =
  | { readonly type: 'submit' }
  | { readonly type: 'human_validate'; readonly validatedBy: Validator; readonly validatedAt: Timestamp }
  | { readonly type: 'release_without_validation';
        readonly derogatedBy: Validator; readonly derogatedAt: Timestamp; readonly reason: string }

function transition(
  env: DeliverableEnvelope,
  event: LifecycleEvent,
): Result<DeliverableEnvelope, LifecycleError>
```

Behavior (FR-2, FR-3):
- Dispatch is one exhaustive `switch` over `(env.state, event.type)`. Each legal
  arm returns `{ ok:true, value: <fresh variant built by object literal> }` — the
  object literal is the **only** place `validation` / `derogation` / `provenance`
  are attached.
- A `default` arm with a `never`-typed exhaustiveness assert guarantees no
  `(state, event)` pair is silently unhandled (compile-time insurance).
- The function reads no clock and performs no I/O: `validatedAt` / `derogatedAt`
  arrive in the event payload, supplied by the caller (GR-4, SC-1, SC-6).
- `transition` never mutates `env`; every field is `readonly` and a new value is
  returned (SC-6).

Allowed transitions (FR-3) and how the arms enforce the invariants:

| From | Event | To | Invariant enforced at the arm |
|------|-------|----|-------------------------------|
| `draft` | `submit` | `pending_review` | — |
| `pending_review` | `human_validate` | `review_ready` | builds `validation` from event; `provenance: { _kind:'clean' }` |
| `draft` \| `pending_review` | `release_without_validation` | `released_without_validation` | builds required `derogation` from event |
| `released_without_validation` | `human_validate` | `review_ready` | `provenance: { _kind:'after-derogation', derogation: env.derogation }` — carry-forward forced by graft #1 |

Any other `(state, event)` pair → `Result.err` (FR-3 last line). `review_ready`
has **no** outgoing transitions, so once the provenance trace is set it can never
be stripped (GR-3 monotonicity).

---

## 3. Typed LifecycleError (core/src/lifecycle/)

Illegal transitions are rejected with a **typed value**, never silently ignored
and never (on the normal path) thrown (FR-2):

```ts
type LifecycleError =
  | { readonly kind: 'illegal_transition'; readonly from: DeliverableEnvelope['state']; readonly event: LifecycleEvent['type'] }
  | { readonly kind: 'empty_validator' }   // only reachable from a malformed/forged Validator at the boundary
```

- `illegal_transition` is returned by the dispatch for any unmatched `(state,
  event)` pair (drives SC-3).
- `throw` is reserved strictly for the impossible `never` exhaustiveness branch —
  a defect signal, not a control-flow path. `LifecycleError` is the carried,
  inspectable rejection.

---

## 4. State-indexed wrapper helpers (Graft #2) (core/src/lifecycle/)

Thin helpers that **delegate to the single `transition()`** but constrain their
argument types so B1 gets compile-time rejection where it holds a statically-typed
envelope. The reducer remains the single source of truth; the helpers add no
rules of their own.

```ts
// each narrows its input type so an illegal call does not typecheck
submit(env: DraftEnvelope): Result<PendingReviewEnvelope, LifecycleError>
humanValidate(env: PendingReviewEnvelope | ReleasedWithoutValidationEnvelope,
              by: Validator, at: Timestamp): Result<ReviewReadyEnvelope, LifecycleError>
releaseWithoutValidation(env: DraftEnvelope | PendingReviewEnvelope,
              by: Validator, at: Timestamp, reason: string): Result<ReleasedWithoutValidationEnvelope, LifecycleError>
validateAfterDerogation(env: ReleasedWithoutValidationEnvelope,
              by: Validator, at: Timestamp): Result<ReviewReadyEnvelope, LifecycleError>
```

- Each helper builds the corresponding `LifecycleEvent` and calls `transition()`,
  then (optionally) narrows the `ok` result type to the specific target variant.
- `humanValidate` accepts both source states the spec allows for `human_validate`
  (`pending_review` and `released_without_validation`); the reducer arm decides
  the resulting provenance (`clean` vs `after-derogation`).
- B1's event-driven / replay / HTTP callers continue to use `transition(env,
  event)` directly — the dynamic seam keeps one uniform entry point.

---

## 5. EnvelopeStore port (core/src/ports/)

Interface only — **no concrete adapter in this brick** (FR-6, spec §2):

```ts
interface EnvelopeStore {
  load(id: EnvelopeId): Promise<DeliverableEnvelope | null>
  save(env: DeliverableEnvelope): Promise<void>
  list(): Promise<readonly DeliverableEnvelope[]>
}
```

Mirrors the B0.1 `OutboxStore` port pattern: persistence is an injected
capability, never imported by `core`. No `fs`, no I/O — the Art. 2 scanner denylist
(unchanged) keeps `core` pure (GR-4). A concrete adapter is deferred to a later
brick if needed.

---

## 6. Affected files

| File | Change | Trace |
|------|--------|-------|
| `packages/core/src/contracts/deliverable-envelope.ts` | NEW — `DeliverableEnvelope` union, branded id/family/validator/timestamp, `DerogationTrace`, `HumanValidation`, `ReviewProvenance`, `wasEverReleasedWithoutValidation` predicate | FR-1, FR-4, FR-5 |
| `packages/core/src/contracts/index.ts` | EDIT — re-export the new contract | FR-1 |
| `packages/core/src/lifecycle/events.ts` | NEW — `LifecycleEvent` union, `LifecycleError`, `Result` (or reuse a shared `Result`) | FR-2, FR-3 |
| `packages/core/src/lifecycle/transition.ts` | NEW — `transition(env, event)` reducer + `never` exhaustiveness assert | FR-2, FR-3, FR-4, FR-5 |
| `packages/core/src/lifecycle/helpers.ts` | NEW — `submit` / `humanValidate` / `releaseWithoutValidation` / `validateAfterDerogation` (graft #2) | FR-3 (ergonomics), US-4 |
| `packages/core/src/lifecycle/index.ts` | NEW — public surface for the lifecycle module | FR-2, US-4 |
| `packages/core/src/ports/envelope-store.port.ts` | NEW — `EnvelopeStore` interface only | FR-6 |
| `packages/core/src/ports/index.ts` | EDIT (or NEW) — re-export the port | FR-6 |
| `packages/core/src/index.ts` | EDIT — export contracts + lifecycle + port from core's public surface | FR-1, FR-2, FR-6 |
| `packages/core/test/lifecycle/transition.test.ts` | NEW — allowed/illegal/purity/invariant tests | SC-2..SC-6 |
| `packages/core/test/lifecycle/provenance.test.ts` | NEW — derogation-path + monotonicity tests | SC-5, GR-3 |

Explicitly **unchanged** (GR-4, SC-1, SC-7): `scripts/check-anti-scope.mjs` and
its rules; `packages/core`'s zero-runtime-deps posture (`dependencies: {}`); the
Art. 2 import denylist. No new I/O import anywhere.

---

## 7. Validation path (maps to SC-1..SC-7)

1. `npm run check:anti-scope` → passes; `npm run build` (`tsc -b`) compiles core;
   `@maios/core` deps still `{}`; no I/O import introduced (SC-1, GR-4).
2. `npm test` (node --test) covers:
   - **SC-2** — every allowed transition (the four rows in §2) succeeds and the
     returned envelope has the correct `state` + metadata.
   - **SC-3** — a representative set of illegal pairs (e.g. `draft + human_validate`,
     `review_ready + submit`, `pending_review + submit`) each return
     `{ ok:false, error.kind:'illegal_transition' }`.
   - **SC-4** — there is no path to `review_ready` lacking `validation.validatedBy`
     / `validatedAt`; asserted both via the allowed-transition tests and the type
     (a `review_ready` literal without `validation` does not compile — noted as a
     type-level guarantee, with a runtime test on the event-driven path).
   - **SC-5** — `released_without_validation` then `human_validate` yields
     `review_ready` with `provenance._kind === 'after-derogation'` carrying the
     original `derogation`; `wasEverReleasedWithoutValidation` stays `true`;
     assert the trace cannot be cleared (no outgoing transition from `review_ready`,
     and graft #1 forces provenance at construction).
   - **SC-6** — `transition()` purity: deep-freeze the input envelope, assert it is
     not mutated and a new value is returned; assert no external effect (no clock,
     no I/O — guaranteed by the scanner + the function reading time from the event).
3. English-only review of all new files; confirm no change to core's I/O posture
   or the scanner (SC-7, GR-5).

---

## 8. Governance mapping

- **GR-1 (Art. 4.1 / FR-4):** `review_ready` requires `validation`; single
  construction site sources it from the event → unreachable without validator +
  timestamp. **Structural.**
- **GR-2 (Art. 4.3 / FR-3, FR-5):** release-without-validation is an explicit
  event producing a distinctly-typed `DerogationTrace`; never a default or silent
  path. **Structural.**
- **GR-3 (Art. 4 traceability / FR-5, US-3):** graft #1 — required `provenance`
  discriminant. **Omission** of the provenance decision is **structural** (compile
  error). Carry-forward **correctness** (the derogation arm sets `after-derogation`,
  not `clean`) is **not** type-forceable — it is guaranteed by the reducer arm
  (T-5) plus the behavioral test (T-12, load-bearing). `review_ready` has no
  outgoing edges, so once set the trace cannot be stripped. Canonical statement:
  §9 R-3.
- **GR-4 (Art. 2):** core stays pure; store is a port; no I/O; scanner unchanged
  and still passing. The B0.2 commit-time hard gate runs on every commit.
- **GR-5 (CLAUDE.md):** all new files in English.

---

## 9. Risks / constraints

- **R-1 — TS "unrepresentable" is discipline-bounded (carry explicitly).** The
  structural guarantees (invariants I/II/III) hold only under a **no-cast,
  factory-only-minting** discipline. An `as`-cast (`{} as ReviewReadyEnvelope`)
  can forge a validator-less or trace-cleared value, and `readonly` is shallow /
  compile-time-only — a determined consumer wielding casts can defeat the model.
  The type system alone does **not** guarantee the invariants against adversarial
  casting; what guards this is **clean-code-guard (Art. 7) flagging casts/`any` in
  core**, **SC-6 / the test suite**, and the **no-cast convention** plus
  factory-only construction of branded values. This is the one honest limit of
  "make illegal states unrepresentable" and must be stated in the handoff.
- **R-2 — Branded-value validity vs presence.** Brands prove a `Validator` /
  `Timestamp` is *present and typed*, not that its *content* is valid (non-empty
  string, sane epoch). Content validity is a smart-constructor concern enforced
  where the brand is minted (a guarded factory), surfacing `empty_validator` at
  that boundary — not re-checked inside `transition`.
- **R-3 — Provenance carry-forward is now type-forced, but exhaustiveness is the
  backstop.** Graft #1 makes omitting provenance a type error; the `never`
  exhaustiveness assert ensures a newly added state/event can't slip through
  unhandled. SC-5 remains load-bearing as the behavioral proof.
- **R-4 — Purity rests on the scanner + SC-6, not the type.** Nothing in the type
  forbids a future `Date.now()` / logging inside `transition`; the Art. 2 import
  scanner and SC-6 are what enforce purity. Keep time and validator identity in the
  event payload, never read ambient state.
- **R-5 — No persistence in this brick (FR-6).** `EnvelopeStore` is an interface
  only; wiring a concrete adapter (and its `fs` access, which must live outside
  core per the B0.1 fs-lives-in-adapters rule) is deferred. Flag for the later
  adapter brick.

---

## 10. Out of scope (unchanged from spec §2)

No deliverable-production logic and no content handling (B1); no outbox
integration; no UI; no concrete persistence adapter; no family-specific branching
(family recorded, never gates transitions); no external I/O anywhere — core stays
pure.
