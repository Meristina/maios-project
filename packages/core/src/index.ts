// @maios/core — the pure MAIOS kernel (Constitution Art. 2; FR-1..FR-4).
//
// ARCHITECTURAL RULE (binding for B0.1 and all later bricks):
//   fs-lives-in-adapters — this package MUST NEVER import the filesystem
//   (neither bare nor node:-prefixed). It holds ZERO external-I/O capability
//   (no network, email, child process, or filesystem). All side-effecting
//   power reaches core ONLY through injected ports (OutboxStore, Clock).
//   The JSON-file outbox store lives in the cli adapter; core touches
//   persistence solely via the OutboxStore port.
//
// Enforced mechanically by scripts/check-anti-scope.mjs (the HARD gate),
// which scans this package's src for forbidden imports, for any direct
// access to the host environment, and asserts zero runtime dependencies.

export * from './contracts/index.js';
export * from './ports/outbox-store.port.js';
export * from './ports/clock.port.js';
export * from './outbox/outbox.js';
export { loadConfig, ConfigError } from './config/load.js';
export type { MaiosConfig, MaiosEnv } from './config/schema.js';
