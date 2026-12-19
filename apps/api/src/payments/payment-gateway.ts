import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PaymentIntentStatus } from '@bizzos/contracts';

export const PAYMENT_GATEWAY_ADAPTER = Symbol('PAYMENT_GATEWAY_ADAPTER');

export interface PaymentGatewayAdapter {
  createExternalIntent(params: {
    provider: 'stripe' | 'razorpay' | 'mock_gateway';
    amount: string;
    currencyCode: string;
    idempotencyKey: string;
  }): Promise<{ externalIntentId: string; status: PaymentIntentStatus }>;
  verifyWebhookSignature(provider: string, rawPayload: string, signature: string | undefined): boolean;
  fetchIntentStatus(
    provider: string,
    externalIntentId: string,
  ): Promise<{ externalIntentId: string; status: PaymentIntentStatus } | null>;
}

/**
 * Deterministic mock payment gateway adapter for tests and local dev.
 * Enforces HMAC-SHA256 webhook signatures and supports unknown-state reconciliation polling.
 */
export class MockPaymentGatewayAdapter implements PaymentGatewayAdapter {
  private readonly webhookSecret = 'mock-payment-webhook-secret';
  private readonly providerStatuses = new Map<string, PaymentIntentStatus>();
  private seq = 0;

  signWebhookPayload(rawPayload: string): string {
    return createHmac('sha256', this.webhookSecret).update(rawPayload, 'utf8').digest('hex');
  }

  setProviderIntentStatus(
    provider: string,
    externalIntentId: string,
    status: PaymentIntentStatus,
  ): void {
    this.providerStatuses.set(`${provider}:${externalIntentId}`, status);
  }

  createExternalIntent(params: {
    provider: 'stripe' | 'razorpay' | 'mock_gateway';
    amount: string;
    currencyCode: string;
    idempotencyKey: string;
  }): Promise<{ externalIntentId: string; status: PaymentIntentStatus }> {
    this.seq += 1;
    const externalIntentId = `pi_${params.provider}_${String(this.seq)}`;
    this.providerStatuses.set(`${params.provider}:${externalIntentId}`, 'created');
    return Promise.resolve({ externalIntentId, status: 'created' });
  }

  verifyWebhookSignature(_provider: string, rawPayload: string, signature: string | undefined): boolean {
    if (!signature) {
      return false;
    }
    const expected = this.signWebhookPayload(rawPayload);
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, actualBuf);
  }

  fetchIntentStatus(
    provider: string,
    externalIntentId: string,
  ): Promise<{ externalIntentId: string; status: PaymentIntentStatus } | null> {
    const status = this.providerStatuses.get(`${provider}:${externalIntentId}`);
    if (!status) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ externalIntentId, status });
  }
}
