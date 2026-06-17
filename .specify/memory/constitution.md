# MAIOS Constitution
version: 1.0.1
status: active
amended: 2026-06-17
maintainer: Rakib

---

## Preamble

MAIOS is a production machine for an agency's internal deliverables.
It structures, researches, drafts, cites, traces, and prepares review-ready
deliverables. It performs no action toward the outside world.

This constitution is the single source of authority over all artifacts
produced by MAIOS. Every downstream artifact must comply with its principles.
Any deviation must be justified and traced.

---

## Article 1 — Production scope (what MAIOS produces)

MAIOS produces exclusively internal, review-ready deliverables, organized
into 10 families:

1. Briefs and framing
2. Research and intelligence
3. Strategy and advisory
4. Prospecting and stakeholders
5. Sales
6. Marketing and content
7. Events, MICE, trade shows, festivals, conferences
8. PR, press, institutional
9. Artistic, studio, audiovisual
10. Packaging and lifecycle

A MAIOS deliverable is always: structured, traceable, ready for review
or export. Never an action, never an execution.

---

## Article 2 — Anti-scope wall (hard gate, non-negotiable)

MAIOS never does, under any condition or justification:

- Send an email or a message
- Contact a person, institution, or organization
- Publish content on an external channel
- Book a venue, artist, vendor, or resource
- Launch a campaign
- Spend or commit money
- Dispatch a press release
- Execute any autonomous action outside the repo

This wall is a hard gate. It admits no deviation.
Any brick of code or workflow that approaches this wall
must be blocked before implementation.

---

## Article 3 — Source traceability

### 3.1 General rule
Every factual claim in a deliverable must have an identifiable, cited
source. Principle: no finding without a traceable source.

### 3.2 Application per family
- Families 1 (Briefs), 9 (Artistic), 10 (Packaging):
  traceability optional — applies if facts are asserted,
  not required for creative framing or templates.
- All other families (2 through 8):
  traceability mandatory. Every claim = a cited source.

### 3.3 Minimal citation format
Source, access or publication date, reliability level
(primary / secondary / declarative).

---

## Article 4 — Human validation

### 4.1 General rule
Every MAIOS deliverable is subject to human validation before
being considered review-ready.

### 4.2 Default validator
Rakib. In his absence, a designated team member.

### 4.3 Case-by-case deviation
Some deliverables may ship without human validation.
The deviation is decided at request time, not in advance.
It must be explicitly declared in the deliverable
(note: "issued without human validation").

---

## Article 5 — Building in bricks

MAIOS is built one brick at a time.

- B0 = foundation (repo structure, config boundary, anti-scope gate,
  governance, audit, persistence, hard gates)
- B1+ = product value (deliverable production flows)

A brick does not start until the previous one is
validated and committed. Each brick has: a spec, a plan,
tasks, an implementation, a handoff.

---

## Article 6 — Artifact governance

### 6.1 Chaining
Each phase produces a Markdown artifact that feeds the next:
constitution → specify → clarify → plan → tasks → implement (drafting)

### 6.2 Content gates
Two types of gates:

**Hard gate** (blocking, no deviation):
- Violation of the anti-scope wall (Article 2)

**Soft gate** (ERROR + justified, traced deviation):
- Non-compliance with the principles of this constitution
- Factual claim without a source (families 2-8)
- Incomplete deliverable (missing mandatory sections)
- Inconsistency between artifacts in the chain

### 6.3 Deviation
A deviation from a soft gate is valid only if:
1. The reason is explicitly documented in the artifact
2. It is approved by the human validator
3. It is traced in the brick's handoff

---

## Article 7 — Active guards

On every diff before commit:
- clean-code-guard — code quality and readability
- test-guard — test coverage and validity
- docs-guard — documentation / implementation consistency

---

## Amendment procedure

Any modification of this constitution requires:
1. Documented rationale (why this change)
2. Backwards-compatibility assessment
3. Rakib's approval
4. Semantic version bump:
   - MAJOR: change to a fundamental principle
   - MINOR: addition of a principle or a family
   - PATCH: clarification without a rule change
5. Propagation: update of dependent artifacts

---

## History

| Version | Date       | Change                          | Author |
|---------|------------|---------------------------------|--------|
| 1.0.0   | 2026-06-17 | Initial constitution (French)   | Rakib  |
| 1.0.1   | 2026-06-17 | Translated to English; no rule change | Rakib |
