import { timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE_NAME = 'bizzos_sid';
export const CSRF_HEADER_NAME = 'x-csrf-token';

/**
 * Formats an HttpOnly, SameSite=Lax (and Secure in HTTPS/production) session cookie.
 */
export function buildSessionCookieHeader(
  rawToken: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${String(Math.max(0, Math.floor(maxAgeSeconds)))}`,
  ];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(secure: boolean): string {
  return buildSessionCookieHeader('', 0, secure);
}

/**
 * Parses a Cookie request header into a key-value map.
 */
export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (key.length > 0) {
      try {
        result[key] = decodeURIComponent(value);
      } catch {
        result[key] = value;
      }
    }
  }
  return result;
}

/**
 * Constant-time CSRF token comparison to prevent timing side channels.
 */
export function verifyCsrfToken(expected: string, actual: string | undefined): boolean {
  if (!actual || expected.length === 0) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, actualBuf);
}
