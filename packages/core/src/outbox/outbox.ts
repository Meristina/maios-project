// Outbox — recording-only external-intent log (FR-4, GR-2).
// Constitution Art. 2: an external-world action is REPRESENTED as an
// OutboxEntry and persisted to the injected store; it is never executed.
// There is no send / dispatch / execute / flush method anywhere in this
// class or in the OutboxStore port it depends on. Execution is
// unrepresentable in the type graph (the only status literal is 'recorded').

import type { NewOutboxIntent, OutboxEntry } from '../contracts/outbox.js';
import type { OutboxStore } from '../ports/outbox-store.port.js';
import type { Clock } from '../ports/clock.port.js';

export class Outbox {
  private seq = 0;

  constructor(
    private readonly store: OutboxStore,
    private readonly clock: Clock
  ) {}

  async record(intent: NewOutboxIntent): Promise<OutboxEntry> {
    const recordedAt = this.clock.now();
    const id = `${recordedAt}#${this.seq++}`;
    const entry: OutboxEntry = {
      kind: intent.kind,
      summary: intent.summary,
      payload: intent.payload,
      id,
      recordedAt,
      status: 'recorded'
    };
    Object.freeze(entry);
    await this.store.append(entry); // the ONLY effect of record()
    return entry;
  }

  pending(): Promise<readonly OutboxEntry[]> {
    return this.store.list();
  }
}

export function buildOutbox(store: OutboxStore, clock: Clock): Outbox {
  return new Outbox(store, clock);
}
