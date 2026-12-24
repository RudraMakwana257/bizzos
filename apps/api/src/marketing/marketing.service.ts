import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CampaignChannel,
  CampaignStatus,
  ConsentChannel,
  ConsentStatus,
  CreateMarketingCampaignRequest,
  RecordConsentRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface ConsentRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly partyId: string;
  readonly channel: ConsentChannel;
  status: ConsentStatus;
  source: string;
  lawfulBasis: string;
  recordedAt: string;
}

export interface MarketingCampaignRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly name: string;
  readonly channel: CampaignChannel;
  readonly budgetAmount: string;
  readonly currencyCode: string;
  readonly sendCap: number;
  readonly segmentFilter: Readonly<Record<string, unknown>>;
  readonly scheduledAt: string | null;
  status: CampaignStatus;
  approvedByUserId: string | null;
  approvedAt: string | null;
  sentCount: number;
}

export interface CampaignDispatchResult {
  readonly campaign: MarketingCampaignRecord;
  readonly sentPartyIds: readonly string[];
  readonly suppressedPartyIds: readonly string[];
}

function toConsentChannel(channel: CampaignChannel): ConsentChannel | null {
  if (channel === 'email' || channel === 'sms' || channel === 'whatsapp') {
    return channel;
  }
  return null;
}

@Injectable()
export class MarketingService {
  private readonly consents = new Map<string, ConsentRecord>();
  private readonly campaigns = new Map<string, MarketingCampaignRecord>();

  recordConsent(tenantId: string, input: RecordConsentRequest): ConsentRecord {
    const key = `${tenantId}:${input.partyId}:${input.channel}`;
    const existing = this.consents.get(key);
    const now = new Date().toISOString();
    if (existing) {
      existing.status = input.status;
      existing.source = input.source;
      existing.lawfulBasis = input.lawfulBasis;
      existing.recordedAt = now;
      return existing;
    }

    const record: ConsentRecord = {
      tenantId,
      id: generateUuidV7(),
      partyId: input.partyId,
      channel: input.channel,
      status: input.status,
      source: input.source,
      lawfulBasis: input.lawfulBasis,
      recordedAt: now,
    };
    this.consents.set(key, record);
    return record;
  }

  getConsent(tenantId: string, partyId: string, channel: ConsentChannel): ConsentRecord | null {
    return this.consents.get(`${tenantId}:${partyId}:${channel}`) ?? null;
  }

  createCampaign(
    tenantId: string,
    input: CreateMarketingCampaignRequest,
  ): MarketingCampaignRecord {
    const campaign: MarketingCampaignRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      name: input.name,
      channel: input.channel,
      budgetAmount: input.budgetAmount,
      currencyCode: input.currencyCode,
      sendCap: input.sendCap,
      segmentFilter: input.segmentFilter,
      scheduledAt: input.scheduledAt ?? null,
      status: 'pending_approval',
      approvedByUserId: null,
      approvedAt: null,
      sentCount: 0,
    };
    this.campaigns.set(`${tenantId}:${campaign.id}`, campaign);
    return campaign;
  }

  getCampaign(tenantId: string, campaignId: string): MarketingCampaignRecord {
    const campaign = this.campaigns.get(`${tenantId}:${campaignId}`);
    if (!campaign) {
      throw new NotFoundException(`Marketing campaign ${campaignId} not found`);
    }
    return campaign;
  }

  approveCampaign(
    tenantId: string,
    campaignId: string,
    approverUserId: string,
  ): MarketingCampaignRecord {
    const campaign = this.getCampaign(tenantId, campaignId);
    if (campaign.status !== 'draft' && campaign.status !== 'pending_approval') {
      throw new ConflictException(`Campaign ${campaignId} is already "${campaign.status}"`);
    }
    campaign.status = 'approved';
    campaign.approvedByUserId = approverUserId;
    campaign.approvedAt = new Date().toISOString();
    return campaign;
  }

  dispatchCampaign(
    tenantId: string,
    campaignId: string,
    recipientPartyIds: readonly string[],
  ): CampaignDispatchResult {
    const campaign = this.getCampaign(tenantId, campaignId);
    if (campaign.status !== 'approved' && campaign.status !== 'scheduled') {
      throw new ConflictException(
        `Campaign ${campaignId} requires budget approval before dispatch (status=${campaign.status})`,
      );
    }

    const consentChannel = toConsentChannel(campaign.channel);
    const sentPartyIds: string[] = [];
    const suppressedPartyIds: string[] = [];

    for (const partyId of recipientPartyIds) {
      if (consentChannel) {
        const consent = this.getConsent(tenantId, partyId, consentChannel);
        if (!consent || consent.status !== 'opted_in') {
          suppressedPartyIds.push(partyId);
          continue;
        }
      }
      sentPartyIds.push(partyId);
    }

    if (campaign.sentCount + sentPartyIds.length > campaign.sendCap) {
      throw new ConflictException(
        `Dispatch of ${String(sentPartyIds.length)} recipients exceeds campaign sendCap (${String(campaign.sendCap)})`,
      );
    }

    campaign.sentCount += sentPartyIds.length;
    campaign.status = 'completed';
    return { campaign, sentPartyIds, suppressedPartyIds };
  }
}
