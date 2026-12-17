import type { ReactNode } from 'react';
import { APP_NAME } from '@bizzos/config';
import { NavShell, type NavItem } from '@bizzos/ui';

const BILLING_NAV_ITEMS: readonly NavItem[] = [
  { id: 'billing', label: 'Billing & Trials', href: '/billing' },
  { id: 'workspace', label: 'Workspace', href: '/workspace' },
  { id: 'admin', label: 'Platform Admin', href: '/admin' },
];

export default function BillingLayout({ children }: { children: ReactNode }) {
  return (
    <div data-boundary="billing">
      <NavShell appName={APP_NAME} navItems={BILLING_NAV_ITEMS} activeHref="/billing">
        {children}
      </NavShell>
    </div>
  );
}
