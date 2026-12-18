'use client';

import { useState } from 'react';
import {
  Banner,
  Button,
  ComponentTreePalette,
  PageCanvas,
  type CanvasViewport,
  type SiteBlockKind,
  type SiteBlockNode,
} from '@bizzos/ui';
import {
  createPaletteBlock,
  INITIAL_DRAFT_BLOCKS,
  validateDraftSave,
} from './model';

export default function WebsiteBuilderPage() {
  const [blocks, setBlocks] = useState<readonly SiteBlockNode[]>(INITIAL_DRAFT_BLOCKS);
  const [viewport, setViewport] = useState<CanvasViewport>('desktop');
  const [draftVersion, setDraftVersion] = useState(2);
  const [notice, setNotice] = useState<string | null>(null);

  function handleInsertBlock(kind: SiteBlockKind): void {
    const nextBlock = createPaletteBlock(kind, blocks.length + 1);
    setBlocks((prev) => [...prev, nextBlock]);
    setNotice(`Added ${kind} block to draft.`);
  }

  function handleMoveBlock(blockId: string, direction: 'up' | 'down'): void {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      if (!moved) return prev;
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  }

  function handleRemoveBlock(blockId: string): void {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }

  function handleSaveDraft(): void {
    if (!validateDraftSave(blocks, draftVersion)) {
      setNotice('Draft validation failed. Check block fields.');
      return;
    }
    const nextVersion = draftVersion + 1;
    setDraftVersion(nextVersion);
    setNotice(
      `Saved draft revision v${String(nextVersion)} (isolated from live public storefront).`,
    );
  }

  return (
    <div className="space-y-6" data-testid="website-builder-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Website Builder
          </h1>
          <p className="text-sm text-slate-600">
            Edit schema-validated blocks in isolated draft mode (<code>no-store, private</code>).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/workspace/website/domains"
            className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
          >
            Domains & Publish
          </a>
          <a
            href="/site/shop.acmeretail.example"
            className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
          >
            View Live Site
          </a>
          <Button variant="primary" size="sm" onClick={handleSaveDraft}>
            Save draft (v{String(draftVersion)})
          </Button>
        </div>
      </header>

      {notice ? (
        <Banner
          variant="info"
          title="Draft workspace"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <ComponentTreePalette onInsertBlock={handleInsertBlock} />
        </div>
        <div className="lg:col-span-3">
          <PageCanvas
            blocks={blocks}
            viewport={viewport}
            onViewportChange={setViewport}
            onMoveBlock={handleMoveBlock}
            onRemoveBlock={handleRemoveBlock}
          />
        </div>
      </div>
    </div>
  );
}
