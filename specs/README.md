# specs/ — layout

- `B0.1` … `B0.6/` — hand-authored historical SDD artifacts (pre-Spec-Kit tooling).
  Kept as-is; never renamed. The foundation bricks built before the CLI was adopted.
- Spec-Kit-generated features (post-B0.6) land under Spec Kit's own convention
  (`NNN-feature-name/`) via `specify` commands. Do not retro-fit the B0.x dirs.

Tooling: Spec-Kit v0.9.1 (`specify version`), integrations = `claude` (default) + `opencode`.
The constitution at `.specify/memory/constitution.md` is the MAIOS v1.0.1 constitution,
preserved byte-for-byte across the tooling migration — NOT a Spec-Kit template.
