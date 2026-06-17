// OutboxStore port — the persistence seam for recorded intents.
// FR-4, GR-2, US-4 (read-back seam). append/list ONLY: there is deliberately
// no send / flush / dispatch / execute verb on this interface.

import type { OutboxEntry } from '../contracts/outbox.js';

export interface OutboxStore {
  append(entry: OutboxEntry): Promise<void>;
  list(): Promise<readonly OutboxEntry[]>;
}
