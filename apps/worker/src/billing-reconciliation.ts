export interface BillingReconciliationTarget {
  tenantId: string;
  productKind: 'platform' | 'website';
}

export interface BillingReconciliationSummary {
  checked: number;
  updated: number;
  failed: number;
}

/**
 * Cell-aware worker job for periodic trial expiry evaluation and provider polling reconciliation.
 */
export class BillingReconciliationWorker {
  constructor(
    private readonly reconcileOne: (target: BillingReconciliationTarget) => Promise<boolean>,
  ) {}

  async runBatch(
    targets: readonly BillingReconciliationTarget[],
  ): Promise<BillingReconciliationSummary> {
    let updated = 0;
    let failed = 0;

    for (const target of targets) {
      try {
        const changed = await this.reconcileOne(target);
        if (changed) {
          updated += 1;
        }
      } catch {
        failed += 1;
      }
    }

    return {
      checked: targets.length,
      updated,
      failed,
    };
  }
}
