#!/usr/bin/env node
/**
 * Verifies workspace dependency licenses against the Business OS two-tier policy (ADR-023):
 *   - Production (`--prod`): MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, BlueOak-1.0.0
 *   - Full/Dev: production allowlist + Python-2.0, MPL-2.0
 *
 * Usage:
 *   node scripts/verify-licenses.mjs
 *   node scripts/verify-licenses.mjs --input path/to/licenses.json [--prod]
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PROD_ALLOWED_LICENSES = new Set([
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'BlueOak-1.0.0',
]);

const FULL_ALLOWED_LICENSES = new Set([...PROD_ALLOWED_LICENSES, 'Python-2.0', 'MPL-2.0']);

function stripOuterParens(expr) {
  let trimmed = expr.trim();
  while (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < trimmed.length; i += 1) {
      if (trimmed[i] === '(') depth += 1;
      else if (trimmed[i] === ')') depth -= 1;
      if (depth === 0 && i < trimmed.length - 1) {
        wrapsWhole = false;
        break;
      }
    }
    if (!wrapsWhole) break;
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isAllowedLicense(raw, allowedSet) {
  const expr = stripOuterParens(String(raw ?? ''));
  if (!expr) return false;

  // Dual-licensed packages pass if at least one option is allowed.
  const orParts = expr.split(/\s+OR\s+/);
  if (orParts.length > 1) {
    return orParts.some((part) => isAllowedLicense(part, allowedSet));
  }

  // Conjunctive licenses require every constituent license to be allowed.
  const andParts = expr.split(/\s+AND\s+/);
  if (andParts.length > 1) {
    return andParts.every((part) => isAllowedLicense(part, allowedSet));
  }

  return allowedSet.has(expr);
}

function runPnpmLicenses(prodOnly) {
  const cmd = prodOnly ? 'pnpm licenses list --prod --json' : 'pnpm licenses list --json';
  const raw = execSync(cmd, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(raw || '{}');
}

function checkReport(report, allowedSet, tierLabel) {
  const violations = [];
  let checkedCount = 0;

  for (const [license, packages] of Object.entries(report)) {
    const pkgList = Array.isArray(packages) ? packages : [];
    checkedCount += pkgList.length;

    if (!isAllowedLicense(license, allowedSet)) {
      for (const pkg of pkgList) {
        const name = pkg?.name ?? '<unknown>';
        const versions = Array.isArray(pkg?.versions) ? pkg.versions.join(', ') : '';
        violations.push(`${name}${versions ? `@${versions}` : ''} (${license})`);
      }
      if (pkgList.length === 0) {
        violations.push(`<unspecified package> (${license})`);
      }
    }
  }

  if (violations.length > 0) {
    console.error(`Disallowed ${tierLabel} dependency licenses detected:`);
    for (const v of violations) {
      console.error(`  - ${v}`);
    }
    return { ok: false, checkedCount };
  }

  console.log(`License check passed [${tierLabel}] (${checkedCount} package entries verified).`);
  return { ok: true, checkedCount };
}

function main() {
  const inputIdx = process.argv.indexOf('--input');
  if (inputIdx !== -1) {
    const filePath = process.argv[inputIdx + 1];
    if (!filePath) {
      throw new Error('Missing file path after --input');
    }
    const prodOnly = process.argv.includes('--prod');
    const report = JSON.parse(readFileSync(filePath, 'utf8'));
    const res = checkReport(
      report,
      prodOnly ? PROD_ALLOWED_LICENSES : FULL_ALLOWED_LICENSES,
      prodOnly ? 'prod-fixture' : 'full-fixture',
    );
    if (!res.ok) process.exit(1);
    return;
  }

  const prodRes = checkReport(runPnpmLicenses(true), PROD_ALLOWED_LICENSES, 'prod');
  const fullRes = checkReport(runPnpmLicenses(false), FULL_ALLOWED_LICENSES, 'full');

  if (!prodRes.ok || !fullRes.ok) {
    process.exit(1);
  }
}

main();
