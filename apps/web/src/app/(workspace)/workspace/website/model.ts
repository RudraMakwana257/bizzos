import {
  publishWebsiteRequestSchema,
  rollbackWebsiteRequestSchema,
  saveWebsitePageRequestSchema,
  verifyWebsiteDomainRequestSchema,
} from '@bizzos/contracts';
import type {
  PageRevisionSummary,
  SiteBlockKind,
  SiteBlockNode,
  StorefrontProduct,
} from '@bizzos/ui';

export interface VerifiedDomainBinding {
  readonly domainId: string;
  readonly hostname: string;
  readonly websiteId: string;
  readonly verified: boolean;
  readonly dnsChallengeToken: string;
  readonly tlsStatus: 'active' | 'pending';
}

export interface WebsitePublicationManifest {
  readonly publicationId: string;
  readonly websiteId: string;
  readonly version: number;
  readonly hostname: string;
  readonly title: string;
  readonly blocks: readonly SiteBlockNode[];
  readonly publishedAt: string;
}

export const FIXTURE_WEBSITE_ID = '0193a8b2-1111-7000-8000-000000000001';

export const FIXTURE_STOREFRONT_PRODUCTS: readonly StorefrontProduct[] = [
  {
    id: '0193a8b2-a000-7000-8000-000000000001',
    sku: 'SKU-TEA-250',
    name: 'Assam Leaf Tea 250g',
    price: '240.00',
    currency: 'INR',
    inStock: true,
    summary: 'Single-estate loose leaf tea.',
  },
  {
    id: '0193a8b2-a000-7000-8000-000000000002',
    sku: 'SKU-COFFEE-500',
    name: 'Filter Coffee 500g',
    price: '380.00',
    currency: 'INR',
    inStock: true,
    summary: 'Slow-roasted Chikmagalur blend.',
  },
];

export const INITIAL_DRAFT_BLOCKS: readonly SiteBlockNode[] = [
  {
    id: 'blk-hero-1',
    kind: 'hero',
    schemaVersion: 1,
    heading: 'Acme Retail Storefront (Draft)',
    body: 'Fresh single-origin tea and coffee shipped daily.',
    ctaLabel: 'Browse Catalog',
    ctaHref: '#catalog',
  },
  {
    id: 'blk-grid-1',
    kind: 'product-grid',
    schemaVersion: 1,
    heading: 'Featured Products',
    products: FIXTURE_STOREFRONT_PRODUCTS,
  },
];

export const INITIAL_REVISIONS: readonly PageRevisionSummary[] = [
  {
    revisionId: '0193a8b2-2222-7000-8000-000000000002',
    version: 2,
    publishedAt: '2026-12-18T10:00:00.000Z',
    summary: 'Added featured product grid',
    blockIds: ['blk-hero-1', 'blk-grid-1'],
    isActive: true,
  },
  {
    revisionId: '0193a8b2-2222-7000-8000-000000000001',
    version: 1,
    publishedAt: '2026-12-10T10:00:00.000Z',
    summary: 'Initial storefront launch',
    blockIds: ['blk-hero-1'],
    isActive: false,
  },
];

export const FIXTURE_DOMAINS: readonly VerifiedDomainBinding[] = [
  {
    domainId: '0193a8b2-3333-7000-8000-000000000001',
    hostname: 'shop.acmeretail.example',
    websiteId: FIXTURE_WEBSITE_ID,
    verified: true,
    dnsChallengeToken: 'bizzos-verify=acmeretail-0193a8b2',
    tlsStatus: 'active',
  },
];

