import { HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreatePaymentIntentRequest,
  PaymentIntentStatus,
  PaymentWebhookReceipt,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { PAYMENT_GATEWAY_ADAPTER, type PaymentGatewayAdapter } from './payment-gateway.js';

export interface PaymentIntentRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly ecommerceOrderId: string;
  readonly provider: 'stripe' | 'razorpay' | 'mock_gateway';
  readonly externalIntentId: string;
  readonly amount: string;
  readonly currencyCode: string;
  status: PaymentIntentStatus;
  readonly idempotencyKey: string;
  readonly createdAt: string;
  updatedAt: string;
}

export interface PaymentCaptureListener {
  onPaymentCaptured(tenantId: string, ecommerceOrderId: string, amount: string): Promise<void>;
}

@Injectable()
export class PaymentsService {
  private readonly intents = new Map<string, PaymentIntentRecord>();
  private readonly intentByIdem = new Map<string, PaymentIntentRecord>();
  private readonly intentByExternal = new Map<string, PaymentIntentRecord>();
  private readonly processedWebhooks = new Set<string>();
  private readonly captureListeners: PaymentCaptureListener[] = [];

  constructor(
    @Inject(PAYMENT_GATEWAY_ADAPTER) private readonly gateway: PaymentGatewayAdapter,
  ) {}

  registerCaptureListener(listener: PaymentCaptureListener): void {
    this.captureListeners.push(listener);
  }

  async createIntent(tenantId: string, input: CreatePaymentIntentRequest): Promise<PaymentIntentRecord> {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.intentByIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const created = await this.gateway.createExternalIntent({
      provider: input.provider,
      amount: input.amount,
      currencyCode: input.currencyCode,
      idempotencyKey: input.idempotencyKey,
    });

    const now = new Date().toISOString();
    const record: PaymentIntentRecord = {
      tenantId,
      id: generateUuidV7(),
      ecommerceOrderId: input.ecommerceOrderId,
      provider: input.provider,
      externalIntentId: created.externalIntentId,
      amount: input.amount,
      currencyCode: input.currencyCode,
      status: created.status,
      idempotencyKey: input.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };

    this.intents.set(`${tenantId}:${record.id}`, record);
    this.intentByIdem.set(idemKey, record);
    this.intentByExternal.set(`${input.provider}:${created.externalIntentId}`, record);
    return record;
  }

  /**
   * Verifies webhook signature, dedupes by (provider, externalEventId) (T-FND-005),
   * resolves merchant binding server-side from externalIntentId (never trusts client),
   * and triggers downstream capture handlers at most once.
   */
  async handleWebhook(params: {
    provider: string;
    rawBody: string;
    signature: string | undefined;
    receipt: PaymentWebhookReceipt;
    correlationId: string;
  }): Promise<{ deduped: boolean; intentStatus: PaymentIntentStatus | null }> {
    if (!this.gateway.verifyWebhookSignature(params.provider, params.rawBody, params.signature)) {
      throw new HttpException(
        {
          code: 'INVALID_WEBHOOK_SIGNATURE',
          message: 'Payment webhook signature verification failed',
          correlationId: params.correlationId,
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    const dedupeKey = `${params.provider}:${params.receipt.externalEventId}`;
    if (this.processedWebhooks.has(dedupeKey)) {
      return { deduped: true, intentStatus: null };
    }

    const intent = this.intentByExternal.get(`${params.provider}:${params.receipt.externalIntentId}`);
    if (!intent) {
      this.processedWebhooks.add(dedupeKey);
      return { deduped: false, intentStatus: null };
    }

    this.processedWebhooks.add(dedupeKey);
    const nextStatus = this.mapEventToStatus(params.receipt.eventType);
    const wasCaptured = intent.status === 'captured';
    intent.status = nextStatus;
    intent.updatedAt = new Date().toISOString();

    if (nextStatus === 'captured' && !wasCaptured) {
      for (const listener of this.captureListeners) {
        await listener.onPaymentCaptured(intent.tenantId, intent.ecommerceOrderId, intent.amount);
      }
    }

    return { deduped: false, intentStatus: intent.status };
  }

  /**
   * Reconciles uncertain payment state by polling the provider directly (SEC-05).
   */
  async reconcileIntent(tenantId: string, intentId: string): Promise<PaymentIntentRecord> {
    const intent = this.intents.get(`${tenantId}:${intentId}`);
    if (!intent) {
      throw new NotFoundException(`Payment intent "${intentId}" not found`);
    }
    const polled = await this.gateway.fetchIntentStatus(intent.provider, intent.externalIntentId);
    if (!polled) {
      return intent;
    }

    const wasCaptured = intent.status === 'captured';
    intent.status = polled.status;
    intent.updatedAt = new Date().toISOString();

    if (polled.status === 'captured' && !wasCaptured) {
      for (const listener of this.captureListeners) {
        await listener.onPaymentCaptured(intent.tenantId, intent.ecommerceOrderId, intent.amount);
      }
    }
    return intent;
  }

  private mapEventToStatus(eventType: PaymentWebhookReceipt['eventType']): PaymentIntentStatus {
    switch (eventType) {
      case 'payment_intent.authorized':
        return 'authorized';
      case 'payment_intent.captured':
        return 'captured';
      case 'payment_intent.failed':
        return 'failed';
      case 'payment_intent.refunded':
        return 'refunded';
    }
  }
}
