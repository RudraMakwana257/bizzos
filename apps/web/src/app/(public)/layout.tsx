import type { ReactNode } from 'react';
import Link from 'next/link';
import { APP_NAME } from '@bizzos/config';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col" data-boundary="public">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="text-base font-semibold tracking-tight text-slate-900">
            {APP_NAME}
          </Link>
          <nav aria-label="Public navigation" className="flex items-center gap-4 text-sm">
            <Link href="/status" className="text-slate-600 hover:text-slate-900">
              Status
            </Link>
            <Link
              href="/workspace"
              className="rounded-md bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800"
            >
              Workspace
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
