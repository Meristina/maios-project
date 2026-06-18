// JsonlAuditLog — concrete AuditLog adapter (B0.4, T-11, FR-6, FR-10, R-5).
// I/O lives ONLY here (fs-lives-in-adapters). Implements the core AuditLog
// port with one append-only JSONL file per envelope.
//
// append(line): opens the envelope's file with O_APPEND (atomic appends,
// single-process — R-2) and fsyncs after each write for durability (FR-10,
// D-6). Never edits/reorders/deletes (FR-6, SC-5).
// read(id): reads the envelope's file into raw lines (I/O); returns [] for a
// non-existent file (no log yet). The caller (core project) decodes + folds.
// safeFilename(id): ENCODES the id, never interpolates it raw (R-5 path
// traversal defense). Uses percent-encoding of the brand's underlying string.
//
// No `as` cast forges an EnvelopeId (R-1): the adapter accepts the branded
// type and reads its underlying string via String(), which is structural.

import { open, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { AuditLog, EnvelopeId } from '@maios/core';

export class JsonlAuditLog implements AuditLog {
  constructor(private readonly baseDir: string) {}

  async append(line: string): Promise<void> {
    // The line already carries the envelopeId (it's a record field); but
    // append() needs to know WHICH file. The composition root calls append
    // with a line it built for a known id; to keep the port signature
    // append(line) we parse the id out of the line here. This is pure string
    // parsing (JSON.parse), not I/O, and keeps the port line-oriented (D-3).
    const idString = envelopeIdStringFromLine(line);
    const filePath = this.pathFor(idString);
    await mkdir(this.baseDir, { recursive: true });
    // O_APPEND: each write goes to end-of-file; single-process append is
    // atomic for lines < PIPE_BUF. 'a' flag = O_APPEND | O_CREAT | O_WRONLY.
    const handle = await open(filePath, 'a');
    try {
      await handle.writeFile(line + '\n');
      await handle.sync(); // fsync for durability (FR-10, D-6)
    } finally {
      await handle.close();
    }
  }

  async read(id: EnvelopeId): Promise<readonly string[]> {
    const filePath = this.pathFor(String(id));
    try {
      const data = await readFile(filePath, 'utf8');
      // Split into lines; drop the trailing empty string from the final '\n'.
      // A torn final line (no trailing newline, partial JSON) is returned
      // AS-IS — core decode() will reject it (FR-13 / SC-9 adapter boundary).
      const lines = data.split('\n');
      if (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
      }
      return lines;
    } catch (err) {
      if (err !== null && typeof err === 'object' && (err as NodeJS.ErrnoException).code === 'ENOENT') {
        return []; // no log file yet === no recorded entries
      }
      throw err;
    }
  }

  // ENCODE the id, never interpolate raw (R-5). encodeURIComponent escapes
  // '/', '..', ':', spaces, unicode, etc. — the resulting filename contains
  // only [A-Za-z0-9%._~-], which is filesystem-safe and cannot traverse.
  // Accepts the raw string (the brand's underlying value) — filename
  // derivation does not need the brand, only the string content.
  private pathFor(idString: string): string {
    const safe = encodeURIComponent(idString);
    return join(this.baseDir, `${safe}.jsonl`);
  }
}

// Extract the envelopeId STRING from a JSON line (pure). The id is a
// top-level field on every record kind. Used by append() to route the line
// to the right file without widening the port signature. Returns the raw
// string (the brand's underlying value); no `as` cast to EnvelopeId (R-1) —
// the string is used only as a filename key, and core re-brands via
// makeEnvelopeId when decode() runs.
function envelopeIdStringFromLine(line: string): string {
  const parsed: unknown = JSON.parse(line);
  if (parsed === null || typeof parsed !== 'object' || !('envelopeId' in parsed)) {
    throw new Error('JsonlAuditLog.append: line has no envelopeId field');
  }
  const id = (parsed as { envelopeId: unknown }).envelopeId;
  if (typeof id !== 'string') {
    throw new Error('JsonlAuditLog.append: line envelopeId is not a string');
  }
  return id;
}
