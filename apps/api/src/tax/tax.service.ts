import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateTaxRuleRequest, TaxType } from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface TaxRuleRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly jurisdiction: string;
  readonly taxType: TaxType;
  readonly ratePercent: string;
  readonly validFrom: string;
  readonly validTo: string | null;
}

const SCALE = 1_000_000n;

function parseScaled6(decimalStr: string): bigint {
  const [intPart = '0', fracPart = ''] = decimalStr.split('.');
  const padded = (fracPart + '000000').slice(0, 6);
  return BigInt(intPart) * SCALE + BigInt(padded);
}

function formatScaled6(value: bigint): string {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(6, '0');
  return `${sign}${intPart.toString()}.${fracPart}`;
}

@Injectable()
export class TaxService {
  private readonly rules: TaxRuleRecord[] = [];

  createTaxRule(tenantId: string, input: CreateTaxRuleRequest): TaxRuleRecord {
    const rule: TaxRuleRecord = {
      tenantId,
      id: generateUuidV7(),
      code: input.code,
      name: input.name,
      jurisdiction: input.jurisdiction,
      taxType: input.taxType,
      ratePercent: input.ratePercent,
      validFrom: input.validFrom,
      validTo: input.validTo ?? null,
    };
    this.rules.push(rule);
    return rule;
  }

  /**
   * Resolves the effective-dated tax rule snapshot on `asOfDate` (YYYY-MM-DD)
   * and computes exact tax amount using scaled BigInt arithmetic.
   */
  resolveTaxSnapshot(params: {
    tenantId: string;
    code: string;
    jurisdiction: string;
    asOfDate: string;
    taxableAmount?: string;
  }): {
    rule: TaxRuleRecord;
    taxAmount: string;
  } {
    const matches = this.rules
      .filter(
        (r) =>
          r.tenantId === params.tenantId &&
          r.code === params.code &&
          r.jurisdiction === params.jurisdiction &&
          r.validFrom <= params.asOfDate &&
          (r.validTo === null || r.validTo >= params.asOfDate),
      )
      .sort((a, b) => b.validFrom.localeCompare(a.validFrom));

    const rule = matches[0];
    if (!rule) {
      throw new NotFoundException(
        `No active tax rule "${params.code}" for "${params.jurisdiction}" on ${params.asOfDate}`,
      );
    }

    const taxable = parseScaled6(params.taxableAmount ?? '0');
    const rate = parseScaled6(rule.ratePercent);
    // tax = taxable * rate / (100 * SCALE), rounded half-up to 6 decimal places
    const divisor = 100n * SCALE;
    const taxScaled = (taxable * rate + divisor / 2n) / divisor;

    return {
      rule,
      taxAmount: formatScaled6(taxScaled),
    };
  }
}
