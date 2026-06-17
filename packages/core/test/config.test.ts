import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, ConfigError } from '@maios/core';

test('loadConfig returns a frozen, typed config for valid input', () => {
  const cfg = loadConfig({
    MAIOS_ENV: 'production',
    MAIOS_OUTBOX_STORE_PATH: '/var/maios/outbox.json',
    MAIOS_APP_VERSION: '0.1.0'
  });
  assert.equal(cfg.env, 'production');
  assert.equal(cfg.outboxStorePath, '/var/maios/outbox.json');
  assert.equal(cfg.appVersion, '0.1.0');
  assert.ok(Object.isFrozen(cfg), 'config must be frozen');
});

test('loadConfig rejects an invalid env value with ConfigError listing the bad key', () => {
  try {
    loadConfig({
      MAIOS_ENV: 'staging',
      MAIOS_OUTBOX_STORE_PATH: './outbox.json',
      MAIOS_APP_VERSION: '0.1.0'
    });
    assert.fail('expected ConfigError');
  } catch (err) {
    assert.ok(err instanceof ConfigError, 'must throw ConfigError');
    assert.ok((err as ConfigError).invalidKeys.includes('MAIOS_ENV'));
  }
});

test('loadConfig aggregates ALL missing keys into one ConfigError', () => {
  try {
    loadConfig({});
    assert.fail('expected ConfigError');
  } catch (err) {
    assert.ok(err instanceof ConfigError, 'must throw ConfigError');
    const ce = err as ConfigError;
    assert.equal(ce.invalidKeys.length, 3, 'all three required keys must be reported');
    assert.ok(ce.invalidKeys.includes('MAIOS_ENV'));
    assert.ok(ce.invalidKeys.includes('MAIOS_OUTBOX_STORE_PATH'));
    assert.ok(ce.invalidKeys.includes('MAIOS_APP_VERSION'));
  }
});

test('loadConfig treats empty-string required values as missing', () => {
  try {
    loadConfig({ MAIOS_ENV: '', MAIOS_OUTBOX_STORE_PATH: '', MAIOS_APP_VERSION: '' });
    assert.fail('expected ConfigError');
  } catch (err) {
    assert.ok(err instanceof ConfigError);
    assert.equal((err as ConfigError).invalidKeys.length, 3);
  }
});

test('loadConfig accepts all three valid env literals', () => {
  for (const env of ['development', 'test', 'production']) {
    const cfg = loadConfig({
      MAIOS_ENV: env,
      MAIOS_OUTBOX_STORE_PATH: './outbox.json',
      MAIOS_APP_VERSION: '0.1.0'
    });
    assert.equal(cfg.env, env);
  }
});
