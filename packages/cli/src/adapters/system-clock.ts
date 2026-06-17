// SystemClock — cli adapter implementing the core Clock port with the real
// system clock. Keeps core deterministic and I/O-free by injection.

import type { Clock } from '@maios/core';

export class SystemClock implements Clock {
  now(): string {
    return new Date().toISOString();
  }
}
