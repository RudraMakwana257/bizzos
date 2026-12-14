import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE_EXT_RE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.turbo', '.next', 'coverage']);

const WEB_FORBIDDEN_IMPORT_RE =
  /(?:from\s+['"]|import\s*\(\s*['"]|require\s*\(\s*['"])(?:@bizzos\/database|pg|kysely)(?:\/[^'"]*)?['"]/;
const INTERNAL_SRC_IMPORT_RE =
  /(?:from\s+['"]|import\s*\(\s*['"]|require\s*\(\s*['"])(?:@bizzos\/[^/'"]+\/src(?:\/[^'"]*)?|\.\.\/[^'"]*\/src(?:\/[^'"]*)?)['"]/;
const BANNED_ANY_OR_SUPPRESSION_RE =
  /(?:\bas\s+any\b|:\s*any\b|<any>|@ts-ignore\b|@ts-nocheck\b|eslint-disable[^\n]*@typescript-eslint\/no-explicit-any)/;
const HARDCODED_APP_NAME_RE = /['"`]Business OS['"`]/;

function collectSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && SOURCE_EXT_RE.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

export function findBoundaryViolations(rootDir: string): string[] {
  const violations: string[] = [];

  // ADR-016: Canonical package names are packages/database and packages/permissions.
  for (const forbiddenDir of ['packages/db', 'packages/authz']) {
    if (existsSync(path.join(rootDir, forbiddenDir))) {
      violations.push(`Forbidden legacy directory exists: ${forbiddenDir}`);
    }
  }

  // ADR-006: Web app must not import database packages or drivers directly.
  const webDir = path.join(rootDir, 'apps/web');
  for (const file of collectSourceFiles(webDir)) {
    const rel = path.relative(rootDir, file);
    const content = readFileSync(file, 'utf8');
    if (WEB_FORBIDDEN_IMPORT_RE.test(content)) {
      violations.push(`Direct DB import forbidden in web: ${rel}`);
    }
  }

  // Workspace packages and apps must import package entrypoints, never another package's src/.
  const workspaceRoots = [path.join(rootDir, 'packages'), path.join(rootDir, 'apps')];
  for (const base of workspaceRoots) {
    for (const file of collectSourceFiles(base)) {
      const rel = path.relative(rootDir, file);
      const content = readFileSync(file, 'utf8');

      if (INTERNAL_SRC_IMPORT_RE.test(content)) {
        violations.push(`Internal src/ import across boundary: ${rel}`);
      }
      if (BANNED_ANY_OR_SUPPRESSION_RE.test(content)) {
        violations.push(`Banned any or typecheck suppression: ${rel}`);
      }
      const inConfigPkg =
        rel.startsWith(`packages${path.sep}config${path.sep}`) ||
        rel.startsWith('packages/config/');
      if (!inConfigPkg && HARDCODED_APP_NAME_RE.test(content)) {
        violations.push(`Hardcoded "Business OS" outside @bizzos/config: ${rel}`);
      }
    }
  }

  return violations;
}

describe('architecture boundaries', () => {
  it('enforces ADR-016, ADR-006, package entrypoints, strict types, and APP_NAME across the repo', () => {
    expect(findBoundaryViolations(REPO_ROOT)).toEqual([]);
  });

  it('fails when tested against synthetic boundary-violation fixtures', () => {
    const sandbox = mkdtempSync(path.join(tmpdir(), 'bizzos-arch-'));
    try {
      mkdirSync(path.join(sandbox, 'packages/db'), { recursive: true });
      mkdirSync(path.join(sandbox, 'apps/web/src'), { recursive: true });
      mkdirSync(path.join(sandbox, 'packages/sample/src'), { recursive: true });

      writeFileSync(
        path.join(sandbox, 'apps/web/src/page.ts'),
        "import { sql } from '@bizzos/database';\nexport const q = sql;\n",
      );
      writeFileSync(
        path.join(sandbox, 'packages/sample/src/bad.ts'),
        [
          "import { loadConfig } from '@bizzos/config/src/index.js';",
          'export const x = (loadConfig as any)();',
          "export const title = 'Business OS';",
        ].join('\n'),
      );

      const violations = findBoundaryViolations(sandbox);
      expect(violations).toEqual(
        expect.arrayContaining([
          'Forbidden legacy directory exists: packages/db',
          expect.stringContaining('Direct DB import forbidden in web:'),
          expect.stringContaining('Internal src/ import across boundary:'),
          expect.stringContaining('Banned any or typecheck suppression:'),
          expect.stringContaining('Hardcoded "Business OS" outside @bizzos/config:'),
        ]),
      );
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});
