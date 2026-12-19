'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  customerPortalAuthRequestSchema,
  type FulfillmentStatus,
} from '@bizzos/contracts';
import { Banner, Button, Input, StateView, Table } from '@bizzos/ui';

const WEBSITE_ID = '0193a8b2-1111-7000-8000-000000000001';

interface PortalOrderRecord {
  readonly orderNumber: string;
  readonly customerEmail: string;
  readonly totalDisplay: string;
  readonly paymentStatus: 'captured' | 'authorized' | 'pending';
  readonly fulfillmentStatus: FulfillmentStatus;
  readonly carrier: string;
  readonly trackingNumber: string;
}

const PORTAL_ORDERS: readonly PortalOrderRecord[] = [
  {
    orderNumber: 'ORD-2026-1042',
    customerEmail: 'buyer@example.com',
    totalDisplay: 'INR 672.00',
    paymentStatus: 'captured',
    fulfillmentStatus: 'in_transit',
    carrier: 'BlueDart',
    trackingNumber: 'BD-99281746',
  },
];

export default function CustomerPortalPage() {
  const [email, setEmail] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [matchedOrder, setMatchedOrder] = useState<PortalOrderRecord | null>(null);
  const [searched, setSearched] = useState(false);

  function handleLookup(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = customerPortalAuthRequestSchema.safeParse({
      websiteId: WEBSITE_ID,
      customerEmail: email,
      orderNumber,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter your order email and order number.');
      setMatchedOrder(null);
      return;
    }
    setError(null);
    setSearched(true);
    const found =
      PORTAL_ORDERS.find(
        (o) =>
          o.customerEmail.toLowerCase() === parsed.data.customerEmail.toLowerCase() &&
          o.orderNumber.toUpperCase() === parsed.data.orderNumber.toUpperCase(),
      ) ?? null;
    setMatchedOrder(found);
  }

  return (
    <div className="space-y-8" data-testid="customer-portal-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Customer Order Portal
        </h1>
        <p className="text-sm text-slate-600">
          Look up your order status, payment confirmation, and shipment tracking details.
        </p>
      </header>

      {error ? <Banner variant="error" title="Lookup error" description={error} /> : null}

      <form onSubmit={handleLookup} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
        <Input
          id="portal-email"
          label="Order email"
          type="email"
          placeholder="buyer@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
          }}
          required
        />
        <Input
          id="portal-order-number"
          label="Order number"
          placeholder="ORD-2026-1042"
          value={orderNumber}
          onChange={(e) => {
            setOrderNumber(e.target.value);
          }}
          required
        />
        <Button type="submit" variant="primary" size="md">
          Track order
        </Button>
      </form>

      {matchedOrder ? (
        <Table
          caption="Order tracking status"
          rows={[matchedOrder]}
          rowKey={(o) => o.orderNumber}
          columns={[
            { key: 'order', header: 'Order #', renderCell: (o) => o.orderNumber },
            { key: 'total', header: 'Total', align: 'right', renderCell: (o) => o.totalDisplay },
            { key: 'payment', header: 'Payment', renderCell: (o) => o.paymentStatus },
            { key: 'fulfillment', header: 'Fulfillment', renderCell: (o) => o.fulfillmentStatus },
            {
              key: 'tracking',
              header: 'Tracking',
              renderCell: (o) => (
                <span className="font-mono text-xs">
                  {o.carrier} · {o.trackingNumber}
                </span>
              ),
            },
          ]}
        />
      ) : searched ? (
        <StateView
          state="empty"
          title="Order not found"
          description="Verify your email address and order number and try again."
        />
      ) : null}
    </div>
  );
}
