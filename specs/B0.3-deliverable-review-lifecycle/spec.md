# Spec — B0.3 Deliverable Review Lifecycle

brick: B0.3
status: draft
depends-on: constitution v1.0.1, B0.1 (pure core, contracts/ports pattern)
route: heavy (sensitive surface: Article 4 human-validation governance)

---

## 1. Scope

Make Constitution Article 4 (human validation) mechanical: a pure lifecycle
model in core that every deliverable will traverse, and a pure transition
function governing the moves between states. Operates on a minimal deliverable
ENVELOPE (identity + family + lifecycle state + validation metadata), never on
deliverable content.

States:
- draft
- pending_review
- review_ready          (reached only via human validation)
- released_without_validation  (Art. 4.3 derogation; explicitly marked)

A released_without_validation deliverable MAY later be human-validated and
become review_ready. When it does, the record MUST retain that it previously
circulated without validation (traceability of the derogation survives).

---

## 2. Anti-scope (what this brick does NOT do)

- No deliverable-production logic and no content handling (that is B1).
- No outbox integration (kept narrow; lifecycle only).
- No UI, no persistence adapter wiring (the envelope store is a port/contract
  here; a concrete adapter is a later brick if needed).
- No family-specific branching: derogation is case-by-case for ALL families
  per Art. 4.3, with no family-specific gating. The family is recorded,
  not used to gate transitions.
- No external I/O anywhere; core stays pure (Art. 2 wall intact).

---

## 3. User stories

- US-1 — As governance (Rakib), I want "review_ready" to be reachable ONLY
  through a recorded human validation, so the status cannot be claimed without
  a validator and timestamp.
- US-2 — As governance, I want a deliverable to be releasable without validation
  ONLY as an explicit, marked derogation (Art. 4.3), so a derogation is never
  mistaken for a validated deliverable.
- US-3 — As governance, I want a derogated deliverable that is later validated
  to retain the trace that it once circulated unvalidated, so the history is
  auditable and the two paths to review_ready remain distinguishable.
- US-4 — As a developer (future B1), I want a pure transition function
  (state + event -> state) so deliverable production can drive lifecycle moves
  without re-implementing the rules.

---

## 4. Functional requirements

- FR-1 — A typed DeliverableEnvelope contract in core/src/contracts/: id,
  family (1..10), state, and validation metadata (validatedBy?, validatedAt?,
  derogation flag/marker, and a record that a derogation occurred even after
  later validation).
- FR-2 — A pure transition function transition(envelope, event) -> envelope in
  core, total and side-effect-free. Illegal transitions are rejected (return a
  typed error / throw a typed LifecycleError), never silently ignored.
- FR-3 — Allowed transitions only:
  draft -> pending_review (submit)
  pending_review -> review_ready (human_validate; requires validator identity)
  draft|pending_review -> released_without_validation (release_without_validation;
    requires explicit derogation marker)
  released_without_validation -> review_ready (human_validate; requires validator
    identity; sets "was_released_without_validation" = true permanently)
  Any other (state, event) pair is illegal.
- FR-4 — review_ready reached via human_validate ALWAYS carries validatedBy +
  validatedAt. It is impossible to reach review_ready without them.
- FR-5 — A derogation is always distinguishable from a human validation: the
  envelope exposes whether the deliverable was ever released without validation,
  and this flag is monotonic (once true, stays true).
- FR-6 — An EnvelopeStore PORT (interface only) is defined in core/src/ports/
  for future persistence. No concrete adapter in this brick.

---

## 5. Governance requirements

- GR-1 (Art. 4.1 / FR-4) — review_ready is unreachable without recorded human
  validation. Enforced by the transition function, not by convention.
- GR-2 (Art. 4.3 / FR-3, FR-5) — release without validation is only an explicit,
  marked derogation; never a default or silent path.
- GR-3 (Art. 4 traceability / FR-5, US-3) — the derogation trace is monotonic
  and survives later validation.
- GR-4 (Art. 2) — core stays pure: the transition function performs no I/O; the
  store is a port, not an implementation. Scanner/hard gate continue to pass.
- GR-5 (CLAUDE.md) — all files and content in English.

---

## 6. Success criteria (mechanical — run before commit)

- SC-1 — npm run build and npm run check:anti-scope pass; core deps still {},
  no I/O imports introduced.
- SC-2 — Unit tests prove every ALLOWED transition in FR-3 succeeds and updates
  state + metadata correctly.
- SC-3 — Unit tests prove a representative set of ILLEGAL transitions are
  rejected with a typed error (e.g. draft -> review_ready directly is rejected).
- SC-4 — A test proves review_ready cannot be reached without validatedBy +
  validatedAt (FR-4 / GR-1).
- SC-5 — A test proves the derogation path: released_without_validation then
  human_validate yields review_ready WITH was_released_without_validation = true,
  and that this flag cannot be cleared (monotonic) (FR-5 / GR-3).
- SC-6 — transition() is pure: a test asserts the input envelope is not mutated
  (returns a new value) and no external effect occurs.
- SC-7 — All artifacts in English; no change to packages/core's I/O posture or
  the scanner.

---

## 7. Clarifications resolved

- CL-1 — Derogation is not terminal: released_without_validation -> review_ready
  is allowed via human validation (decision).
- CL-2 — The derogation trace (was_released_without_validation) is permanent and
  monotonic, so a later-validated deliverable stays distinguishable from one
  validated from the start.
- CL-3 — Lifecycle operates on an envelope, not content; content is B1.
