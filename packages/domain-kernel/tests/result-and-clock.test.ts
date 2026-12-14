import { describe, expect, it } from 'vitest';
import { err, isErr, isOk, ok, systemClock } from '../src/index.js';

describe('Result', () => {
  it('distinguishes Ok and Err values with type guards', () => {
    const success = ok(42);
    const failure = err('boom');

    expect(isOk(success)).toBe(true);
    expect(isErr(success)).toBe(false);
    expect(isOk(failure)).toBe(false);
    expect(isErr(failure)).toBe(true);
  });
});

describe('systemClock', () => {
  it('returns current Date and epoch milliseconds', () => {
    const before = Date.now();
    const now = systemClock.now();
    const nowMs = systemClock.nowMs();
    const after = Date.now();

    expect(now).toBeInstanceOf(Date);
    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(nowMs).toBeGreaterThanOrEqual(before);
    expect(nowMs).toBeLessThanOrEqual(after);
  });
});
