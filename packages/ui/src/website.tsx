'use client';

import { Money } from '@bizzos/domain-kernel';
import { formatMoneyDisplay, parseDecimalMoney } from './commerce.js';
import { Button } from './primitives.js';

export type SiteBlockKind = 'hero' | 'text' | 'product-grid' | 'cta' | 'form';
export type CanvasViewport = 'mobile' | 'tablet' | 'desktop';

export interface StorefrontProduct {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly price: string;
  readonly currency: string;
  readonly inStock: boolean;
  readonly summary?: string;
}

export interface SiteBlockNode {
  readonly id: string;
  readonly kind: SiteBlockKind;
  readonly schemaVersion: number;
  readonly heading?: string;
  readonly body?: string;
  readonly ctaLabel?: string;
  readonly ctaHref?: string;
  readonly products?: readonly StorefrontProduct[];
}

export interface PaletteBlockTemplate {
  readonly kind: SiteBlockKind;
  readonly label: string;
  readonly description: string;
}

export const WEBSITE_BLOCK_PALETTE: readonly PaletteBlockTemplate[] = [
  { kind: 'hero', label: 'Hero Banner', description: 'Primary headline, summary, and call to action.' },
  { kind: 'text', label: 'Editorial Text', description: 'Structured heading and body copy.' },
  { kind: 'product-grid', label: 'Product Grid', description: 'Storefront catalog cards with live pricing.' },
  { kind: 'cta', label: 'Call to Action', description: 'Focused conversion prompt.' },
  { kind: 'form', label: 'Inquiry Form', description: 'Safe lead capture fields.' },
] as const;