export const PUBLISHED_MANIFEST_BY_HOST: Readonly<Record<string, WebsitePublicationManifest>> = {
  'shop.acmeretail.example': {
    publicationId: '0193a8b2-2222-7000-8000-000000000002',
    websiteId: FIXTURE_WEBSITE_ID,
    version: 2,
    hostname: 'shop.acmeretail.example',
    title: 'Acme Retail Storefront',
    blocks: [
      {
        id: 'blk-hero-1',
        kind: 'hero',
        schemaVersion: 1,
        heading: 'Acme Retail Storefront',
        body: 'Fresh single-origin tea and coffee shipped daily.',
        ctaLabel: 'Browse Catalog',
        ctaHref: '#catalog',
      },
      {
        id: 'blk-grid-1',
        kind: 'product-grid',
        schemaVersion: 1,
        heading: 'Featured Products',
        products: FIXTURE_STOREFRONT_PRODUCTS,
      },
    ],
    publishedAt: '2026-12-18T10:00:00.000Z',
  },
};

/** Resolve only verified, published storefront manifests; drafts are never exposed on public routes. */
export function resolvePublishedManifestForHost(
  rawHost: string,
): WebsitePublicationManifest | null {
  const normalized = rawHost.trim().toLowerCase();
  const domain = FIXTURE_DOMAINS.find((d) => d.hostname === normalized && d.verified);
  if (!domain) {
    return null;
  }
  return PUBLISHED_MANIFEST_BY_HOST[normalized] ?? null;
}

/** Create a schema-typed default block for the website builder palette. */
export function createPaletteBlock(kind: SiteBlockKind, index: number): SiteBlockNode {
  const id = `blk-${kind}-${String(index)}`;
  if (kind === 'hero') {
    return {
      id,
      kind,
      schemaVersion: 1,
      heading: 'New Hero Section',
      body: 'Introduce your storefront offer.',
      ctaLabel: 'Shop now',
      ctaHref: '#catalog',
    };
  }
  if (kind === 'product-grid') {
    return {
      id,
      kind,
      schemaVersion: 1,
      heading: 'Catalog',
      products: FIXTURE_STOREFRONT_PRODUCTS,
    };
  }
  if (kind === 'cta') {
    return {
      id,
      kind,
      schemaVersion: 1,
      heading: 'Need bulk pricing?',
      body: 'Request a wholesale quote.',
      ctaLabel: 'Contact sales',
      ctaHref: '#contact',
    };
  }
  if (kind === 'form') {
    return {
      id,
      kind,
      schemaVersion: 1,
      heading: 'Inquiry Form',
      body: 'Send a message to our storefront team.',
    };
  }
  return {
    id,
    kind: 'text',
    schemaVersion: 1,
    heading: 'Editorial Block',
    body: 'Share product provenance and delivery terms.',
  };
}

/** Validate draft page save payload against @bizzos/contracts. */
export function validateDraftSave(
  blocks: readonly SiteBlockNode[],
  expectedVersion: number,
): boolean {
  const res = saveWebsitePageRequestSchema.safeParse({
    websiteId: FIXTURE_WEBSITE_ID,
    slug: '/',
    title: 'Home',
    locale: 'en',
    expectedVersion,
    componentTree: blocks.map((b) => ({
      blockId: b.id,
      type: b.kind === 'product-grid' ? 'product_grid' : b.kind === 'form' ? 'form' : b.kind === 'text' ? 'text' : 'layout',
      props: {
        heading: b.heading ?? '',
        body: b.body ?? '',
      },
    })),
  });
  return res.success;
}

/** Validate domain verification, publish, and rollback payloads against @bizzos/contracts. */
export function validateDomainVerification(hostname: string) {
  return verifyWebsiteDomainRequestSchema.safeParse({
    websiteId: FIXTURE_WEBSITE_ID,
    hostname,
  });
}

export function validatePublishRequest(websiteId: string) {
  return publishWebsiteRequestSchema.safeParse({ websiteId });
}

export function rollbackRevisions(
  revisions: readonly PageRevisionSummary[],
  targetRevisionId: string,
): readonly PageRevisionSummary[] {
  const parsed = rollbackWebsiteRequestSchema.safeParse({
    websiteId: FIXTURE_WEBSITE_ID,
    publicationId: targetRevisionId,
  });
  if (!parsed.success) {
    return revisions;
  }
  return revisions.map((rev) => ({
    ...rev,
    isActive: rev.revisionId === targetRevisionId,
  }));
}
