import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  BillingWebhookEvent,
  EntitlementSnapshot,
  ModuleId,
  ProductKind,
  SubscriptionRecord,
  SubscriptionState,
  TrialRecord,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import {
  BILLING_PROVIDER_ADAPTER,
  type BillingProviderAdapter,
} from './billing-provider.js';
import { addCalendarMonthsClipped } from './trial-calendar.js';

export interface EffectiveProductPolicy {
  platformStatus: SubscriptionState;
  websiteStatus: SubscriptionState;
  platformAccess: boolean;
  websitePublic: boolean;
  checkoutEnabled: boolean;
  ownerLimitedExport: boolean;
  entitledModules: readonly ModuleId[];
}

const DEFAULT_PLATFORM_TRIAL_MODULES: readonly ModuleId[] = [
  'MOD-001',
  'MOD-002',
  'MOD-003',
  'MOD-004',
  'MOD-005',
  'MOD-006',
  'MOD-009',
  'MOD-010',
  'MOD-012',
  'MOD-013',
  'MOD-018',
  'MOD-024',
  'MOD-029',
  'MOD-030',
];

const DEFAULT_WEBSITE_TRIAL_MODULES: readonly ModuleId[] = ['MOD-007', 'MOD-008'];

function isOperationalStatus(status: SubscriptionState): boolean {
  return (
    status === 'TRIALING' ||
    status === 'ACTIVE_PAID' ||
    status === 'GRACE' ||
    status === 'REACTIVATED'
  );
}

@Injectable()
export class BillingService {
  private readonly trials = new Map<string, TrialRecord>();
  private readonly subscriptions = new Map<string, SubscriptionRecord>();
  private readonly entitlements = new Map<string, EntitlementSnapshot>();
  private readonly processedEvents = new Map<string, BillingWebhookEvent>();

  constructor(
    @Inject(BILLING_PROVIDER_ADAPTER) private readonly provider: BillingProviderAdapter,
  ) {}

  private key(tenantId: string, productKind: ProductKind): string {
    return `${tenantId}:${productKind}`;
  }

  /**
   * Starts an independent trial for `platform` (6 calendar months) or `website` (3 calendar months).
   * Idempotent: never resets an already-started trial (unpublish/rename/reinstall cannot reset).
   */
  activateTrial(params: {
    tenantId: string;
    productKind: ProductKind;
    billingTimezone: string;
    activatedAt?: Date;
  }): TrialRecord {
    const k = this.key(params.tenantId, params.productKind);
    const existing = this.trials.get(k);
    if (existing) {
      return existing;
    }

    const activatedAt = params.activatedAt ?? new Date();
    const months = params.productKind === 'platform' ? 6 : 3;
    const trialEndsAt = addCalendarMonthsClipped(activatedAt, months, params.billingTimezone);

    const record: TrialRecord = {
      id: generateUuidV7(),
      tenantId: params.tenantId,
      productKind: params.productKind,
      status: 'TRIALING',
      billingTimezone: params.billingTimezone,
      activatedAt: activatedAt.toISOString(),
      trialStartsAt: activatedAt.toISOString(),
      trialEndsAt: trialEndsAt.toISOString(),
      extensionReason: null,
    };
    this.trials.set(k, record);

    const entitlement: EntitlementSnapshot = {
      id: generateUuidV7(),
      tenantId: params.tenantId,
      productKind: params.productKind,
      entitlementVersion: 1,
      enabledModules:
        params.productKind === 'platform'
          ? [...DEFAULT_PLATFORM_TRIAL_MODULES]
          : [...DEFAULT_WEBSITE_TRIAL_MODULES],
      quotas: {
        storageBytes: 5 * 1024 * 1024 * 1024,
        maxUsers: params.productKind === 'platform' ? 10 : 5,
        maxSites: params.productKind === 'website' ? 1 : 0,
        aiTokensMonthly: 50_000,
        exportsMonthly: 100,
        hardLimit: false,
      },
      effectiveFrom: activatedAt.toISOString(),
      effectiveTo: trialEndsAt.toISOString(),
    };
    this.entitlements.set(k, entitlement);

    return record;
  }

  getProductStatus(tenantId: string, productKind: ProductKind, now: Date = new Date()): SubscriptionState {
    const k = this.key(tenantId, productKind);
    const sub = this.subscriptions.get(k);
    if (sub) {
      return sub.status;
    }
    const trial = this.trials.get(k);
    if (!trial) {
      return 'NOT_STARTED';
    }
    if (
      trial.status === 'TRIALING' &&
      trial.trialEndsAt !== null &&
      now.getTime() >= new Date(trial.trialEndsAt).getTime()
    ) {
      const expired: TrialRecord = { ...trial, status: 'EXPIRED' };
      this.trials.set(k, expired);
      return 'EXPIRED';
    }
    return trial.status;
  }

