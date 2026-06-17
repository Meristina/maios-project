// loadConfig — pure configuration loader (FR-2 resolution, plan §1/§4.1).
//
// Pure: takes the raw environment as an EXPLICIT argument, validates and
// normalizes it with hand-written plain-TS guards (NO zod), and returns a
// frozen MaiosConfig. Throws ConfigError aggregating EVERY invalid/missing
// key at once. This module never accesses the host environment directly
// (enforced by the anti-scope scanner's config-boundary leg).

import type { MaiosConfig, MaiosEnv } from './schema.js';

export class ConfigError extends Error {
  readonly invalidKeys: readonly string[];

  constructor(errors: readonly { key: string; reason: string }[]) {
    super('Invalid MAIOS configuration: ' + errors.map(e => `${e.key} (${e.reason})`).join('; '));
    this.name = 'ConfigError';
    this.invalidKeys = errors.map(e => e.key);
  }
}

const VALID_ENVS: readonly MaiosEnv[] = ['development', 'test', 'production'];

function isMaiosEnv(value: string): value is MaiosEnv {
  return (VALID_ENVS as readonly string[]).includes(value);
}

export function loadConfig(rawEnv: Record<string, string | undefined>): MaiosConfig {
  const errors: { key: string; reason: string }[] = [];

  const env = rawEnv.MAIOS_ENV;
  if (env === undefined || env === '') {
    errors.push({ key: 'MAIOS_ENV', reason: 'missing' });
  } else if (!isMaiosEnv(env)) {
    errors.push({ key: 'MAIOS_ENV', reason: `invalid: "${env}"` });
  }

  const outboxStorePath = rawEnv.MAIOS_OUTBOX_STORE_PATH;
  if (outboxStorePath === undefined || outboxStorePath === '') {
    errors.push({ key: 'MAIOS_OUTBOX_STORE_PATH', reason: 'missing' });
  }

  const appVersion = rawEnv.MAIOS_APP_VERSION;
  if (appVersion === undefined || appVersion === '') {
    errors.push({ key: 'MAIOS_APP_VERSION', reason: 'missing' });
  }

  if (errors.length > 0) throw new ConfigError(errors);

  return Object.freeze({
    env: env as MaiosEnv,
    outboxStorePath: outboxStorePath as string,
    appVersion: appVersion as string,
  }) as MaiosConfig;
}
