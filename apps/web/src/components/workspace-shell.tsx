'use client';

import type { ReactNode } from 'react';
import { NavShell, type NavItem } from '@bizzos/ui';
import { WorkspaceSessionProvider } from './workspace-session';
import { WorkspaceSwitcher } from './workspace-switcher';

const WORKSPACE_NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', label: 'Overview', href: '/workspace' },
  { id: 'catalog', label: 'Catalog', href: '/workspace/catalog' },
  { id: 'pos', label: 'POS Register', href: '/workspace/pos' },
  { id: 'crm', label: 'CRM', href: '/workspace/crm' },
  { id: 'accounting', label: 'Accounting', href: '/workspace/accounting' },
  { id: 'procurement', label: 'Procurement', href: '/workspace/procurement' },
  { id: 'onboarding', label: 'Setup & Modules', href: '/workspace/onboarding' },
  { id: 'org', label: 'Organization & Roles', href: '/workspace/org' },
  { id: 'public', label: 'Public Home', href: '/' },
];

export interface WorkspaceShellProps {
  readonly activeHref?: string;
  readonly children: ReactNode;
}

/** Client workspace shell combining tenant-scoped session, NavShell, and WorkspaceSwitcher. */
export function WorkspaceShell({ activeHref = '/workspace', children }: WorkspaceShellProps) {
  return (
    <WorkspaceSessionProvider>
      <NavShell
        navItems={WORKSPACE_NAV_ITEMS}
        activeHref={activeHref}
        headerActions={<WorkspaceSwitcher />}
      >
        {children}
      </NavShell>
    </WorkspaceSessionProvider>
  );
}
