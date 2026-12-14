import { describe, expect, it } from 'vitest';
import { UUID_V7_REGEX, generateUuidV7 } from '../src/index.js';

describe('generateUuidV7', () => {
  it('generates RFC 9562 compliant UUIDv7 strings', () => {
    const id = generateUuidV7();
    expect(id).toMatch(UUID_V7_REGEX);
  });

  it('produces strictly monotonic IDs within the same millisecond', () => {
    const fixedNowMs = 1_760_000_000_000;
    const ids = Array.from({ length: 500 }, () => generateUuidV7(fixedNowMs));

    for (let i = 1; i < ids.length; i += 1) {
      const prev = ids[i - 1];
      const curr = ids[i];
      expect(prev).toBeDefined();
      expect(curr).toBeDefined();
      if (prev !== undefined && curr !== undefined) {
        expect(curr > prev).toBe(true);
      }
      expect(curr).toMatch(UUID_V7_REGEX);
    }
  });

  it('rejects negative or non-integer timestamps', () => {
    expect(() => generateUuidV7(-1)).toThrow(RangeError);
    expect(() => generateUuidV7(123.45)).toThrow(RangeError);
  });
});
