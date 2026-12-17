import type { ReactNode } from 'react';
import { APP_NAME } from '@bizzos/config';
import { NavShell, type NavItem } from '@bizzos/ui';

const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { id: 'admin', label: 'Platform Admin', href: '/admin' },
  { id: 'billing', label: 'Billing & Trials', href: '/billing' },
  { id: 'workspace', label: 'Workspace', href: '/workspace' },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div data-boundary="admin">
      <NavShell appName={APP_NAME} navItems={ADMIN_NAV_ITEMS} activeHref="/admin">
        {children}
      </NavShell>
    </div>
  );
}
