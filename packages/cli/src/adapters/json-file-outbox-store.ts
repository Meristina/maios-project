// JsonFileOutboxStore — the ONLY place the filesystem is touched in MAIOS
// (plan §2: fs-lives-in-adapters). Implements the core OutboxStore port via
// a read-modify-write of a JSON array at the configured path. There is no
// execute/dispatch path here: this adapter only appends and lists recorded
// intents, exactly as the port allows.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { OutboxEntry, OutboxStore } from '@maios/core';

export class JsonFileOutboxStore implements OutboxStore {
  constructor(private readonly filePath: string) {}

  async append(entry: OutboxEntry): Promise<void> {
    const entries = await this.readAll();
    entries.push(entry);
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(entries, null, 2), 'utf8');
  }

  async list(): Promise<readonly OutboxEntry[]> {
    return this.readAll();
  }

  private async readAll(): Promise<OutboxEntry[]> {
    try {
      const data = await readFile(this.filePath, 'utf8');
      const parsed: unknown = JSON.parse(data);
      return Array.isArray(parsed) ? (parsed as OutboxEntry[]) : [];
    } catch (err) {
      if (err !== null && typeof err === 'object' && (err as NodeJS.ErrnoException).code === 'ENOENT') {
        return []; // no store file yet === no recorded intents
      }
      throw err;
    }
  }
}
