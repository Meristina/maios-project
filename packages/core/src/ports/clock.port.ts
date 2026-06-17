// Clock port — injected time source so the core never reads the system clock
// directly (keeps the kernel deterministic and I/O-free).

export interface Clock {
  now(): string;
}
