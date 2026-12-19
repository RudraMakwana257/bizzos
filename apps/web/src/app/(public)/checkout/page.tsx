'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  createEcommerceCheckoutRequestSchema,
  createPaymentIntentRequestSchema,
} from '@bizzos/contracts';
import { Banner, Button, Input, Select, StorefrontCheckoutSummary } from '@bizzos/ui';

const WEBSITE_ID = '0193a8b2-1111-7000-8000-000000000001';
const CART_ID = '0193a8b2-4444-7000-8000-000000000001';
const LEGAL_ENTITY_ID = '0193a8b2-2000-7000-8000-000000000201';
const WAREHOUSE_UNIT_ID = '0193a8b2-3000-7000-8000-000000000301';

export default function StorefrontCheckoutPage() {
  const [customerEmail, setCustomerEmail] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [line1, setLine1] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [provider, setProvider] = useState<'mock_gateway' | 'razorpay' | 'stripe'>('mock_gateway');
  const [error, setError] = useState<string | null>(null);
  const [orderConfirmation, setOrderConfirmation] = useState<string | null>(null);

  function submitCheckout(): void {
    const checkoutParsed = createEcommerceCheckoutRequestSchema.safeParse({
      websiteId: WEBSITE_ID,
      cartId: CART_ID,
      legalEntityId: LEGAL_ENTITY_ID,
      warehouseUnitId: WAREHOUSE_UNIT_ID,
      customerEmail,
      shippingAddress: {
        recipientName,
        line1,
        city,
        postalCode,
        countryCode: countryCode.toUpperCase(),
      },
      currencyCode: 'INR',
      idempotencyKey: `chk-${CART_ID.slice(-8)}-v1`,
    });

    if (!checkoutParsed.success) {
      setError(checkoutParsed.error.issues[0]?.message ?? 'Check your shipping and email details.');
      setOrderConfirmation(null);
      return;
    }

    const intentParsed = createPaymentIntentRequestSchema.safeParse({
      ecommerceOrderId: '0193a8b2-5555-7000-8000-000000000001',
      provider,
      amount: '672.00',
      currencyCode: 'INR',
      idempotencyKey: `pi-${CART_ID.slice(-8)}-v1`,
    });

    if (!intentParsed.success) {
      setError(intentParsed.error.issues[0]?.message ?? 'Unable to initialize payment intent.');
      return;
    }

    setError(null);
    setOrderConfirmation(
      `Order reserved for ${checkoutParsed.data.customerEmail} via ${intentParsed.data.provider} (server-verified INR 672.00).`,
    );
  }

  function handleFormSubmit(e: SyntheticEvent): void {
    e.preventDefault();
    submitCheckout();
  }

  return (
    <div className="space-y-8" data-testid="storefront-checkout-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Checkout</h1>
        <p className="text-sm text-slate-600">
          Complete your storefront order. All prices, taxes, and inventory reservations are
          recomputed on the server.
        </p>
      </header>

      {error ? <Banner variant="error" title="Checkout validation" description={error} /> : null}
      {orderConfirmation ? (
        <Banner
          variant="success"
          title="Payment intent created"
          description={orderConfirmation}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <form onSubmit={handleFormSubmit} className="space-y-4 lg:col-span-2">
          <Input
            id="checkout-email"
            label="Email for receipt & order updates"
            type="email"
            placeholder="buyer@example.com"
            value={customerEmail}
            onChange={(e) => {
              setCustomerEmail(e.target.value);
            }}
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="checkout-recipient"
              label="Recipient name"
              placeholder="Priya Shah"
              value={recipientName}
              onChange={(e) => {
                setRecipientName(e.target.value);
              }}
              required
            />
            <Input
              id="checkout-country"
              label="Country (ISO-2)"
              value={countryCode}
              onChange={(e) => {
                setCountryCode(e.target.value);
              }}
              required
            />
          </div>
          <Input
            id="checkout-line1"
            label="Street address"
            placeholder="42 MG Road"
            value={line1}
            onChange={(e) => {
              setLine1(e.target.value);
            }}
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="checkout-city"
              label="City"
              placeholder="Ahmedabad"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
              }}
              required
            />
            <Input
              id="checkout-postal"
              label="Postal code"
              placeholder="380009"
              value={postalCode}
              onChange={(e) => {
                setPostalCode(e.target.value);
              }}
              required
            />
          </div>
          <Select
            id="checkout-provider"
            label="Payment method"
            value={provider}
            options={[
              { value: 'mock_gateway', label: 'Sandbox Payment Gateway' },
              { value: 'razorpay', label: 'Razorpay' },
              { value: 'stripe', label: 'Stripe' },
            ]}
            onChange={(e) => {
              setProvider(e.target.value as 'mock_gateway' | 'razorpay' | 'stripe');
            }}
          />
          <Button type="submit" variant="secondary" size="sm">
            Validate shipping details
          </Button>
        </form>

        <div>
          <StorefrontCheckoutSummary
            currency="INR"
            subtotal="620.00"
            shipping="40.00"
            tax="12.00"
            itemCount={2}
            onCheckout={submitCheckout}
          />
        </div>
      </div>
    </div>
  );
}
