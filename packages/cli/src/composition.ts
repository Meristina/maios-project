// composition.ts — the MAIOS composition root (FR-2 resolution, FR-5).
// This is the ONLY place in the repo that reads the host environment
// (plan §1/T17) and the ONLY place concrete adapters are constructed.
// It loads config from the raw environment and wires the JSON-file outbox
// store + system clock into the pure core Outbox.

import { loadConfig, buildOutbox } from '@maios/core';
import type { MaiosConfig, Outbox } from '@maios/core';
import { JsonFileOutboxStore } from './adapters/json-file-outbox-store.js';
import { SystemClock } from './adapters/system-clock.js';

export interface App {
  readonly config: MaiosConfig;
  readonly outbox: Outbox;
}

export function buildApp(): App {
  const config = loadConfig(process.env); // the ONLY host-environment read in the repo
  const store = new JsonFileOutboxStore(config.outboxStorePath);
  const clock = new SystemClock();
  const outbox = buildOutbox(store, clock);
  return Object.freeze({ config, outbox });
}
