'use client';

import { useId, useState, type ReactNode } from 'react';
import { APP_NAME } from '@bizzos/config';
import { useLocale } from './i18n.js';
import { usePresentationMode } from './presentation-mode.js';
import { Button } from './primitives.js';

export interface NavItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

export interface NavShellProps {
  readonly appName?: string;
  readonly navItems: readonly NavItem[];
  readonly activeHref?: string;
  readonly headerActions?: ReactNode;
  readonly children: ReactNode;
}

/** Responsive, keyboard-accessible application shell with skip link and RTL direction. */
export function NavShell({
  appName = APP_NAME,
  navItems,
  activeHref,
  headerActions,
  children,
}: NavShellProps) {
  const { metadata, messages } = useLocale();
  const { mode } = usePresentationMode();
  const [menuOpen, setMenuOpen] = useState(false);
  const navId = useId();

  return (
    <div
      dir={metadata.direction}
      data-bizzos-mode={mode}
      className="min-h-screen bg-slate-50 text-slate-900"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-blue-700 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        {messages.shell.skipToContent}
      </a>

      <header className="border-b border-slate-300 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="md:hidden"
              aria-expanded={menuOpen}
              aria-controls={navId}
              aria-label={menuOpen ? messages.shell.closeMenu : messages.shell.openMenu}
              onClick={() => {
                setMenuOpen((prev) => !prev);
              }}
            >
              ☰
            </Button>
            <span className="text-base font-semibold text-slate-900">{appName}</span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
              {messages.modes[mode]}
            </span>
          </div>
          {headerActions ? <div className="flex items-center gap-2">{headerActions}</div> : null}
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 md:flex-row">
        <nav
          id={navId}
          aria-label={messages.shell.primaryNavigation}
          className={[
            'w-full shrink-0 md:block md:w-60',
            menuOpen ? 'block' : 'hidden',
          ].join(' ')}
        >
          <ul className="space-y-1">
            {navItems.map((item) => {
              const isActive = item.href === activeHref;
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={[
                      'flex min-h-[44px] items-center rounded-md px-3 py-2 text-sm font-medium',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700',
                      isActive
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-900',
                    ].join(' ')}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
