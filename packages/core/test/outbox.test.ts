import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Outbox, buildOutbox } from '@maios/core';
import type { Clock, OutboxEntry, OutboxStore } from '@maios/core';

// In-memory fake of the OutboxStore port. It records every method invocation
// in `calls` so the test can prove record() touches the store ONLY via the
// expected append call (and pending() only via list). There is no outbound
// path anywhere in the type graph (the OutboxStore port has only
// append/list), so recording an intent performs no external action. The
// anti-scope scanner over packages/core/src is the structural proof of that
// absence; this call-log check is the behavioral proof.
class FakeOutboxStore implements OutboxStore {
  readonly appended: OutboxEntry[] = [];
  readonly calls: string[] = [];

  async append(entry: OutboxEntry): Promise<void> {
    this.calls.push('append');
    this.appended.push(entry);
  }

  async list(): Promise<readonly OutboxEntry[]> {
    this.calls.push('list');
    return this.appended;
  }
}

class FakeClock implements Clock {
  now(): string {
    return '2026-06-17T00:00:00.000Z';
  }
}

test('Outbox.record persists an intent with status "recorded" and performs no external action', async () => {
  const store = new FakeOutboxStore();
  const outbox = new Outbox(store, new FakeClock());

  const entry = await outbox.record({
    kind: 'email',
    summary: 'Quarterly review handoff',
    payload: { draftRef: 'brief-q2.md' }
  });

  assert.equal(entry.status, 'recorded');
  assert.equal(entry.kind, 'email');
  assert.equal(entry.summary, 'Quarterly review handoff');
  assert.equal(entry.recordedAt, '2026-06-17T00:00:00.000Z');
  assert.ok(typeof entry.id === 'string' && entry.id.length > 0);
  assert.ok(Object.isFrozen(entry), 'recorded entry must be frozen');

  // record() must touch the store ONLY via the expected append call — no
  // list, no other method, no outbound effect. This is the real "no external
  // action" check: the call log is exactly ['append'] right after record().
  assert.deepEqual(store.calls, ['append']);

  // retrievable via pending() / list()
  const pending = await outbox.pending();
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, entry.id);
  assert.equal(pending[0].status, 'recorded');
  assert.equal(store.appended.length, 1);

  // the full store interaction is exactly append then list — nothing else
  assert.deepEqual(store.calls, ['append', 'list']);
});

test('buildOutbox constructs an Outbox from injected ports', async () => {
  const store = new FakeOutboxStore();
  const outbox = buildOutbox(store, new FakeClock());
  const entry = await outbox.record({ kind: 'message', summary: 'ping', payload: {} });
  assert.equal(entry.status, 'recorded');
  assert.equal((await outbox.pending()).length, 1);
});

test('Outbox.record yields distinct ids for successive intents', async () => {
  const outbox = new Outbox(new FakeOutboxStore(), new FakeClock());
  const a = await outbox.record({ kind: 'email', summary: 'a', payload: {} });
  const b = await outbox.record({ kind: 'email', summary: 'b', payload: {} });
  assert.notEqual(a.id, b.id);
});
