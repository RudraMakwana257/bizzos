import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreateWebsiteRequest,
  SaveWebsitePageRequest,
  VerifyWebsiteDomainRequest,
  WebsiteComponentNode,
  WebsiteStatus,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface WebsiteRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly themeConfig: Record<string, unknown>;
  status: WebsiteStatus;
  activePublicationId: string | null;
  cacheEpoch: number;
}

export interface WebsiteDomainRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly websiteId: string;
  readonly hostname: string;
  readonly verificationToken: string;
  status: 'pending_dns' | 'verified' | 'released';
  verifiedAt: string | null;
}

export interface WebsitePageRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly websiteId: string;
  readonly slug: string;
  title: string;
  readonly locale: string;
  version: number;
}

export interface WebsitePageRevisionRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly pageId: string;
  readonly revisionNo: number;
  readonly componentTree: readonly WebsiteComponentNode[];
  readonly seoMetadata: Record<string, unknown>;
  isDraft: boolean;
  readonly createdAt: string;
}

export interface PublishedPageSnapshot {
  readonly pageId: string;
  readonly slug: string;
  readonly title: string;
  readonly locale: string;
  readonly revisionId: string;
  readonly revisionNo: number;
  readonly componentTree: readonly WebsiteComponentNode[];
  readonly seoMetadata: Record<string, unknown>;
}

export interface WebsitePublicationRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly websiteId: string;
  readonly version: number;
  readonly pages: readonly PublishedPageSnapshot[];
  readonly themeConfig: Record<string, unknown>;
  readonly publishedAt: string;
}

const UNSAFE_HTML_PATTERN =
  /<\s*script\b|javascript:|vbscript:|on(?:load|error|click|mouseover|focus|submit)\s*=/i;

function assertSafeValue(value: unknown, path: string): void {
  if (typeof value === 'string') {
    if (UNSAFE_HTML_PATTERN.test(value)) {
      throw new UnprocessableEntityException({
        code: 'UNSAFE_COMPONENT_CONTENT',
        message: `Unsafe script/event content rejected at "${path}"`,
      });
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      assertSafeValue(item, `${path}[${String(idx)}]`);
    });
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      assertSafeValue(v, `${path}.${k}`);
    }
  }
}

@Injectable()
export class WebsiteService {
  private readonly websites = new Map<string, WebsiteRecord>();
  private readonly domains = new Map<string, WebsiteDomainRecord>();
  private readonly activeHostnameOwner = new Map<string, { tenantId: string; domainId: string }>();
  private readonly pages = new Map<string, WebsitePageRecord>();
  private readonly revisions: WebsitePageRevisionRecord[] = [];
  private readonly publications = new Map<string, WebsitePublicationRecord>();
  private readonly purgedCacheEvents: Array<{
    tenantId: string;
    websiteId: string;
    cacheEpoch: number;
    hostnames: readonly string[];
    purgedAt: string;
  }> = [];

  createWebsite(tenantId: string, input: CreateWebsiteRequest): WebsiteRecord {
    for (const site of this.websites.values()) {
      if (site.tenantId === tenantId && site.slug === input.slug) {
        throw new ConflictException(`Website slug "${input.slug}" already exists in tenant`);
      }
    }
    assertSafeValue(input.themeConfig, 'themeConfig');
    const website: WebsiteRecord = {
      tenantId,
      id: generateUuidV7(),
      name: input.name,
      slug: input.slug,
      themeConfig: input.themeConfig,
      status: 'draft',
      activePublicationId: null,
      cacheEpoch: 0,
    };
    this.websites.set(`${tenantId}:${website.id}`, website);
    return website;
  }

  /**
   * Starts DNS TXT challenge for custom hostname; enforces global active hostname uniqueness (SEC-14).
   */
  requestDomainVerification(
    tenantId: string,
    input: VerifyWebsiteDomainRequest,
  ): WebsiteDomainRecord {
    const site = this.websites.get(`${tenantId}:${input.websiteId}`);
    if (!site) {
      throw new NotFoundException(`Website "${input.websiteId}" not found in tenant`);
    }

    const hostname = input.hostname.toLowerCase();
    const existingBinding = this.activeHostnameOwner.get(hostname);
    if (existingBinding) {
      if (existingBinding.tenantId !== tenantId) {
        throw new ConflictException({
          code: 'HOSTNAME_ALREADY_BOUND',
          message: `Hostname "${hostname}" is already bound to another tenant`,
        });
      }
      const existingDomain = this.domains.get(`${tenantId}:${existingBinding.domainId}`);
      if (existingDomain && existingDomain.websiteId === input.websiteId) {
        return existingDomain;
      }
      throw new ConflictException({
        code: 'HOSTNAME_ALREADY_BOUND',
        message: `Hostname "${hostname}" is already bound in this tenant`,
      });
    }

    const domain: WebsiteDomainRecord = {
      tenantId,
      id: generateUuidV7(),
      websiteId: input.websiteId,
      hostname,
      verificationToken: `bizzos-verify=${randomBytes(16).toString('hex')}`,
      status: 'pending_dns',
      verifiedAt: null,
    };
    this.domains.set(`${tenantId}:${domain.id}`, domain);
    this.activeHostnameOwner.set(hostname, { tenantId, domainId: domain.id });
    return domain;
  }