const SAFE_HREF_PROTOCOL_RE = /^(?:https?:\/\/|\/|#)/i;

function hasControlChars(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

/**
 * Sanitize link hrefs to prevent javascript:, data:, or vbscript: XSS vectors (SEC-04, §26.1).
 */
export function sanitizeSafeHref(raw: string | undefined): string {
  if (!raw) return '#';
  const trimmed = raw.trim();
  if (!trimmed || hasControlChars(trimmed)) {
    return '#';
  }
  return SAFE_HREF_PROTOCOL_RE.test(trimmed) ? trimmed : '#';
}

export interface ComponentTreePaletteProps {
  readonly onInsertBlock: (kind: SiteBlockKind) => void;
}

/** Keyboard-accessible palette of versioned, schema-typed website blocks. */
export function ComponentTreePalette({ onInsertBlock }: ComponentTreePaletteProps) {
  return (
    <aside
      aria-label="Component palette"
      className="space-y-2 rounded-md border border-slate-200 bg-white p-4"
    >
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
        Component Palette
      </h2>
      <ul className="space-y-2">
        {WEBSITE_BLOCK_PALETTE.map((tpl) => (
          <li key={tpl.kind}>
            <Button
              variant="secondary"
              size="sm"
              className="w-full justify-between text-left"
              onClick={() => {
                onInsertBlock(tpl.kind);
              }}
            >
              <span>{tpl.label}</span>
              <span className="font-mono text-xs text-slate-500">+</span>
            </Button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export interface StorefrontProductCardProps {
  readonly product: StorefrontProduct;
  readonly onAddToBag?: (product: StorefrontProduct) => void;
}

/** Storefront product card with exact Money decimal formatting and tabular-nums. */
export function StorefrontProductCard({ product, onAddToBag }: StorefrontProductCardProps) {
  const parsed = parseDecimalMoney(product.price, product.currency);
  const priceText = parsed.ok
    ? formatMoneyDisplay(parsed.money)
    : `${product.currency} ${product.price}`;

  return (
    <article
      data-sku={product.sku}
      className="flex flex-col justify-between gap-4 rounded-md border border-slate-200 bg-white p-4"
    >
      <div className="space-y-1.5">
        <p className="font-mono text-xs text-slate-500">{product.sku}</p>
        <h3 className="text-base font-semibold text-slate-950">{product.name}</h3>
        {product.summary ? <p className="text-sm text-slate-600">{product.summary}</p> : null}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div>
          <p className="font-mono text-sm font-semibold tabular-nums text-slate-950">
            {priceText}
          </p>
          <p className="text-xs text-slate-600">
            {product.inStock ? 'In stock' : 'Out of stock'}
          </p>
        </div>
        {onAddToBag ? (
          <Button
            variant="primary"
            size="sm"
            disabled={!product.inStock}
            aria-label={`Add ${product.name} to bag`}
            onClick={() => {
              onAddToBag(product);
            }}
          >
            Add to bag
          </Button>
        ) : null}
      </div>
    </article>
  );
}

export interface SiteBlockRendererProps {
  readonly block: SiteBlockNode;
  readonly onAddToBag?: (product: StorefrontProduct) => void;
}

/**
 * Safe escaped block renderer: renders all untrusted strings via React text nodes
 * and sanitizes href attributes. Zero dangerouslySetInnerHTML or executable JS.
 */
export function SiteBlockRenderer({ block, onAddToBag }: SiteBlockRendererProps) {
  const safeHref = sanitizeSafeHref(block.ctaHref);

  if (block.kind === 'hero') {
    return (
      <section aria-label={block.heading ?? 'Hero'} className="space-y-4 py-6">
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          {block.heading ?? 'Storefront Headline'}
        </h2>
        {block.body ? <p className="max-w-2xl text-base text-slate-600">{block.body}</p> : null}
        {block.ctaLabel ? (
          <div>
            <a
              href={safeHref}
              className="inline-flex min-h-[44px] items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {block.ctaLabel}
            </a>
          </div>
        ) : null}
      </section>
    );
  }

  if (block.kind === 'product-grid') {
    const products = block.products ?? [];
    return (
      <section aria-label={block.heading ?? 'Products'} className="space-y-4 py-4">
        {block.heading ? (
          <h2 className="text-lg font-semibold text-slate-950">{block.heading}</h2>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <StorefrontProductCard
              key={product.id}
              product={product}
              {...(onAddToBag ? { onAddToBag } : {})}
            />
          ))}
        </div>
      </section>
    );
  }

  if (block.kind === 'cta') {
    return (
      <section
        aria-label={block.heading ?? 'Call to action'}
        className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50 p-5"
      >
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-950">{block.heading ?? 'Ready?'}</h2>
          {block.body ? <p className="text-sm text-slate-600">{block.body}</p> : null}
        </div>
        {block.ctaLabel ? (
          <a
            href={safeHref}
            className="inline-flex min-h-[44px] items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {block.ctaLabel}
          </a>
        ) : null}
      </section>
    );
  }

  if (block.kind === 'form') {
    return (
      <section
        aria-label={block.heading ?? 'Inquiry'}
        className="space-y-2 rounded-md border border-slate-200 bg-white p-5"
      >
        <h2 className="text-base font-semibold text-slate-950">{block.heading ?? 'Contact us'}</h2>
        {block.body ? <p className="text-sm text-slate-600">{block.body}</p> : null}
        <p className="text-xs text-slate-500">Protected form submission (CSRF & rate-limit guarded).</p>
      </section>
    );
  }

  return (
    <section aria-label={block.heading ?? 'Content'} className="space-y-2 py-2">
      {block.heading ? <h2 className="text-lg font-semibold text-slate-950">{block.heading}</h2> : null}
      {block.body ? <p className="text-sm leading-relaxed text-slate-700">{block.body}</p> : null}
    </section>
  );
}

export interface PageCanvasProps {
  readonly blocks: readonly SiteBlockNode[];
  readonly viewport: CanvasViewport;
  readonly onViewportChange: (next: CanvasViewport) => void;
  readonly onMoveBlock?: (blockId: string, direction: 'up' | 'down') => void;
  readonly onRemoveBlock?: (blockId: string) => void;
}

const VIEWPORT_MAX_WIDTH: Record<CanvasViewport, string> = {
  mobile: 'max-w-sm',
  tablet: 'max-w-2xl',
  desktop: 'max-w-full',
};

/** Responsive page builder canvas with keyboard-accessible viewport & block controls. */
export function PageCanvas({
  blocks,
  viewport,
  onViewportChange,
  onMoveBlock,
  onRemoveBlock,
}: PageCanvasProps) {
  return (
    <div className="space-y-4" data-testid="page-canvas" data-viewport={viewport}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          Preview Canvas
        </span>
        <div role="group" aria-label="Viewport size" className="flex gap-1.5">
          {(['mobile', 'tablet', 'desktop'] as const).map((vp) => (
            <Button
              key={vp}
              variant={viewport === vp ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={viewport === vp}
              onClick={() => {
                onViewportChange(vp);
              }}
            >
              {vp}
            </Button>
          ))}
        </div>
      </div>

      <div
        className={[
          'mx-auto space-y-4 rounded-md border border-slate-200 bg-white p-5',
          VIEWPORT_MAX_WIDTH[viewport],
        ].join(' ')}
      >
        {blocks.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-600">
            Select a block from the palette to start building this page.
          </p>
        ) : (
          blocks.map((block, index) => (
            <div key={block.id} className="space-y-2 border-b border-slate-100 pb-4 last:border-b-0">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono">
                  {block.id} · {block.kind} (v{String(block.schemaVersion)})
                </span>
                <div className="flex gap-1">
                  {onMoveBlock ? (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={index === 0}
                        aria-label={`Move ${block.id} up`}
                        onClick={() => {
                          onMoveBlock(block.id, 'up');
                        }}
                      >
                        ↑
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={index === blocks.length - 1}
                        aria-label={`Move ${block.id} down`}
                        onClick={() => {
                          onMoveBlock(block.id, 'down');
                        }}
                      >
                        ↓
                      </Button>
                    </>
                  ) : null}
                  {onRemoveBlock ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${block.id}`}
                      onClick={() => {
                        onRemoveBlock(block.id);
                      }}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
              <SiteBlockRenderer block={block} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export interface PageRevisionSummary {
  readonly revisionId: string;
  readonly version: number;
  readonly publishedAt: string;
  readonly summary: string;
  readonly blockIds: readonly string[];
  readonly isActive: boolean;
}

export interface RevisionDiffSummary {
  readonly addedBlockIds: readonly string[];
  readonly removedBlockIds: readonly string[];
}

/** Compare a candidate revision against the currently active revision. */
export function computeRevisionDiff(
  active: PageRevisionSummary,
  candidate: PageRevisionSummary,
): RevisionDiffSummary {
  const activeSet = new Set(active.blockIds);
  const candidateSet = new Set(candidate.blockIds);
  return {
    addedBlockIds: candidate.blockIds.filter((id) => !activeSet.has(id)),
    removedBlockIds: active.blockIds.filter((id) => !candidateSet.has(id)),
  };
}

export interface PublicationRollbackSelectorProps {
  readonly revisions: readonly PageRevisionSummary[];
  readonly selectedRevisionId: string;
  readonly onSelectRevision: (revisionId: string) => void;
  readonly onRollback: (revisionId: string) => void;
}

/** Immutable publication revision diff & rollback selector (§26.1). */
export function PublicationRollbackSelector({
  revisions,
  selectedRevisionId,
  onSelectRevision,
  onRollback,
}: PublicationRollbackSelectorProps) {
  const active = revisions.find((r) => r.isActive) ?? revisions[0];
  const selected = revisions.find((r) => r.revisionId === selectedRevisionId) ?? active;
  const diff = active && selected ? computeRevisionDiff(active, selected) : null;

  return (
    <section
      aria-label="Publication revisions"
      className="space-y-3 rounded-md border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-950">Publication Revisions & Rollback</h2>
        {selected && !selected.isActive ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              onRollback(selected.revisionId);
            }}
          >
            Rollback to v{String(selected.version)}
          </Button>
        ) : null}
      </div>

      <ul className="divide-y divide-slate-200 text-sm">
        {revisions.map((rev) => {
          const isSelected = rev.revisionId === selected?.revisionId;
          return (
            <li key={rev.revisionId} className="flex items-center justify-between gap-3 py-2">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  onSelectRevision(rev.revisionId);
                }}
                className={[
                  'min-h-[44px] flex-1 rounded px-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900',
                  isSelected ? 'bg-slate-100 font-semibold text-slate-950' : 'text-slate-700',
                ].join(' ')}
              >
                <span className="font-mono text-xs">v{String(rev.version)}</span> · {rev.summary}
                {rev.isActive ? ' (Live)' : ''}
              </button>
              <span className="font-mono text-xs text-slate-500">{rev.publishedAt.slice(0, 10)}</span>
            </li>
          );
        })}
      </ul>

      {diff ? (
        <p className="text-xs text-slate-600" data-testid="revision-diff-summary">
          Diff vs live: +{String(diff.addedBlockIds.length)} added, -
          {String(diff.removedBlockIds.length)} removed.
        </p>
      ) : null}
    </section>
  );
}

export interface StorefrontCheckoutSummaryProps {
  readonly currency: string;
  readonly subtotal: string;
  readonly shipping: string;
  readonly tax: string;
  readonly itemCount: number;
  readonly onCheckout: () => void;
}

/** Storefront checkout summary with exact Money totals and server-recomputation notice. */
export function StorefrontCheckoutSummary({
  currency,
  subtotal,
  shipping,
  tax,
  itemCount,
  onCheckout,
}: StorefrontCheckoutSummaryProps) {
  const subMoney = parseDecimalMoney(subtotal, currency);
  const shipMoney = parseDecimalMoney(shipping, currency);
  const taxMoney = parseDecimalMoney(tax, currency);
  const total = (subMoney.ok ? subMoney.money : Money.zero(currency))
    .add(shipMoney.ok ? shipMoney.money : Money.zero(currency))
    .add(taxMoney.ok ? taxMoney.money : Money.zero(currency));

  return (
    <aside
      aria-label="Checkout summary"
      className="space-y-4 rounded-md border border-slate-200 bg-white p-5"
    >
      <h2 className="text-base font-semibold text-slate-950">Order Summary</h2>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-600">Subtotal ({String(itemCount)} items)</dt>
          <dd className="font-mono tabular-nums text-slate-900">
            {formatMoneyDisplay(subMoney.ok ? subMoney.money : Money.zero(currency))}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-600">Shipping</dt>
          <dd className="font-mono tabular-nums text-slate-900">
            {formatMoneyDisplay(shipMoney.ok ? shipMoney.money : Money.zero(currency))}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-600">Tax</dt>
          <dd className="font-mono tabular-nums text-slate-900">
            {formatMoneyDisplay(taxMoney.ok ? taxMoney.money : Money.zero(currency))}
          </dd>
        </div>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold">
          <dt className="text-slate-950">Estimated Total</dt>
          <dd className="font-mono tabular-nums text-slate-950">{formatMoneyDisplay(total)}</dd>
        </div>
      </dl>
      <p className="text-xs text-slate-500">
        Final pricing, stock availability, and taxes are verified on the server at checkout.
      </p>
      <Button
        variant="primary"
        size="md"
        className="w-full"
        disabled={itemCount === 0}
        onClick={onCheckout}
      >
        Proceed to checkout
      </Button>
    </aside>
  );
}
