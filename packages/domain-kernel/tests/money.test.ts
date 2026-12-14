import { describe, expect, it } from 'vitest';
import { CurrencyMismatchError, InvalidMoneyError, Money } from '../src/index.js';

describe('Money', () => {
  it('avoids floating-point precision errors in decimal arithmetic', () => {
    const a = Money.fromDecimal('0.1', 'usd');
    const b = Money.fromDecimal('0.2', 'USD');
    const sum = a.add(b);

    expect(sum.currency).toBe('USD');
    expect(sum.toDecimalString()).toBe('0.3');
    expect(sum.equals(Money.fromDecimal('0.30', 'USD'))).toBe(true);
  });

  it('aligns scales on addition, subtraction, and multiplication', () => {
    const base = Money.fromDecimal('19.99', 'EUR');
    const tax = Money.fromDecimal('0.015', 'EUR');
    const total = base.add(tax);

    expect(total.toDecimalString()).toBe('20.005');
    expect(total.subtract(base).toDecimalString()).toBe('0.015');
    expect(base.multiply('2').toDecimalString()).toBe('39.98');
    expect(base.multiply('1.10').toDecimalString()).toBe('21.9890');
  });

  it('supports minor units, signs, comparisons, and JSON serialization', () => {
    const m = Money.fromMinorUnits(-1050n, 'GBP');
    expect(m.toDecimalString()).toBe('-10.50');
    expect(m.isNegative()).toBe(true);
    expect(m.abs().toDecimalString()).toBe('10.50');
    expect(m.negate().toMinorUnits()).toBe(1050n);
    expect(m.compare(Money.zero('GBP'))).toBe(-1);
    expect(m.toJSON()).toEqual({ amount: '-10.50', currency: 'GBP' });
  });

  it('throws CurrencyMismatchError when operating across currencies', () => {
    const usd = Money.fromDecimal('10.00', 'USD');
    const eur = Money.fromDecimal('10.00', 'EUR');

    expect(() => usd.add(eur)).toThrow(CurrencyMismatchError);
    expect(() => usd.subtract(eur)).toThrow(CurrencyMismatchError);
    expect(() => usd.compare(eur)).toThrow(CurrencyMismatchError);
    expect(usd.equals(eur)).toBe(false);
  });

  it('throws InvalidMoneyError on invalid inputs or lossy minor-unit conversion', () => {
    expect(() => Money.fromDecimal('12.34.56', 'USD')).toThrow(InvalidMoneyError);
    expect(() => Money.fromDecimal('10.00', 'US')).toThrow(InvalidMoneyError);
    expect(() => Money.fromMinorUnits(12.5, 'USD')).toThrow(InvalidMoneyError);

    const fractional = Money.fromDecimal('10.005', 'USD');
    expect(() => fractional.toMinorUnits(2)).toThrow(InvalidMoneyError);
  });
});
