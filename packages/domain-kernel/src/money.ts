const ISO_CURRENCY_REGEX = /^[A-Z]{3}$/;
const DECIMAL_STRING_REGEX = /^([+-])?(\d+)(?:\.(\d+))?$/;

export class InvalidMoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMoneyError';
  }
}

export class CurrencyMismatchError extends Error {
  readonly expected: string;
  readonly actual: string;

  constructor(expected: string, actual: string) {
    super(`Currency mismatch: expected ${expected}, got ${actual}`);
    this.name = 'CurrencyMismatchError';
    this.expected = expected;
    this.actual = actual;
  }
}

function validateCurrency(currency: string): string {
  const normalized = currency.trim().toUpperCase();
  if (!ISO_CURRENCY_REGEX.test(normalized)) {
    throw new InvalidMoneyError(`Invalid ISO 4217 currency code: "${currency}"`);
  }
  return normalized;
}

function parseDecimal(raw: string): { scaledAmount: bigint; scale: number } {
  const trimmed = raw.trim();
  const match = DECIMAL_STRING_REGEX.exec(trimmed);
  if (!match) {
    throw new InvalidMoneyError(`Invalid decimal amount: "${raw}"`);
  }

  const sign = match[1] === '-' ? -1n : 1n;
  const intPart = match[2] ?? '0';
  const fracPart = match[3] ?? '';
  const scale = fracPart.length;
  const combined = BigInt(`${intPart}${fracPart}`);

  return {
    scaledAmount: combined === 0n ? 0n : sign * combined,
    scale,
  };
}

function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

/**
 * Exact decimal Money value object backed by BigInt scaled integers (no JS float math).
 */
export class Money {
  private readonly scaledAmount: bigint;
  readonly scale: number;
  readonly currency: string;

  private constructor(scaledAmount: bigint, scale: number, currency: string) {
    if (!Number.isInteger(scale) || scale < 0) {
      throw new InvalidMoneyError(`Scale must be a non-negative integer, got: ${String(scale)}`);
    }
    this.scaledAmount = scaledAmount === 0n ? 0n : scaledAmount;
    this.scale = scale;
    this.currency = validateCurrency(currency);
  }

  static fromDecimal(amount: string, currency: string): Money {
    const { scaledAmount, scale } = parseDecimal(amount);
    return new Money(scaledAmount, scale, currency);
  }

  static fromMinorUnits(amount: bigint | number, currency: string, scale = 2): Money {
    if (typeof amount === 'number' && !Number.isSafeInteger(amount)) {
      throw new InvalidMoneyError(
        `Minor units number must be a safe integer, got: ${String(amount)}`,
      );
    }
    return new Money(BigInt(amount), scale, currency);
  }

  static zero(currency: string, scale = 2): Money {
    return new Money(0n, scale, currency);
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new CurrencyMismatchError(this.currency, other.currency);
    }
  }

  private align(other: Money): [bigint, bigint, number] {
    this.assertSameCurrency(other);
    const targetScale = Math.max(this.scale, other.scale);
    const left = this.scaledAmount * pow10(targetScale - this.scale);
    const right = other.scaledAmount * pow10(targetScale - other.scale);
    return [left, right, targetScale];
  }

  add(other: Money): Money {
    const [left, right, targetScale] = this.align(other);
    return new Money(left + right, targetScale, this.currency);
  }

  subtract(other: Money): Money {
    const [left, right, targetScale] = this.align(other);
    return new Money(left - right, targetScale, this.currency);
  }

  multiply(factor: string | bigint): Money {
    if (typeof factor === 'bigint') {
      return new Money(this.scaledAmount * factor, this.scale, this.currency);
    }
    const parsed = parseDecimal(factor);
    return new Money(
      this.scaledAmount * parsed.scaledAmount,
      this.scale + parsed.scale,
      this.currency,
    );
  }

  negate(): Money {
    return new Money(-this.scaledAmount, this.scale, this.currency);
  }

  abs(): Money {
    return new Money(
      this.scaledAmount < 0n ? -this.scaledAmount : this.scaledAmount,
      this.scale,
      this.currency,
    );
  }

  isZero(): boolean {
    return this.scaledAmount === 0n;
  }

  isPositive(): boolean {
    return this.scaledAmount > 0n;
  }

  isNegative(): boolean {
    return this.scaledAmount < 0n;
  }

  compare(other: Money): -1 | 0 | 1 {
    const [left, right] = this.align(other);
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }

  equals(other: Money): boolean {
    if (this.currency !== other.currency) {
      return false;
    }
    const [left, right] = this.align(other);
    return left === right;
  }

  toMinorUnits(targetScale = this.scale): bigint {
    if (!Number.isInteger(targetScale) || targetScale < 0) {
      throw new InvalidMoneyError(
        `Target scale must be a non-negative integer, got: ${String(targetScale)}`,
      );
    }
    if (targetScale >= this.scale) {
      return this.scaledAmount * pow10(targetScale - this.scale);
    }
    const divisor = pow10(this.scale - targetScale);
    if (this.scaledAmount % divisor !== 0n) {
      throw new InvalidMoneyError(
        `Cannot convert ${this.toDecimalString()} to scale ${String(targetScale)} without precision loss`,
      );
    }
    return this.scaledAmount / divisor;
  }

  toDecimalString(): string {
    if (this.scale === 0) {
      return this.scaledAmount.toString();
    }
    const sign = this.scaledAmount < 0n ? '-' : '';
    const absDigits = (this.scaledAmount < 0n ? -this.scaledAmount : this.scaledAmount)
      .toString()
      .padStart(this.scale + 1, '0');
    const splitAt = absDigits.length - this.scale;
    return `${sign}${absDigits.slice(0, splitAt)}.${absDigits.slice(splitAt)}`;
  }

  toJSON(): { amount: string; currency: string } {
    return {
      amount: this.toDecimalString(),
      currency: this.currency,
    };
  }
}
