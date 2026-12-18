import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ComponentTreePalette,
  computeRevisionDiff,
  LIGHT_THEME_COLORS,
  meetsWcagAA,
  PageCanvas,
  PublicationRollbackSelector,
  sanitizeSafeHref,
  SiteBlockRenderer,
  StorefrontCheckoutSummary,
  StorefrontProductCard,
} from '../src/index.js';

describe('@bizzos/ui website builder XSS safety & sanitization', () => {
  it('sanitizes unsafe link protocols and allows safe relative/http(s) URLs', () => {
    expect(sanitizeSafeHref('javascript:alert(1)')).toBe('#');
    expect(sanitizeSafeHref('data:text/html,<script>alert(1)</script>')).toBe('#');
    expect(sanitizeSafeHref('vbscript:msgbox(1)')).toBe('#');
    expect(sanitizeSafeHref('https://store.example.com/shop')).toBe('https://store.example.com/shop');
    expect(sanitizeSafeHref('/products/tea')).toBe('/products/tea');
    expect(sanitizeSafeHref('#catalog')).toBe('#catalog');
  });

  it('escapes untrusted script/HTML payloads in SiteBlockRenderer (SEC-04)', () => {
    const html = renderToStaticMarkup(
      <SiteBlockRenderer
        block={{
          id: 'blk-xss',
          kind: 'hero',
          schemaVersion: 1,
          heading: '<script>alert("xss")</script>',
          body: '<img src=x onerror=alert(1)>',
          ctaLabel: 'Shop now',
          ctaHref: 'javascript:alert(1)',
        }}
      />,
    );

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img ');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('href="#"');
  });
});

describe('@bizzos/ui website canvas, rollback, storefront & WCAG 2.2 AA', () => {
  it('renders ComponentTreePalette and PageCanvas with keyboard/ARIA attributes', () => {
    const paletteHtml = renderToStaticMarkup(<ComponentTreePalette onInsertBlock={() => {}} />);
    expect(paletteHtml).toContain('aria-label="Component palette"');
    expect(paletteHtml).toContain('Hero Banner');

    const canvasHtml = renderToStaticMarkup(
      <PageCanvas
        viewport="tablet"
        blocks={[
          { id: 'b1', kind: 'text', schemaVersion: 1, heading: 'About', body: 'Since 1998.' },
          { id: 'b2', kind: 'cta', schemaVersion: 1, heading: 'Visit', ctaLabel: 'Contact', ctaHref: '/contact' },
        ]}
        onViewportChange={() => {}}
        onMoveBlock={() => {}}
        onRemoveBlock={() => {}}
      />,
    );
    expect(canvasHtml).toContain('data-viewport="tablet"');
    expect(canvasHtml).toContain('aria-pressed="true"');
    expect(canvasHtml).toContain('aria-label="Move b1 up"');
    expect(canvasHtml).toContain('aria-label="Remove b2"');
  });

  it('computes publication revision diff and renders rollback selector', () => {
    const v2 = {
      revisionId: 'rev-2',
      version: 2,
      publishedAt: '2026-12-18T10:00:00.000Z',
      summary: 'Added holiday hero',
      blockIds: ['b1', 'b2', 'b3'],
      isActive: true,
    };
    const v1 = {
      revisionId: 'rev-1',
      version: 1,
      publishedAt: '2026-12-10T10:00:00.000Z',
      summary: 'Initial launch',
      blockIds: ['b1', 'b4'],
      isActive: false,
    };

    const diff = computeRevisionDiff(v2, v1);
    expect(diff.addedBlockIds).toEqual(['b4']);
    expect(diff.removedBlockIds).toEqual(['b2', 'b3']);

    const html = renderToStaticMarkup(
      <PublicationRollbackSelector
        revisions={[v2, v1]}
        selectedRevisionId="rev-1"
        onSelectRevision={() => {}}
        onRollback={() => {}}
      />,
    );
    expect(html).toContain('Rollback to v1');
    expect(html).toContain('Diff vs live: +1 added, -2 removed.');
  });

  it('renders StorefrontProductCard and StorefrontCheckoutSummary with tabular-nums and WCAG contrast', () => {
    const cardHtml = renderToStaticMarkup(
      <StorefrontProductCard
        product={{
          id: 'p1',
          sku: 'SKU-TEA-250',
          name: 'Assam Leaf Tea',
          price: '240.00',
          currency: 'INR',
          inStock: true,
        }}
        onAddToBag={() => {}}
      />,
    );
    expect(cardHtml).toContain('INR 240.00');
    expect(cardHtml).toContain('tabular-nums');
    expect(cardHtml).toContain('aria-label="Add Assam Leaf Tea to bag"');

    const summaryHtml = renderToStaticMarkup(
      <StorefrontCheckoutSummary
        currency="INR"
        subtotal="240.00"
        shipping="40.00"
        tax="12.00"
        itemCount={1}
        onCheckout={() => {}}
      />,
    );
    expect(summaryHtml).toContain('INR 292.00');
    expect(summaryHtml).toContain('verified on the server at checkout');
    expect(meetsWcagAA(LIGHT_THEME_COLORS.textPrimary, LIGHT_THEME_COLORS.bgSurface)).toBe(true);
  });
});
