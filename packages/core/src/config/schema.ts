// MaiosConfig — the single typed configuration boundary (FR-2).
// core DEFINES and VALIDATES this shape; it never reads the host environment
// directly (plan §1). cli reads the host environment and passes the raw
// values into loadConfig.

export type MaiosEnv = 'development' | 'test' | 'production';

export interface MaiosConfig {
  readonly env: MaiosEnv;
  readonly outboxStorePath: string;
  readonly appVersion: string;
}
