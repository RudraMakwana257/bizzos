import { SiteBlockRenderer, StateView } from '@bizzos/ui';
import { resolvePublishedManifestForHost } from '../../../(workspace)/workspace/website/model';
import { resolveCacheControlHeader } from '../../../../lib/cache-headers';

export interface PublicSitePageProps {
  readonly params: Promise<{ readonly host: string }>;
}

/**
 * Isolated Public Storefront Renderer (/site/[host]).
 * Renders only verified, published immutable manifests (never unpublished drafts)
 * and enforces T-FND-009 public vs. authenticated cache separation (SEC-14).
 */
export default async function PublicSitePage({ params }: PublicSitePageProps) {
  const { host } = await params;
  const manifest = resolvePublishedManifestForHost(decodeURIComponent(host));
  const publicCachePolicy = resolveCacheControlHeader(`/site/${host}`);

  if (!manifest) {
    return (
      <section className="space-y-4" data-testid="public-site-not-found">
        <StateView
          state="empty"
          title="Storefront not published"
          description="No verified published storefront manifest exists for this hostname."
        />
      </section>
    );
  }

  return (
    <article
      className="space-y-6"
      data-testid="public-site-page"
      data-host={manifest.hostname}
      data-publication-version={String(manifest.version)}
      data-cache-policy={publicCachePolicy}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-500">
        <span>{manifest.title}</span>
        <span className="font-mono">
          Published v{String(manifest.version)} · {manifest.hostname}
        </span>
      </header>

      <div className="space-y-6">
        {manifest.blocks.map((block) => (
          <SiteBlockRenderer key={block.id} block={block} />
        ))}
      </div>
    </article>
  );
}
