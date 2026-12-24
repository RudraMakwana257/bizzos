'use client';

import { useState, type SyntheticEvent } from 'react';
import type {
  CampaignChannel,
  CarrierShipmentStatus,
  ConsentStatus,
} from '@bizzos/contracts';
import {
  Banner,
  Button,
  ConsentSuppressionBadge,
  Input,
  ModeGate,
  Select,
  Table,
} from '@bizzos/ui';
import {
  applyCarrierTrackingEvent,
  approveCampaign,
  countEligibleRecipients,
  dispatchCampaignWithConsentGate,
  toConsentBadgeState,
  validateCarrierShipment,
  validateConsentUpdate,
  validateNewCampaign,
  type CampaignRecord,
  type CarrierShipmentRecord,
  type ConsentContactRecord,
} from './marketing-logic';

const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const FULFILLMENT_ID = '0193a8b2-7100-7000-8000-000000000001';
const PARTY_1 = '0193a8b2-8100-7000-8000-000000000001';
const PARTY_2 = '0193a8b2-8100-7000-8000-000000000002';

const INITIAL_CONTACTS: readonly ConsentContactRecord[] = [
  {
    id: 'con-1',
    partyId: PARTY_1,
    contactName: 'Mehta Grocers',
    channel: 'email',
    status: 'opted_in',
    source: 'checkout_opt_in',
  },
  {
    id: 'con-2',
    partyId: PARTY_2,
    contactName: 'Kiran Traders',
    channel: 'email',
    status: 'suppressed',
    source: 'unsubscribe_link',
  },
];

const INITIAL_CAMPAIGNS: readonly CampaignRecord[] = [
  {
    id: 'cmp-1',
    name: 'Winter Tea Harvest Launch',
    channel: 'email',
    budgetAmount: '5000.00',
    currencyCode: 'INR',
    sendCap: 500,
    status: 'pending_approval',
    dispatchedCount: 0,
  },
];

const INITIAL_SHIPMENTS: readonly CarrierShipmentRecord[] = [
  {
    id: 'shp-1',
    trackingNumber: 'BD-99281746',
    carrierCode: 'BlueDart',
    carrierStatus: 'in_transit',
    fulfillmentReconciled: false,
    seenEventIds: ['evt-bd-001'],
  },
];

