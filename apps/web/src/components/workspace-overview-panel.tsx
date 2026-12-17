'use client';

import { Banner, ModeGate } from '@bizzos/ui';
import { useWorkspaceSession } from './workspace-session';

/** Executive overview panel with progressive disclosure and tenant cache status. */
export function WorkspaceOverviewPanel() {
  const { session, activeTenant, mode, lastPurgedCount } = useWorkspaceSession();

  if (!session) {
    return (
      <Banner
        variant="info"
        title="Signed out"
        description="Your tenant cache has been cleared. Sign in to access your workspace."
      />
    );
  }

  return (
    <div className="space-y-6" data-testid="workspace-overview">
      {lastPurgedCount > 0 ? (
        <Banner
          variant="info"
          title="Tenant cache isolated"
          description={`Purged ${String(lastPurgedCount)} cached entries from the previous workspace.`}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 border-b border-slate-200 pb-6 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Active Workspace
          </p>
          <p className="mt-1 text-base font-semibold text-slate-950">
            {activeTenant?.name ?? 'None selected'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Role</p>
          <p className="mt-1 text-base font-semibold text-slate-950">
            {activeTenant?.roleKey ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Experience Mode
          </p>
          <p className="mt-1 text-base font-semibold capitalize text-slate-950">{mode}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <a
          href="/workspace/onboarding"
          className="inline-flex min-h-[44px] items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Configure modules & mode
        </a>
        <a
          href="/workspace/org"
          className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
        >
          Manage organization & roles
        </a>
      </div>

      <ModeGate minMode="professional">
        <p className="text-sm text-slate-600">
          Professional controls enabled: branch/warehouse management and multi-view operations are
          available in Organization & Roles.
        </p>
      </ModeGate>

      <ModeGate minMode="enterprise">
        <p className="text-sm text-slate-600">
          Enterprise governance enabled: multi-entity consolidation and custom RBAC role authoring
          are unlocked.
        </p>
      </ModeGate>
    </div>
  );
}
