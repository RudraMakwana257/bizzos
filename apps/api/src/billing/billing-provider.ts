import { createHmac, timingSafeEqual } from 'node:crypto';
import type { ProductKind, SubscriptionState } from '@bizzos/contracts';

export const BILLING_PROVIDER_ADAPTER = Symbol('BILLING_PROVIDER_ADAPTER');

export interface ProviderSubscriptionSnapshot {
  provider: string;
  externalSubscriptionId: string;
  tenantId: string;
  productKind: ProductKind;
  status: SubscriptionState;
  planCode: string;
  planVersion: number;
  cancelAtPeriodEnd: boolean;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
}

export interface BillingProviderAdapter {
  verifyWebhookSignature(provider: string, rawPayload: string, signature: string | undefined): boolean;
  fetchSubscriptionStatus(
    tenantId: string,
    productKind: ProductKind,
  ): Promise<ProviderSubscriptionSnapshot | null>;
}

/**
 * Mock billing provider adapter for tests and local dev.
 * Validates HMAC-SHA256 webhook signatures and supports polling reconciliation.
 */
export class MockBillingProviderAdapter implements BillingProviderAdapter {
  private readonly webhookSecret = 'mock-billing-webhook-secret';
  private readonly snapshots = new Map<string, ProviderSubscriptionSnapshot>();

  signPayload(rawPayload: string): string {
    return createHmac('sha256', this.webhookSecret).update(rawPayload, 'utf8').digest('hex');
  }

  setProviderSnapshot(snapshot: ProviderSubscriptionSnapshot): void {
    this.snapshots.set(`${snapshot.tenantId}:${snapshot.productKind}`, snapshot);
  }

  verifyWebhookSignature(_provider: string, rawPayload: string, signature: string | undefined): boolean {
    if (!signature) {
      return false;
    }
    const expected = this.signPayload(rawPayload);
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, actualBuf);
  }

  fetchSubscriptionStatus(
    tenantId: string,
    productKind: ProductKind,
  ): Promise<ProviderSubscriptionSnapshot | null> {
    return Promise.resolve(this.snapshots.get(`${tenantId}:${productKind}`) ?? null);
  }
}