export default function MarketingLogisticsPage() {
  const [contacts, setContacts] = useState<readonly ConsentContactRecord[]>(INITIAL_CONTACTS);
  const [campaigns, setCampaigns] = useState<readonly CampaignRecord[]>(INITIAL_CAMPAIGNS);
  const [shipments, setShipments] = useState<readonly CarrierShipmentRecord[]>(INITIAL_SHIPMENTS);

  const [campaignName, setCampaignName] = useState('');
  const [campaignChannel, setCampaignChannel] = useState<CampaignChannel>('email');
  const [budgetAmount, setBudgetAmount] = useState('2500.00');
  const [sendCap, setSendCap] = useState('250');

  const [trackingNumber, setTrackingNumber] = useState('');
  const [carrierCode, setCarrierCode] = useState('BlueDart');
  const [nextEventStatus, setNextEventStatus] = useState<CarrierShipmentStatus>('delivered');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleToggleConsent(contact: ConsentContactRecord): void {
    const nextStatus: ConsentStatus = contact.status === 'opted_in' ? 'suppressed' : 'opted_in';
    const parsed = validateConsentUpdate({
      partyId: contact.partyId,
      channel: contact.channel,
      status: nextStatus,
      source: 'workspace_manual_update',
      lawfulBasis: nextStatus === 'opted_in' ? 'explicit_consent' : 'unsubscribe',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid consent update.');
      return;
    }
    setError(null);
    setContacts((prev) =>
      prev.map((c) => (c.id === contact.id ? { ...c, status: parsed.data.status } : c)),
    );
    setNotice(`${contact.contactName} (${contact.channel}) is now ${parsed.data.status}.`);
  }

  function handleCreateCampaign(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = validateNewCampaign({
      legalEntityId: LEGAL_ENTITY_ID,
      name: campaignName,
      channel: campaignChannel,
      budgetAmount,
      currencyCode: 'INR',
      sendCap: Number(sendCap),
      segmentFilter: { tier: 'wholesale' },
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check campaign fields.');
      return;
    }
    setError(null);
    setCampaigns((prev) => [
      {
        id: `cmp-${String(prev.length + 1)}`,
        name: parsed.data.name,
        channel: parsed.data.channel,
        budgetAmount: parsed.data.budgetAmount,
        currencyCode: parsed.data.currencyCode,
        sendCap: parsed.data.sendCap,
        status: 'pending_approval',
        dispatchedCount: 0,
      },
      ...prev,
    ]);
    setCampaignName('');
    setNotice(`Created campaign "${parsed.data.name}" (pending approval).`);
  }

  function handleApproveCampaign(campaign: CampaignRecord): void {
    const result = approveCampaign(campaign);
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Unable to approve campaign.');
      return;
    }
    const next = result.next;
    setError(null);
    setCampaigns((prev) => prev.map((c) => (c.id === campaign.id ? next : c)));
    setNotice(`Approved campaign "${next.name}".`);
  }

  function handleDispatchCampaign(campaign: CampaignRecord): void {
    const result = dispatchCampaignWithConsentGate(campaign, contacts);
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Unable to dispatch campaign.');
      return;
    }
    const next = result.next;
    setError(null);
    setCampaigns((prev) => prev.map((c) => (c.id === campaign.id ? next : c)));
    setNotice(
      `Dispatched "${next.name}" to ${String(next.dispatchedCount)} opted-in recipients (suppressed contacts excluded).`,
    );
  }

  function handleCreateShipment(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = validateCarrierShipment({
      fulfillmentId: FULFILLMENT_ID,
      carrierCode,
      serviceLevel: 'express',
      trackingNumber,
      weightKg: '2.5',
      shippingCost: '180.00',
      currencyCode: 'INR',
      idempotencyKey: `shp-${trackingNumber}-${String(shipments.length + 1)}`,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check carrier and tracking number.');
      return;
    }
    setError(null);
    setShipments((prev) => [
      {
        id: `shp-${String(prev.length + 1)}`,
        trackingNumber: parsed.data.trackingNumber,
        carrierCode: parsed.data.carrierCode,
        carrierStatus: 'label_created',
        fulfillmentReconciled: false,
        seenEventIds: [],
      },
      ...prev,
    ]);
    setTrackingNumber('');
    setNotice(`Registered shipment ${parsed.data.trackingNumber} (${parsed.data.carrierCode}).`);
  }

  function handleRecordTrackingEvent(shipment: CarrierShipmentRecord): void {
    const eventId = `evt-${shipment.trackingNumber}-${nextEventStatus}`;
    const result = applyCarrierTrackingEvent(shipment, {
      externalEventId: eventId,
      carrierStatus: nextEventStatus,
      location: 'Mumbai Hub',
      occurredAt: '2026-12-24T12:00:00Z',
      payload: { hub: 'BOM' },
    });
    if (!result.ok || !result.next) {
      setError(result.error ?? 'Tracking event rejected.');
      return;
    }
    const next = result.next;
    setError(null);
    setShipments((prev) => prev.map((s) => (s.id === shipment.id ? next : s)));
    setNotice(`Recorded carrier event ${eventId} (${next.carrierStatus}).`);
  }

  function handleReconcileFulfillment(shipment: CarrierShipmentRecord): void {
    setError(null);
    setShipments((prev) =>
      prev.map((s) => (s.id === shipment.id ? { ...s, fulfillmentReconciled: true } : s)),
    );
    setNotice(`Reconciled authoritative fulfillment for ${shipment.trackingNumber}.`);
  }

  return (
    <div className="space-y-8" data-testid="marketing-logistics-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Marketing &amp; Logistics
        </h1>
        <p className="text-sm text-slate-600">
          Consent-enforced campaigns, spend approvals, and carrier shipment reconciliation.
        </p>
      </header>

      {error ? <Banner variant="error" title="Action blocked" description={error} /> : null}
      {notice ? <Banner variant="success" title="Updated" description={notice} /> : null}

      <section aria-label="Consent registry" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-950">Consent &amp; Suppression</h2>
          <span className="font-mono text-xs text-slate-600">
            Opted-in email: {String(countEligibleRecipients(contacts, 'email'))} /{' '}
            {String(contacts.length)}
          </span>
        </div>

        <Table
          caption="Customer consent registry"
          rows={contacts}
          rowKey={(c) => c.id}
          columns={[
            { key: 'name', header: 'Contact', renderCell: (c) => c.contactName },
            {
              key: 'badge',
              header: 'Consent State',
              renderCell: (c) => (
                <ConsentSuppressionBadge
                  channel={c.channel === 'phone' ? 'sms' : c.channel}
                  state={toConsentBadgeState(c.status)}
                />
              ),
            },
            { key: 'source', header: 'Source', renderCell: (c) => c.source },
            {
              key: 'toggle',
              header: 'Action',
              align: 'right',
              renderCell: (c) => (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    handleToggleConsent(c);
                  }}
                >
                  {c.status === 'opted_in' ? 'Suppress' : 'Restore opt-in'}
                </Button>
              ),
            },
          ]}
        />
      </section>

      <section aria-label="Campaigns" className="space-y-4">
        <h2 className="text-base font-semibold text-slate-950">Campaigns &amp; Spend Approval</h2>
        <Table
          caption="Marketing campaigns"
          rows={campaigns}
          rowKey={(c) => c.id}
          columns={[
            { key: 'name', header: 'Campaign', renderCell: (c) => c.name },
            { key: 'channel', header: 'Channel', renderCell: (c) => c.channel },
            {
              key: 'budget',
              header: 'Budget',
              align: 'right',
              renderCell: (c) => `${c.currencyCode} ${c.budgetAmount}`,
            },
            {
              key: 'cap',
              header: 'Sent / Cap',
              align: 'right',
              renderCell: (c) => `${String(c.dispatchedCount)} / ${String(c.sendCap)}`,
            },
            { key: 'status', header: 'Status', renderCell: (c) => c.status },
            {
              key: 'actions',
              header: 'Workflow',
              align: 'right',
              renderCell: (c) => (
                <div className="flex justify-end gap-2">
                  {c.status === 'pending_approval' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        handleApproveCampaign(c);
                      }}
                    >
                      Approve
                    </Button>
                  ) : null}
                  {c.status === 'approved' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        handleDispatchCampaign(c);
                      }}
                    >
                      Dispatch
                    </Button>
                  ) : null}
                </div>
              ),
            },
          ]}
        />

        <ModeGate minMode="professional">
          <form
            onSubmit={handleCreateCampaign}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-4"
          >
            <Input
              label="Campaign name"
              value={campaignName}
              onChange={(e) => {
                setCampaignName(e.target.value);
              }}
              placeholder="Monsoon Wholesale Offer"
              required
            />
            <Select
              label="Channel"
              value={campaignChannel}
              onChange={(e) => {
                setCampaignChannel(e.target.value as CampaignChannel);
              }}
              options={[
                { value: 'email', label: 'Email' },
                { value: 'sms', label: 'SMS' },
                { value: 'whatsapp', label: 'WhatsApp' },
              ]}
            />
            <Input
              label="Budget (INR)"
              value={budgetAmount}
              onChange={(e) => {
                setBudgetAmount(e.target.value);
              }}
              required
            />
            <Input
              label="Send cap"
              value={sendCap}
              onChange={(e) => {
                setSendCap(e.target.value);
              }}
              required
            />
            <div className="sm:col-span-4">
              <Button type="submit" variant="secondary" size="sm">
                Create campaign
              </Button>
            </div>
          </form>
        </ModeGate>
      </section>

      <ModeGate minMode="professional">
        <section aria-label="Carrier logistics" className="space-y-4">
          <h2 className="text-base font-semibold text-slate-950">Carrier Shipments</h2>
          <Table
            caption="Carrier shipments"
            rows={shipments}
            rowKey={(s) => s.id}
            columns={[
              {
                key: 'tracking',
                header: 'Tracking #',
                renderCell: (s) => <span className="font-mono text-xs">{s.trackingNumber}</span>,
              },
              { key: 'carrier', header: 'Carrier', renderCell: (s) => s.carrierCode },
              { key: 'status', header: 'Carrier Status', renderCell: (s) => s.carrierStatus },
              {
                key: 'reconciled',
                header: 'Fulfillment',
                renderCell: (s) => (s.fulfillmentReconciled ? 'Reconciled' : 'Pending reconcile'),
              },
              {
                key: 'actions',
                header: 'Events',
                align: 'right',
                renderCell: (s) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        handleRecordTrackingEvent(s);
                      }}
                    >
                      Record {nextEventStatus}
                    </Button>
                    {!s.fulfillmentReconciled ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          handleReconcileFulfillment(s);
                        }}
                      >
                        Reconcile
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />

          <form
            onSubmit={handleCreateShipment}
            className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-white p-5 sm:grid-cols-4"
          >
            <Input
              label="Tracking number"
              value={trackingNumber}
              onChange={(e) => {
                setTrackingNumber(e.target.value);
              }}
              placeholder="BD-99281799"
              required
            />
            <Input
              label="Carrier code"
              value={carrierCode}
              onChange={(e) => {
                setCarrierCode(e.target.value);
              }}
              required
            />
            <Select
              label="Next tracking event"
              value={nextEventStatus}
              onChange={(e) => {
                setNextEventStatus(e.target.value as CarrierShipmentStatus);
              }}
              options={[
                { value: 'in_transit', label: 'In transit' },
                { value: 'delivered', label: 'Delivered' },
                { value: 'exception', label: 'Exception' },
              ]}
            />
            <div className="flex items-end">
              <Button type="submit" variant="secondary" size="sm">
                Register shipment
              </Button>
            </div>
          </form>
        </section>
      </ModeGate>
    </div>
  );
}
