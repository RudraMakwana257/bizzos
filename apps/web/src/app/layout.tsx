import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { APP_NAME } from '@bizzos/config';
import './globals.css';

export const metadata: Metadata = {
  title: APP_NAME,
  description: `${APP_NAME} enterprise multi-tenant web shell`,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
