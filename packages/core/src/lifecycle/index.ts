// Lifecycle module public surface (B0.3 + B0.4).
// FR-2, US-4. Re-exports the single reducer, the wrapper helpers, the event
// union, the typed error, and the Result type as the lifecycle module's
// public API. The reducer remains the single source of truth.
// B0.4 adds the audit-record/decode/project pure domain (event-sourced
// projection over the B0.3 reducer — FR-3/FR-4).

export { transition } from './transition.js';
export {
  submit,
  humanValidate,
  releaseWithoutValidation,
  validateAfterDerogation,
} from './helpers.js';
export type {
  LifecycleEvent,
  LifecycleError,
  Result,
  DeliverableEnvelopeState,
} from './events.js';
export { ok, err } from './events.js';

// B0.4 audit-log pure domain.
export type { AuditRecord } from './audit-record.js';
export { encode } from './audit-record.js';
export type { DecodeError } from './decode.js';
export { decode } from './decode.js';
export type { ProjectError } from './project.js';
export { project } from './project.js';
