// DeliverableEnvelope contract — the minimal lifecycle envelope (B0.3).
// Constitution Article 4 (human validation) made mechanical. This contract
// operates on identity + family + lifecycle state + validation metadata ONLY;
// never on deliverable content (CL-3 — content is B1).
//
// NO-CAST / FACTORY-ONLY-MINTING CONVENTION (binding — plan §9 R-1):
//   The structural invariants below (review_ready requires validation + a
//   provenance discriminant; released_without_validation requires a
//   derogation; the two evidence types are nominally disjoint) hold ONLY
//   under a no-cast, factory-only-minting discipline. Branded `EnvelopeId`,
//   `Validator`, and `Timestamp` are minted SOLELY via the guarded factories
//   in this file (`makeEnvelopeId`, `makeValidator`, `makeTimestamp`), which
//   validate content (non-empty / sane epoch) at the boundary. NO `as`-cast
//   may forge a `DeliverableEnvelope`, a `HumanValidation`, a
//   `DerogationTrace`, or a `ReviewProvenance`. `readonly` is shallow /
//   compile-time-only, so no in-place edits. This is the one honest limit of
//   "make illegal states unrepresentable": the type system does NOT guarantee
//   the invariants against adversarial casting. What guards them is:
//     - clean-code-guard (Art. 7) flags `as`/`any`/casts in packages/core on
//       every diff before commit;
//     - SC-6 / the test suite proves no-mutation;
//     - this convention, restated here and in the brick handoff.
//   The single sanctioned `as` use is INSIDE the guarded factories below,
//   which attach the brand after content validation — never to forge an
//   envelope or evidence directly.

// --- Branded value types ------------------------------------------------
// Brands prove presence + type, not content validity (R-2); content validity
// is enforced where the brand is minted (the guarded factories).

export type Family = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type EnvelopeId = string & { readonly __brand: 'EnvelopeId' };
export type Validator = string & { readonly __brand: 'ValidatorId' };
export type Timestamp = number & { readonly __brand: 'EpochMillis' };

// --- Guarded factories (the ONLY sanctioned brand-minting site) ---------
// Pure: validate content, attach brand, return. No I/O. Throw on invalid
// content so a forged/empty value cannot be minted.

export function makeEnvelopeId(value: string): EnvelopeId {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('Invalid EnvelopeId: must be a non-empty string.');
  }
  return value as EnvelopeId;
}

export function makeValidator(value: string): Validator {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('Invalid Validator: must be a non-empty string.');
  }
  return value as Validator;
}

export function makeTimestamp(value: number): Timestamp {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error('Invalid Timestamp: must be a finite, non-negative epoch millis.');
  }
  return value as Timestamp;
}

// --- Two NOMINALLY DISJOINT evidence types -------------------------------
// Distinct __kind discriminants; never interchangeable. A DerogationTrace
// cannot inhabit a HumanValidation slot and vice versa (FR-5 / GR-2).

export type DerogationTrace = {
  readonly __kind: 'released-without-validation';
  readonly derogatedBy: Validator;
  readonly derogatedAt: Timestamp;
  readonly reason: string;
};

export type HumanValidation = {
  readonly __kind: 'human-validated';
  readonly validatedBy: Validator;
  readonly validatedAt: Timestamp;
};

// --- GRAFT #1: ReviewProvenance is a REQUIRED discriminant --------------
// Not an optional field. Every review_ready construction site MUST state
// 'clean' or 'after-derogation'; the trace decision cannot be silently
// omitted (FR-5 / GR-3 structural — plan §0 graft #1).

export type ReviewProvenance =
  | { readonly _kind: 'clean' }
  | { readonly _kind: 'after-derogation'; readonly derogation: DerogationTrace };

// --- Shared envelope core ------------------------------------------------

export type EnvelopeCore = {
  readonly id: EnvelopeId;
  readonly family: Family;
};

// --- The state-discriminated DeliverableEnvelope union ------------------
// Each variant carries EXACTLY the metadata legal in that state. Absent
// metadata is structurally non-existent, not optional-absent.
//   - draft / pending_review: neither validation nor derogation.
//   - released_without_validation: REQUIRED derogation (FR-3, GR-2).
//   - review_ready: REQUIRED validation (FR-4 / GR-1) AND REQUIRED provenance
//     (graft #1 / GR-3). A validator-less or provenance-less review_ready
//     does not typecheck.

export type DraftEnvelope = {
  readonly state: 'draft';
  readonly core: EnvelopeCore;
};

// --- makeDraftEnvelope — the initial-state constructor ------------------
// Pure constructor over already-validated brands: assembles a DraftEnvelope
// from an EnvelopeId and a Family. It does NOT re-validate inputs — the
// guarding lives upstream in the brand factories (makeEnvelopeId mints a
// non-empty EnvelopeId; Family is a closed 1..10 literal). Construction of
// the initial draft state -> this factory; ALL subsequent state evolution
// -> transition() (the only other place envelope variants are built). No
// `as` cast (R-1): the object literal matches the DraftEnvelope shape
// exactly, so the brand types flow through without forging. Immutability
// follows B0.3's readonly-types-only convention (no Object.freeze — same as
// the brand factories and wasEverReleasedWithoutValidation).

export function makeDraftEnvelope(id: EnvelopeId, family: Family): DraftEnvelope {
  return { state: 'draft', core: { id, family } };
}

export type PendingReviewEnvelope = {
  readonly state: 'pending_review';
  readonly core: EnvelopeCore;
};

export type ReleasedWithoutValidationEnvelope = {
  readonly state: 'released_without_validation';
  readonly core: EnvelopeCore;
  readonly derogation: DerogationTrace;
};

export type ReviewReadyEnvelope = {
  readonly state: 'review_ready';
  readonly core: EnvelopeCore;
  readonly validation: HumanValidation;
  readonly provenance: ReviewProvenance;
};

export type DeliverableEnvelope =
  | DraftEnvelope
  | PendingReviewEnvelope
  | ReleasedWithoutValidationEnvelope
  | ReviewReadyEnvelope;

// --- FR-5 derived predicate (pure; no stored redundant flag) ------------
// A deliverable "was ever released without validation" iff it currently is,
// OR it is review_ready reached via the after-derogation path. Monotonic by
// construction: review_ready has no outgoing transition, so once the
// after-derogation provenance is set it can never be stripped (GR-3).

export function wasEverReleasedWithoutValidation(env: DeliverableEnvelope): boolean {
  if (env.state === 'released_without_validation') return true;
  if (env.state === 'review_ready') {
    return env.provenance._kind === 'after-derogation';
  }
  return false;
}
