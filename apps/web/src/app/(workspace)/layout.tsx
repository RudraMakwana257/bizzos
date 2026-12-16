import type { ReactNode } from 'react';
import Link from 'next/link';
import { APP_NAME } from '@bizzos/config';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-100 md:flex-row" data-boundary="workspace">
      <aside className="w-full border-b border-slate-200 bg-white px-4 py-4 md:w-64 md:border-r md:border-b-0">
        <div className="flex items-center justify-between md:block">
          <span className="text-base font-semibold text-slate-900">{APP_NAME}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 md:mt-1 md:inline-block">
            Workspace Shell
          </span>
        </div>
        <nav aria-label="Workspace navigation" className="mt-4 flex gap-3 text-sm md:flex-col">
          <Link href="/workspace" className="font-medium text-slate-900 hover:text-slate-700">
            Overview
          </Link>
          <Link href="/" className="text-slate-600 hover:text-slate-900">
            Public Home
          </Link>
        </nav>
      </aside>
      <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
