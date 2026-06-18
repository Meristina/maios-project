// AuditBackedEnvelopeStore — EnvelopeStore (B0.3 port) realized over the
// AuditLog (B0.4, T-16, FR-5, SC-8, D-7). I/O lives ONLY here (fs-lives-in-
// adapters). The log is the single authoritative record; there is NO second
// persistence of envelope state.
//
//   load(id) = project(read(id))  — replay the log, project to current state.
//   list()   = replay all logs in the base dir, project each.
//   save(env) = CONSISTENCY GUARD (D-7), NOT a snapshot writer. It writes
//     NOTHING: it projects the current log for env's id and asserts the
//     result matches env. On divergence it throws. All real writes go through
//     AuditLog.append at the composition root (T-18) — save never persists.
//
// Why save is a guard, not a writer (D-7): the B0.3 reducer is non-invertible
// (review_ready does not reveal the event that produced it), so save(env)
// cannot faithfully recover+append the event. Keeping it a consistency check
// preserves FR-5/SC-8 structurally (no code path snapshots state) and honors
// FR-4 (B0.3 EnvelopeStore interface unchanged).

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type {
  DeliverableEnvelope,
  EnvelopeId,
  EnvelopeStore,
} from '@maios/core';
import { project, decode } from '@maios/core';
import type { AuditLog } from '@maios/core';

export class AuditBackedEnvelopeStore implements EnvelopeStore {
  constructor(
    private readonly auditLog: AuditLog,
    private readonly baseDir: string
  ) {}

  async load(id: EnvelopeId): Promise<DeliverableEnvelope | null> {
    const lines = await this.auditLog.read(id);
    if (lines.length === 0) return null; // no log yet -> no envelope
    const r = project(lines);
    if (!r.ok) {
      // Corruption / illegal entry: surface loudly (FR-13), never silent.
      throw new Error(`AuditBackedEnvelopeStore.load: corrupt log for ${id}: ${JSON.stringify(r.error)}`);
    }
    return r.value;
  }

  async list(): Promise<readonly DeliverableEnvelope[]> {
    // Replay every log file in the base dir. Each file is one envelope's log.
    let entries: string[];
    try {
      entries = readdirSync(this.baseDir);
    } catch (err) {
      if (err !== null && typeof err === 'object' && (err as NodeJS.ErrnoException).code === 'ENOENT') {
        return []; // no base dir yet -> no envelopes
      }
      throw err;
    }
    const out: DeliverableEnvelope[] = [];
    for (const entry of entries) {
      if (!entry.endsWith('.jsonl')) continue;
      const lines = await this.readLinesForFile(join(this.baseDir, entry));
      if (lines.length === 0) continue;
      const r = project(lines);
      if (!r.ok) {
        throw new Error(`AuditBackedEnvelopeStore.list: corrupt log ${entry}: ${JSON.stringify(r.error)}`);
      }
      out.push(r.value);
    }
    return out;
  }

  // D-7: save is a CONSISTENCY GUARD. It writes NOTHING and throws on
  // divergence. Callers persist via AuditLog.append at the composition root.
  async save(env: DeliverableEnvelope): Promise<void> {
    const current = await this.load(env.core.id);
    if (current === null) {
      throw new Error(`AuditBackedEnvelopeStore.save: no log for ${env.core.id} (use the composition root to create via AuditLog.append)`);
    }
    if (!envelopeEqual(current, env)) {
      throw new Error(`AuditBackedEnvelopeStore.save: divergence — log projects ${JSON.stringify(current)} but caller passed ${JSON.stringify(env)}`);
    }
    // Match: write nothing (guard passes silently).
  }

  // Read a specific file path into lines (used by list()).
  private async readLinesForFile(filePath: string): Promise<string[]> {
    const { readFile } = await import('node:fs/promises');
    try {
      const data = await readFile(filePath, 'utf8');
      const lines = data.split('\n');
      if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      return lines;
    } catch {
      return [];
    }
  }
}

// Structural equality for the consistency guard: two envelopes are equal iff
// their JSON serialization matches (all fields are readonly JSON-serializable
// primitives/objects). Pure.
function envelopeEqual(a: DeliverableEnvelope, b: DeliverableEnvelope): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Re-export decode so callers/tests can inspect records without a separate
// import (convenience; the symbol is already public from @maios/core).
export { decode };
