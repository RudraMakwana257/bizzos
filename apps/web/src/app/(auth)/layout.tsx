import type { ReactNode } from 'react';
import { APP_NAME } from '@bizzos/config';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-slate-900"
      data-boundary="auth"
    >
      <div className="w-full max-w-md space-y-6">
        <header className="text-center">
          <p className="text-lg font-semibold tracking-tight text-slate-950">{APP_NAME}</p>
        </header>
        <main className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">{children}</main>
      </div>
    </div>
  );
}
