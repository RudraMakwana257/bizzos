export const REDACTED = '[REDACTED]';

const SENSITIVE_KEY_EXACT = new Set([
  'authorization',
  'cookie',
  'setcookie',
  'password',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'apikey',
  'privatekey',
  'clientsecret',
  'sessionsecret',
  'webhooksecret',
  'pan',
  'aadhaar',
  'aadhar',
  'ssn',
  'cvv',
  'cvc',
  'cardnumber',
  'pin',
]);

const SENSITIVE_KEY_SUBSTRINGS = [
  'password',
  'secret',
  'token',
  'apikey',
  'privatekey',
  'authorization',
  'cookie',
  'aadhaar',
];

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[-_\s]/g, '');
}

export function isSensitiveKey(key: string): boolean {
  const normalized = normalizeKey(key);
  if (SENSITIVE_KEY_EXACT.has(normalized)) {
    return true;
  }
  return SENSITIVE_KEY_SUBSTRINGS.some((sub) => normalized.includes(sub));
}

function redactString(value: string): string {
  return value.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, `Bearer ${REDACTED}`);
}

function redactInternal(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactInternal(item, seen));
  }

  if (value instanceof Error) {
    const errorRecord: Record<string, unknown> = {
      name: value.name,
      message: redactString(value.message),
    };
    for (const [k, v] of Object.entries(value)) {
      errorRecord[k] = isSensitiveKey(k) ? REDACTED : redactInternal(v, seen);
    }
    return errorRecord;
  }

  const clone: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    clone[key] = isSensitiveKey(key) ? REDACTED : redactInternal(val, seen);
  }
  return clone;
}

/**
 * Returns a deep-cloned value with sensitive fields and PII redacted without mutating the input.
 */
export function redactSecrets<T>(value: T): T {
  return redactInternal(value, new WeakSet<object>()) as T;
}