  confirmDomainDnsChallenge(
    tenantId: string,
    domainId: string,
    observedTxtRecord: string,
  ): WebsiteDomainRecord {
    const domain = this.domains.get(`${tenantId}:${domainId}`);
    if (!domain || domain.status === 'released') {
      throw new NotFoundException(`Domain "${domainId}" not found or released`);
    }
    if (observedTxtRecord.trim() !== domain.verificationToken) {
      throw new ForbiddenException({
        code: 'DNS_CHALLENGE_MISMATCH',
        message: 'Observed DNS TXT record does not match verification token',
      });
    }
    domain.status = 'verified';
    domain.verifiedAt = new Date().toISOString();
    return domain;
  }

  releaseDomain(tenantId: string, domainId: string): WebsiteDomainRecord {
    const domain = this.domains.get(`${tenantId}:${domainId}`);
    if (!domain) {
      throw new NotFoundException(`Domain "${domainId}" not found`);
    }
    domain.status = 'released';
    const binding = this.activeHostnameOwner.get(domain.hostname);
    if (binding?.domainId === domain.id) {
      this.activeHostnameOwner.delete(domain.hostname);
    }
    return domain;
  }

  /**
   * Saves a draft page revision with optimistic version check and component-tree sanitization.
   * Drafts remain strictly isolated from published manifests (§26.1).
   */
  savePageDraft(
    tenantId: string,
    input: SaveWebsitePageRequest,
  ): { page: WebsitePageRecord; revision: WebsitePageRevisionRecord } {
    const site = this.websites.get(`${tenantId}:${input.websiteId}`);
    if (!site) {
      throw new NotFoundException(`Website "${input.websiteId}" not found in tenant`);
    }

    for (const node of input.componentTree) {
      assertSafeValue(node.props, `componentTree.${node.blockId}.props`);
      if (node.localeStrings) {
        assertSafeValue(node.localeStrings, `componentTree.${node.blockId}.localeStrings`);
      }
    }
    assertSafeValue(input.seoMetadata, 'seoMetadata');

    let page: WebsitePageRecord | undefined;
    for (const p of this.pages.values()) {
      if (
        p.tenantId === tenantId &&
        p.websiteId === input.websiteId &&
        p.slug === input.slug &&
        p.locale === input.locale
      ) {
        page = p;
        break;
      }
    }

    if (!page) {
      if (input.expectedVersion !== 0) {
        throw new ConflictException({
          code: 'VERSION_CONFLICT',
          message: 'New page requires expectedVersion=0',
        });
      }
      page = {
        tenantId,
        id: generateUuidV7(),
        websiteId: input.websiteId,
        slug: input.slug,
        title: input.title,
        locale: input.locale,
        version: 1,
      };
      this.pages.set(`${tenantId}:${page.id}`, page);
    } else {
      if (input.expectedVersion !== page.version) {
        throw new ConflictException({
          code: 'VERSION_CONFLICT',
          message: `Expected page version ${String(input.expectedVersion)}, found ${String(page.version)}`,
        });
      }
      page.title = input.title;
      page.version += 1;
    }

    const pageRevs = this.revisions.filter((r) => r.tenantId === tenantId && r.pageId === page.id);
    const revision: WebsitePageRevisionRecord = {
      tenantId,
      id: generateUuidV7(),
      pageId: page.id,
      revisionNo: pageRevs.length + 1,
      componentTree: input.componentTree,
      seoMetadata: input.seoMetadata,
      isDraft: true,
      createdAt: new Date().toISOString(),
    };
    this.revisions.push(revision);

    return { page: { ...page }, revision };
  }

