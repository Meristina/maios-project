#!/usr/bin/env node
// MAIOS anti-scope scanner — the HARD gate.
// Constitution Article 2 (anti-scope wall); spec FR-3; plan §5.
//
// This script is the mechanical enforcement of the rule that packages/core
// holds ZERO external-I/O capability. It scans packages/core/src as text for
// forbidden imports (network, email, process, filesystem) and exits non-zero
// on any match, so the wall cannot be bypassed before build (wired as
// `prebuild`) or before commit (wired as `npm run check:anti-scope`).
//
// Zero third-party dependencies. ESM. Node 23.6+.
// This file lives in scripts/ (NOT in packages/core/src), so it is never
// scanned by itself.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const DEFAULT_TARGET = resolve(REPO_ROOT, 'packages/core/src');
const CORE_PACKAGE_DIR = resolve(REPO_ROOT, 'packages/core');
const CORE_PACKAGE_JSON = resolve(CORE_PACKAGE_DIR, 'package.json');

// Optional explicit target (used by the teeth regression test and fixture
// validation). Defaults to the real core source tree.
const targetArg = process.argv[2];
const target = targetArg ? resolve(targetArg) : DEFAULT_TARGET;
// The core deps assertion (plan §5) is a property of the real @maios/core
// package, so it runs when the resolved target IS packages/core (default or
// passed explicitly) — and is skipped for temp fixtures outside it.
const isCoreTarget = target === CORE_PACKAGE_DIR || target.startsWith(CORE_PACKAGE_DIR + sep);

// Denylist grouped by class (Constitution Art. 2; plan §5).
// Match bare + node:-prefixed specifiers; see forbiddenClass() below.
const DENYLIST = {
  network: ['http', 'https', 'net', 'dgram', 'dns', 'tls', 'fetch', 'undici', 'axios', 'got', 'node-fetch'],
  email: ['nodemailer', '@sendgrid', 'smtp', 'mailgun', 'ses'],
  process: ['child_process', 'cluster', 'worker_threads'],
  filesystem: ['fs']
};

// Source extensions scanned as text (superset of .ts for defense in depth).
const SOURCE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts']);

function walkSources(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkSources(p));
    } else if (entry.isFile()) {
      const dot = entry.name.lastIndexOf('.');
      if (dot > 0 && SOURCE_EXTS.has(entry.name.slice(dot))) out.push(p);
    }
  }
  return out;
}

function baseOf(spec) {
  const s = spec.replace(/^node:/, '');
  if (s.startsWith('@')) {
    const seg = s.split('/');
    return seg.length >= 2 ? `${seg[0]}/${seg[1]}` : s;
  }
  return s.split('/')[0];
}

function forbiddenClass(spec) {
  if (spec.startsWith('.') || spec.startsWith('/')) return null; // relative / absolute path
  const b = baseOf(spec);
  if (b === 'fs' || b.startsWith('fs/')) return 'filesystem';
  if (b === 'child_process' || b === 'cluster' || b === 'worker_threads') return 'process';
  if (['http', 'https', 'net', 'dgram', 'dns', 'tls', 'fetch', 'undici', 'axios', 'got'].includes(b) ||
      b === 'node-fetch' || b.startsWith('node-fetch/')) return 'network';
  if (b === 'nodemailer' || b.startsWith('nodemailer/') ||
      b.startsWith('@sendgrid') ||
      b.startsWith('smtp') ||
      b.includes('mailgun') ||
      b === 'ses' || b.startsWith('ses-') || b.endsWith('-ses') || b.endsWith('/ses')) return 'email';
  return null;
}

function lineOf(text, idx) {
  let n = 1;
  for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

// Specifier-extraction regexes (operate on full file text; multi-line safe
// because char classes exclude quotes rather than using dot).
const SPEC_PATTERNS = [
  /\bfrom\s+['"]([^'"]+)['"]/g,            // import ... from / export ... from
  /\bimport\s+['"]([^'"]+)['"]/g,          // side-effect import
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // dynamic import (literal)
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g // require (literal)
];

const files = walkSources(target);
const violations = [];

// --- Self-guards (plan §5) ------------------------------------------------
// (c1) denylist must be non-empty (guards against an accidental wipe that
//      would make the scanner trivially green).
const denylistFlat = Object.values(DENYLIST).flat();
if (denylistFlat.length === 0) {
  console.error('anti-scope: self-guard failed — denylist is empty.');
  process.exit(1);
}
// (c2) the walk must have visited > 0 files (so emptying/deleting core to
//      force a green run also fails). Empty OR missing scan target => fail.
if (files.length === 0) {
  console.error(`anti-scope: self-guard failed — no source files found under ${target}.`);
  process.exit(1);
}

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const rel = relative(REPO_ROOT, file);
  // Forbidden import specifiers (denylist by class).
  for (const re of SPEC_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const cls = forbiddenClass(m[1]);
      if (cls) violations.push({ rel, line: lineOf(text, m.index), token: m[1], cls });
    }
  }
  // (a) config-boundary leg (FR-2 resolution): no process.env in core.
  const PE_RE = /\bprocess\.env\b/g;
  let pm;
  while ((pm = PE_RE.exec(text)) !== null) {
    violations.push({ rel, line: lineOf(text, pm.index), token: 'process.env', cls: 'config-boundary' });
  }
  // (b) ban non-literal require()/import() arguments in core (closes
  //     string-concatenation / dynamic obfuscation of forbidden imports).
  for (const re of [/\bimport\s*\(([^)]*)\)/g, /\brequire\s*\(([^)]*)\)/g]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const inner = m[1].trim();
      if (!/^['"][^'"]*['"]$/.test(inner)) {
        violations.push({ rel, line: lineOf(text, m.index), token: m[0], cls: 'non-literal-import' });
      }
    }
  }
}

// (d) core deps assertion (core target only): @maios/core must declare
//     zero runtime dependencies, closing the install/transitive vector.
//     Runs whenever the resolved target is packages/core (default or an
//     explicit core path), not for temp fixtures.
if (isCoreTarget) {
  if (!existsSync(CORE_PACKAGE_JSON)) {
    console.error(`anti-scope: missing ${relative(REPO_ROOT, CORE_PACKAGE_JSON)} (core deps assertion).`);
    process.exit(1);
  }
  const pkg = JSON.parse(readFileSync(CORE_PACKAGE_JSON, 'utf8'));
  const deps = pkg.dependencies || {};
  if (Object.keys(deps).length !== 0) {
    console.error(`anti-scope: @maios/core must have zero runtime dependencies; found: ${JSON.stringify(deps)}`);
    process.exit(1);
  }
}

if (violations.length > 0) {
  for (const v of violations) {
    console.error(`anti-scope: ${v.rel}:${v.line} forbidden ${v.cls} import: ${v.token}`);
  }
  console.error(`anti-scope: ${violations.length} violation(s) — HARD gate failed (Constitution Art. 2).`);
  process.exit(1);
}

console.log(`anti-scope: OK — ${files.length} file(s) scanned, no external-I/O capability in core.`);
process.exit(0);
