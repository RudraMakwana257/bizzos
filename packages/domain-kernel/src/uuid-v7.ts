export const UUID_V7_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let lastTimestampMs = -1;
let sequence = 0;

function random11Bits(): number {
  const buf = new Uint8Array(2);
  globalThis.crypto.getRandomValues(buf);
  // Mask to 11 bits (0..2047) so monotonic increments have headroom within 1ms.
  return (((buf[0] ?? 0) << 8) | (buf[1] ?? 0)) & 0x07ff;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Generates an RFC 9562 UUIDv7 with monotonic 12-bit sub-millisecond counter (ADR-018).
 */
export function generateUuidV7(nowMs: number = Date.now()): string {
  if (!Number.isInteger(nowMs) || nowMs < 0) {
    throw new RangeError(`Timestamp must be a non-negative integer, received: ${String(nowMs)}`);
  }

  if (nowMs <= lastTimestampMs) {
    sequence += 1;
    if (sequence > 0x0fff) {
      lastTimestampMs += 1;
      sequence = 0;
    }
  } else {
    lastTimestampMs = nowMs;
    sequence = random11Bits();
  }

  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const ts = BigInt(lastTimestampMs);

  // 48-bit big-endian Unix epoch milliseconds
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);

  // Version 7 (0111) + high 4 bits of 12-bit monotonic sequence
  bytes[6] = 0x70 | ((sequence >> 8) & 0x0f);
  bytes[7] = sequence & 0xff;

  // RFC 9562 variant (10xx)
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = bytesToHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
