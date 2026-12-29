import {
  createCarrierShipmentRequestSchema,
  createMarketingCampaignRequestSchema,
  recordCarrierTrackingEventRequestSchema,
  recordConsentRequestSchema,
  type CampaignChannel,
  type CampaignStatus,
  type CarrierShipmentStatus,
  type ConsentChannel,
  type ConsentStatus,
} from '@bizzos/contracts';
import type { ConsentState } from '@bizzos/ui';

export interface ConsentContactRecord {
  readonly id: string;
  readonly partyId: string;
  readonly contactName: string;
  readonly channel: ConsentChannel;
  readonly status: ConsentStatus;
  readonly source: string;
}

export interface CampaignRecord {
  readonly id: string;
  readonly name: string;
  readonly channel: CampaignChannel;
  readonly budgetAmount: string;
  readonly currencyCode: string;
  readonly sendCap: number;
  readonly status: CampaignStatus;
  readonly dispatchedCount: number;
}

export interface CarrierShipmentRecord {
  readonly id: string;
  readonly trackingNumber: string;
  readonly carrierCode: string;
  readonly carrierStatus: CarrierShipmentStatus;
  readonly fulfillmentReconciled: boolean;
  readonly seenEventIds: readonly string[];
}

export function toConsentBadgeState(status: ConsentStatus): ConsentState {
  return status === 'opted_in' ? 'granted' : 'suppressed';
}

export function countEligibleRecipients(
  contacts: readonly ConsentContactRecord[],
  channel: CampaignChannel,
): number {
  return contacts.filter((c) => c.channel === channel && c.status === 'opted_in').length;
}

export function validateNewCampaign(payload: unknown) {
  return createMarketingCampaignRequestSchema.safeParse(payload);
}

export function validateConsentUpdate(payload: unknown) {
  return recordConsentRequestSchema.safeParse(payload);
}

export function approveCampaign(
  campaign: CampaignRecord,
): { readonly ok: boolean; readonly next?: CampaignRecord; readonly error?: string } {
  if (campaign.status !== 'draft' && campaign.status !== 'pending_approval') {
    return { ok: false, error: `Campaign is already ${campaign.status}.` };
  }
  return { ok: true, next: { ...campaign, status: 'approved' } };
}

export function dispatchCampaignWithConsentGate(
  campaign: CampaignRecord,
  contacts: readonly ConsentContactRecord[],
): { readonly ok: boolean; readonly next?: CampaignRecord; readonly error?: string } {
  if (campaign.status !== 'approved') {
    return { ok: false, error: 'Campaign must be approved before dispatch.' };
  }
  const eligible = countEligibleRecipients(contacts, campaign.channel);
  if (eligible === 0) {
    return { ok: false, error: 'No opted-in recipients available (all suppressed or opted out).' };
  }
  const toSend = Math.min(eligible, campaign.sendCap);
  return {
    ok: true,
    next: {
      ...campaign,
      status: 'completed',
      dispatchedCount: toSend,
    },
  };
}

export function validateCarrierShipment(payload: unknown) {
  return createCarrierShipmentRequestSchema.safeParse(payload);
}

/**
 * Apply an external carrier tracking event idempotently.
 * Carrier delivered status does not automatically mark authoritative fulfillment reconciled.
 */
export function applyCarrierTrackingEvent(
  shipment: CarrierShipmentRecord,
  payload: unknown,
): { readonly ok: boolean; readonly next?: CarrierShipmentRecord; readonly error?: string } {
  const parsed = recordCarrierTrackingEventRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid tracking event.' };
  }
  if (shipment.seenEventIds.includes(parsed.data.externalEventId)) {
    return {
      ok: false,
      error: `Duplicate carrier event ${parsed.data.externalEventId} ignored.`,
    };
  }
  return {
    ok: true,
    next: {
      ...shipment,
      carrierStatus: parsed.data.carrierStatus,
      seenEventIds: [...shipment.seenEventIds, parsed.data.externalEventId],
    },
  };
}