  /**
   * Evaluates independent platform vs website access (T-FND-007).
   */
  evaluateAccess(tenantId: string, now: Date = new Date()): EffectiveProductPolicy {
    const platformStatus = this.getProductStatus(tenantId, 'platform', now);
    const websiteStatus = this.getProductStatus(tenantId, 'website', now);

    const platformAccess = isOperationalStatus(platformStatus);
    const websitePublic = isOperationalStatus(websiteStatus);

    const websiteEnt = this.entitlements.get(this.key(tenantId, 'website'));
    const websiteHasStandaloneCommerce =
      websiteEnt?.enabledModules.includes('MOD-007') === true && platformAccess;

    const entitledSet = new Set<ModuleId>(['MOD-001', 'MOD-002', 'MOD-003', 'MOD-004']);
    if (platformAccess) {
      const pEnt = this.entitlements.get(this.key(tenantId, 'platform'));
      for (const m of pEnt?.enabledModules ?? []) {
        entitledSet.add(m);
      }
    }
    if (websitePublic) {
      for (const m of websiteEnt?.enabledModules ?? []) {
        entitledSet.add(m);
      }
    }

    return {
      platformStatus,
      websiteStatus,
      platformAccess,
      websitePublic,
      // If platform expired while website is active, checkout depending on platform modules pauses safely.
      checkoutEnabled: websitePublic && (platformAccess || websiteHasStandaloneCommerce),
      ownerLimitedExport: !platformAccess && websitePublic,
      entitledModules: [...entitledSet],
    };
  }

  isModuleEntitled(tenantId: string, moduleId: ModuleId, now: Date = new Date()): boolean {
    const policy = this.evaluateAccess(tenantId, now);
    return policy.entitledModules.includes(moduleId);
  }

  /**
   * Processes a signed billing webhook with durable dedupe by (provider, externalEventId).
   */
  handleWebhook(params: {
    provider: string;
    rawBody: string;
    signature: string | undefined;
    event: BillingWebhookEvent;
    correlationId: string;
  }): { deduped: boolean; status: SubscriptionState | null } {
    if (!this.provider.verifyWebhookSignature(params.provider, params.rawBody, params.signature)) {
      throw new HttpException(
        {
          code: 'INVALID_WEBHOOK_SIGNATURE',
          message: 'Billing webhook signature verification failed',
          correlationId: params.correlationId,
        },
        HttpStatus.UNAUTHORIZED,
      );
    }

    const dedupeKey = `${params.provider}:${params.event.externalEventId}`;
    if (this.processedEvents.has(dedupeKey)) {
      return { deduped: true, status: null };
    }

    this.processedEvents.set(dedupeKey, {
      ...params.event,
      signatureVerified: true,
      processingStatus: 'processed',
    });

    if (!params.event.tenantId || !params.event.productKind) {
      return { deduped: false, status: null };
    }

    const k = this.key(params.event.tenantId, params.event.productKind);
    const existingSub = this.subscriptions.get(k);
    const nextStatus = this.mapWebhookEventToStatus(params.event.eventType, existingSub?.status);
    const now = new Date();
    const periodEnd = addCalendarMonthsClipped(now, 1, 'UTC');

    if (nextStatus) {
      const updated: SubscriptionRecord = {
        id: existingSub?.id ?? generateUuidV7(),
        tenantId: params.event.tenantId,
        productKind: params.event.productKind,
        planCode: existingSub?.planCode ?? 'pro_monthly',
        planVersion: existingSub?.planVersion ?? 1,
        status: nextStatus,
        cancelAtPeriodEnd: params.event.eventType === 'subscription.cancel_scheduled',
        billingTimezone: existingSub?.billingTimezone ?? 'UTC',
        currentPeriodStart: existingSub?.currentPeriodStart ?? now.toISOString(),
        currentPeriodEnd: existingSub?.currentPeriodEnd ?? periodEnd.toISOString(),
        entitlementVersion: (existingSub?.entitlementVersion ?? 1) + 1,
      };
      this.subscriptions.set(k, updated);
      return { deduped: false, status: nextStatus };
    }

    return { deduped: false, status: existingSub?.status ?? null };
  }

  private mapWebhookEventToStatus(
    eventType: string,
    current?: SubscriptionState,
  ): SubscriptionState | null {
    switch (eventType) {
      case 'invoice.paid':
      case 'subscription.activated':
        return 'ACTIVE_PAID';
      case 'invoice.payment_failed':
        return 'PAST_DUE';
      case 'subscription.grace_entered':
        return 'GRACE';
      case 'subscription.restricted':
        return 'RESTRICTED';
      case 'subscription.expired':
        return 'EXPIRED';
      case 'subscription.reactivated':
        return 'REACTIVATED';
      default:
        return current ?? null;
    }
  }

  /**
   * Reconciles subscription state directly from the billing provider (for missed/out-of-order webhooks).
   */
  async reconcileFromProvider(
    tenantId: string,
    productKind: ProductKind,
  ): Promise<SubscriptionRecord | null> {
    const snapshot = await this.provider.fetchSubscriptionStatus(tenantId, productKind);
    if (!snapshot) {
      return null;
    }

    const k = this.key(tenantId, productKind);
    const existing = this.subscriptions.get(k);
    const updated: SubscriptionRecord = {
      id: existing?.id ?? generateUuidV7(),
      tenantId,
      productKind,
      planCode: snapshot.planCode,
      planVersion: snapshot.planVersion,
      status: snapshot.status,
      cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd,
      billingTimezone: existing?.billingTimezone ?? 'UTC',
      currentPeriodStart: snapshot.currentPeriodStart.toISOString(),
      currentPeriodEnd: snapshot.currentPeriodEnd.toISOString(),
      entitlementVersion: (existing?.entitlementVersion ?? 1) + 1,
    };
    this.subscriptions.set(k, updated);
    return updated;
  }
}