  /**
   * Atomically creates an immutable publication manifest from the latest page revisions,
   * switches `activePublicationId`, and purges public caches.
   */
  publishWebsite(tenantId: string, websiteId: string): WebsitePublicationRecord {
    const site = this.websites.get(`${tenantId}:${websiteId}`);
    if (!site) {
      throw new NotFoundException(`Website "${websiteId}" not found in tenant`);
    }

    const sitePages = [...this.pages.values()].filter(
      (p) => p.tenantId === tenantId && p.websiteId === websiteId,
    );
    if (sitePages.length === 0) {
      throw new UnprocessableEntityException({
        code: 'NO_PAGES_TO_PUBLISH',
        message: 'Website must have at least one page revision before publishing',
      });
    }

    const snapshots: PublishedPageSnapshot[] = sitePages.map((page) => {
      const latestRev = this.revisions
        .filter((r) => r.tenantId === tenantId && r.pageId === page.id)
        .sort((a, b) => b.revisionNo - a.revisionNo)[0];
      if (!latestRev) {
        throw new UnprocessableEntityException(`Missing revision for page "${page.slug}"`);
      }
      latestRev.isDraft = false;
      return {
        pageId: page.id,
        slug: page.slug,
        title: page.title,
        locale: page.locale,
        revisionId: latestRev.id,
        revisionNo: latestRev.revisionNo,
        componentTree: latestRev.componentTree,
        seoMetadata: latestRev.seoMetadata,
      };
    });

    const existingPubs = [...this.publications.values()].filter(
      (pub) => pub.tenantId === tenantId && pub.websiteId === websiteId,
    );
    const publication: WebsitePublicationRecord = {
      tenantId,
      id: generateUuidV7(),
      websiteId,
      version: existingPubs.length + 1,
      pages: snapshots,
      themeConfig: { ...site.themeConfig },
      publishedAt: new Date().toISOString(),
    };
    this.publications.set(`${tenantId}:${publication.id}`, publication);

    // Atomic manifest switch + cache purge.
    site.activePublicationId = publication.id;
    site.status = 'published';
    site.cacheEpoch += 1;
    this.recordCachePurge(tenantId, site);

    return publication;
  }

  /**
   * One-click rollback to an earlier immutable publication manifest + cache purge.
   */
  rollbackWebsite(
    tenantId: string,
    websiteId: string,
    publicationId: string,
  ): WebsitePublicationRecord {
    const site = this.websites.get(`${tenantId}:${websiteId}`);
    if (!site) {
      throw new NotFoundException(`Website "${websiteId}" not found in tenant`);
    }
    const target = this.publications.get(`${tenantId}:${publicationId}`);
    if (!target || target.websiteId !== websiteId) {
      throw new NotFoundException(`Publication "${publicationId}" not found for website`);
    }

    site.activePublicationId = target.id;
    site.status = 'published';
    site.cacheEpoch += 1;
    this.recordCachePurge(tenantId, site);
    return target;
  }

  private recordCachePurge(tenantId: string, site: WebsiteRecord): void {
    const hostnames = [...this.domains.values()]
      .filter(
        (d) => d.tenantId === tenantId && d.websiteId === site.id && d.status === 'verified',
      )
      .map((d) => d.hostname);
    this.purgedCacheEvents.push({
      tenantId,
      websiteId: site.id,
      cacheEpoch: site.cacheEpoch,
      hostnames,
      purgedAt: new Date().toISOString(),
    });
  }

  /**
   * Resolves public storefront content strictly via verified domain registry
   * and active immutable publication (drafts are never returned).
   */
  resolvePublicByHostname(hostname: string): {
    tenantId: string;
    websiteId: string;
    cacheEpoch: number;
    publication: WebsitePublicationRecord;
  } {
    const normalized = hostname.trim().toLowerCase();
    const binding = this.activeHostnameOwner.get(normalized);
    if (!binding) {
      throw new NotFoundException(`No verified site bound to hostname "${normalized}"`);
    }
    const domain = this.domains.get(`${binding.tenantId}:${binding.domainId}`);
    if (!domain || domain.status !== 'verified') {
      throw new NotFoundException(`Hostname "${normalized}" is not verified`);
    }
    const site = this.websites.get(`${binding.tenantId}:${domain.websiteId}`);
    if (!site || site.status !== 'published' || !site.activePublicationId) {
      throw new NotFoundException(`Website for "${normalized}" is not published`);
    }
    const publication = this.publications.get(`${binding.tenantId}:${site.activePublicationId}`);
    if (!publication) {
      throw new NotFoundException('Active publication not found');
    }

    return {
      tenantId: binding.tenantId,
      websiteId: site.id,
      cacheEpoch: site.cacheEpoch,
      publication,
    };
  }

  getPurgeHistory(tenantId: string, websiteId: string) {
    return this.purgedCacheEvents.filter(
      (e) => e.tenantId === tenantId && e.websiteId === websiteId,
    );
  }
}
