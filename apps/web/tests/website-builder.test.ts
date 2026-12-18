import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SiteBlockRenderer } from '@bizzos/ui';
import {
  FIXTURE_WEBSITE_ID,
  INITIAL_DRAFT_BLOCKS,
  INITIAL_REVISIONS,
  PUBLISHED_MANIFEST_BY_HOST,
  resolvePublishedManifestForHost,
  rollbackRevisions,
  validateDomainVerification,
  validateDraftSave,
  validatePublishRequest,
} from '../src/app/(workspace)/workspace/website/model';
import {
  buildRouteSecurityHeaders,
  isWorkspacePath,
  resolveCacheControlHeader,
} from '../src/lib/cache-headers';

describe('P4W-T05 website builder draft isolation & contract validation', () => {
  it('isolates unpublished drafts from public published manifests', () => {
    // Draft heading includes "(Draft)" while published manifest does not
    expect(INITIAL_DRAFT_BLOCKS[0]?.heading).toContain('(Draft)');
    const live = resolvePublishedManifestForHost('shop.acmeretail.example');
    expect(live).not.toBeNull();
    expect(live?.blocks[0]?.heading).toBe('Acme Retail Storefront');

    // Unverified or unknown hostnames never resolve a manifest
    expect(resolvePublishedManifestForHost('unverified.example')).toBeNull();
    expect(PUBLISHED_MANIFEST_BY_HOST['unverified.example']).toBeUndefined();
  });

  it('validates draft save, domain normalization, and publish requests', () => {
    expect(validateDraftSave(INITIAL_DRAFT_BLOCKS, 2)).toBe(true);
    expect(validateDomainVerification('Shop.Example.COM').success).toBe(true);
    expect(validateDomainVerification('http://invalid host').success).toBe(false);
    expect(validatePublishRequest(FIXTURE_WEBSITE_ID).success).toBe(true);
  });
});

describe('P4W-T05 rollback UI state & XSS-safe public rendering', () => {
  it('switches active publication revision on rollback without mutating history', () => {
    const targetId = INITIAL_REVISIONS[1]?.revisionId ?? '';
    const rolledBack = rollbackRevisions(INITIAL_REVISIONS, targetId);

    expect(rolledBack).toHaveLength(2);
    expect(rolledBack.find((r) => r.revisionId === targetId)?.isActive).toBe(true);
    expect(rolledBack.find((r) => r.revisionId !== targetId)?.isActive).toBe(false);
  });

  it('escapes untrusted HTML/script content in SiteBlockRenderer', () => {
    const html = renderToStaticMarkup(
      createElement(SiteBlockRenderer, {
        block: {
          id: 'blk-sec',
          kind: 'text',
          schemaVersion: 1,
          heading: '<script>alert(1)</script>',
          body: '<img src=x onerror=alert(2)>',
        },
      }),
    );
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img ');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});

describe('P4W-T05 public vs authenticated cache separation (T-FND-009, SEC-14)', () => {
  it('enforces no-store, private on /workspace/website* and public caching on /site/*', () => {
    expect(isWorkspacePath('/workspace/website')).toBe(true);
    expect(isWorkspacePath('/workspace/website/domains')).toBe(true);
    expect(isWorkspacePath('/site/shop.acmeretail.example')).toBe(false);

    expect(resolveCacheControlHeader('/workspace/website')).toBe('no-store, private');
    expect(resolveCacheControlHeader('/workspace/website/domains')).toBe('no-store, private');
    expect(buildRouteSecurityHeaders('/workspace/website')['Pragma']).toBe('no-cache');

    const publicHeaders = buildRouteSecurityHeaders('/site/shop.acmeretail.example');
    expect(publicHeaders['Cache-Control']).toContain('public');
    expect(publicHeaders['Cache-Control']).not.toContain('no-store');
    expect(publicHeaders['Pragma']).toBeUndefined();
  });
});
