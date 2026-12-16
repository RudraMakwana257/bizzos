const WORKSPACE_PREFIXES = ['/workspace', '/admin', '/app'] as const;

export function isWorkspacePath(pathname: string): boolean {
  return WORKSPACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function resolveCacheControlHeader(pathname: string): string {
  if (isWorkspacePath(pathname)) {
    return 'no-store, private';
  }
  return 'public, max-age=60, stale-while-revalidate=300';
}

export function buildRouteSecurityHeaders(pathname: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Cache-Control': resolveCacheControlHeader(pathname),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };

  if (isWorkspacePath(pathname)) {
    headers['Pragma'] = 'no-cache';
  }

  return headers;
}
