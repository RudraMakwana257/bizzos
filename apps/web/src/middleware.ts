import { NextResponse, type NextRequest } from 'next/server';
import { buildRouteSecurityHeaders } from './lib/cache-headers';

export function middleware(request: NextRequest): NextResponse {
  const response = NextResponse.next();
  const headers = buildRouteSecurityHeaders(request.nextUrl.pathname);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
