#!/usr/bin/env node
// maios — CLI entry point (FR-5, US-4). Versioned contract: `version` and
// `status` now; more verbs in later bricks. Wiring proof for B0.1.
//
// `version` prints the package version (always available, no config needed).
// `status` loads config from the host environment and prints a summary,
// exiting non-zero if configuration is unavailable.

import { readFile } from 'node:fs/promises';
import { buildApp } from '../composition.js';

async function readCliVersion(): Promise<string> {
  const pkgUrl = new URL('../../package.json', import.meta.url);
  const pkg: { version?: string } = JSON.parse(await readFile(pkgUrl, 'utf8'));
  return pkg.version ?? '0.0.0';
}

function printUsage(): void {
  console.error('Usage: maios <version|status>');
}

async function main(): Promise<number> {
  const verb = process.argv[2];

  if (verb === 'version') {
    const version = await readCliVersion();
    console.log(`maios ${version}`);
    return 0;
  }

  if (verb === 'status') {
    try {
      const app = buildApp();
      const pending = await app.outbox.pending();
      console.log('maios status');
      console.log(`  env:             ${app.config.env}`);
      console.log(`  appVersion:      ${app.config.appVersion}`);
      console.log(`  outboxStorePath: ${app.config.outboxStorePath}`);
      console.log(`  pending intents: ${pending.length}`);
      return 0;
    } catch (err) {
      console.error(`maios: status unavailable — ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
  }

  printUsage();
  return 2;
}

const code = await main();
process.exit(code);
