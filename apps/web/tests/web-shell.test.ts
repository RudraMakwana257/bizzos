import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { APP_NAME } from '@bizzos/config';
import {
  buildRouteSecurityHeaders,
  isWorkspacePath,
  resolveCacheControlHeader,
} from '../src/lib/cache-headers';

const testDir = dirname(fileURLToPath(import.meta.url));

function loadTsxModule(fullPath: string): Record<string, unknown> {
  const source = readFileSync(fullPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: fullPath,
    compilerOptions: {
      target: ts.ScriptTarget.ES2023,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const baseRequire = createRequire(fullPath);
  const localRequire = (specifier: string): unknown => {
    if (specifier.startsWith('.')) {
      for (const ext of ['.tsx', '.ts']) {
        const candidate = resolve(dirname(fullPath), `${specifier}${ext}`);
        if (existsSync(candidate)) {
          return loadTsxModule(candidate);
        }
      }
    }
    return baseRequire(specifier);
  };
  const mod = { exports: {} as Record<string, unknown> };
  const wrapper = runInThisContext(`(function(require, module, exports) {\n${outputText}\n})`) as (
    req: (specifier: string) => unknown,
    moduleObj: typeof mod,
    exportsObj: typeof mod.exports,
  ) => void;
  wrapper(localRequire, mod, mod.exports);
  return mod.exports;
}

/** Load a Next.js TSX page module regardless of tsconfig jsx:preserve. */
function loadTsxPage(relativePath: string): () => ReactElement {
  const exportsObj = loadTsxModule(resolve(testDir, relativePath));
  return exportsObj['default'] as () => ReactElement;
}

describe('@bizzos/web shell and cache isolation', () => {
  it('enforces Cache-Control: no-store, private on workspace routes and public caching on public routes', () => {
    expect(isWorkspacePath('/workspace')).toBe(true);
    expect(isWorkspacePath('/workspace/settings')).toBe(true);
    expect(isWorkspacePath('/admin')).toBe(true);
    expect(isWorkspacePath('/')).toBe(false);
    expect(isWorkspacePath('/status')).toBe(false);

    expect(resolveCacheControlHeader('/workspace')).toBe('no-store, private');
    expect(resolveCacheControlHeader('/workspace/orders')).toBe('no-store, private');
    expect(resolveCacheControlHeader('/')).not.toContain('no-store');
    expect(resolveCacheControlHeader('/status')).not.toContain('private');

    const workspaceHeaders = buildRouteSecurityHeaders('/workspace');
    expect(workspaceHeaders['Cache-Control']).toBe('no-store, private');
    expect(workspaceHeaders['Pragma']).toBe('no-cache');
    expect(workspaceHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(workspaceHeaders['X-Frame-Options']).toBe('DENY');

    const publicHeaders = buildRouteSecurityHeaders('/');
    expect(publicHeaders['Pragma']).toBeUndefined();
    expect(publicHeaders['X-Content-Type-Options']).toBe('nosniff');
  });

  it('renders APP_NAME from @bizzos/config in public and workspace pages', () => {
    const PublicLandingPage = loadTsxPage('../src/app/(public)/page.tsx');
    const PublicStatusPage = loadTsxPage('../src/app/(public)/status/page.tsx');
    const WorkspaceHomePage = loadTsxPage('../src/app/(workspace)/workspace/page.tsx');

    const landingHtml = renderToStaticMarkup(PublicLandingPage());
    const statusHtml = renderToStaticMarkup(PublicStatusPage());
    const workspaceHtml = renderToStaticMarkup(WorkspaceHomePage());

    expect(landingHtml).toContain(APP_NAME);
    expect(statusHtml).toContain(APP_NAME);
    expect(workspaceHtml).toContain(APP_NAME);
    expect(workspaceHtml).toContain('Cache-Control: no-store, private');
  });
});
