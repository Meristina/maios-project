// Outbox contracts — data shapes only.
// FR-4, GR-2 (Constitution Art. 2): the outbox RECORDS external-world intents
// and never executes them. Execution is unrepresentable at the type level:
// the only status literal is 'recorded', and there are no transport fields
// (no url / recipient / credentials).

export type OutboxIntentKind =
  | 'email'
  | 'message'
  | 'publish'
  | 'booking'
  | 'campaign'
  | 'payment'
  | 'press_release';

export interface NewOutboxIntent {
  readonly kind: OutboxIntentKind;
  readonly summary: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface OutboxEntry extends NewOutboxIntent {
  readonly id: string;
  readonly recordedAt: string;
  readonly status: 'recorded';
}
