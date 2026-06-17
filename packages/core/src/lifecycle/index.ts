// Lifecycle module public surface (B0.3, T-7).
// FR-2, US-4. Re-exports the single reducer, the wrapper helpers, the event
// union, the typed error, and the Result type as the lifecycle module's
// public API. The reducer remains the single source of truth.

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
