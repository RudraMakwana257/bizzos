'use client';

import type { UiPresentationMode } from '@bizzos/contracts';
import { Button, Select } from '@bizzos/ui';
import { useWorkspaceSession } from './workspace-session';

/** Clean workspace header controls for switching tenants, UI mode, and signing out. */
export function WorkspaceSwitcher() {
  const { session, tenants, mode, setMode, switchTenant, logout } = useWorkspaceSession();

  if (!session) {
    return (
      <a
        href="/login"
        className="inline-flex min-h-[44px] items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
      >
        Sign in
      </a>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-3" data-testid="workspace-switcher">
      <div className="min-w-[200px]">
        <Select
          id="workspace-tenant-select"
          label="Workspace"
          value={session.activeTenantId ?? ''}
          options={tenants.map((t) => ({
            value: t.tenantId,
            label: `${t.name} (${t.roleKey})`,
          }))}
          onChange={(e) => {
            if (e.target.value) {
              switchTenant(e.target.value);
            }
          }}
        />
      </div>

      <div className="min-w-[150px]">
        <Select
          id="workspace-mode-select"
          label="Experience"
          value={mode}
          options={[
            { value: 'essential', label: 'Essential' },
            { value: 'professional', label: 'Professional' },
            { value: 'enterprise', label: 'Enterprise' },
          ]}
          onChange={(e) => {
            setMode(e.target.value as UiPresentationMode);
          }}
        />
      </div>

      <Button variant="ghost" size="sm" onClick={logout}>
        Sign out
      </Button>
    </div>
  );
}
