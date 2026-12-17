import type { NextConfig } from 'next';

const workspaceHeaders = [
  { key: 'Cache-Control', value: 'no-store, private' },
  { key: 'Pragma', value: 'no-cache' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];

const nextConfig: NextConfig = {
  transpilePackages: ['@bizzos/config', '@bizzos/contracts', '@bizzos/ui'],
  headers() {
    return Promise.resolve([
      {
        source: '/workspace/:path*',
        headers: workspaceHeaders,
      },
      {
        source: '/workspace',
        headers: workspaceHeaders,
      },
    ]);
  },
};

export default nextConfig;
