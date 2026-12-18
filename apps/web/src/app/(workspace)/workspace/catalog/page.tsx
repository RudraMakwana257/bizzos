'use client';

import { useState, type SyntheticEvent } from 'react';
import { createProductRequestSchema } from '@bizzos/contracts';
import { Banner, Button, CurrencyInput, Input, Select, Table } from '@bizzos/ui';

interface CatalogProduct {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly productType: 'goods' | 'service' | 'bundle' | 'digital';
  readonly defaultPrice: string;
  readonly currencyCode: string;
  readonly trackInventory: boolean;
}

const BASE_UNIT_ID = '0193a8b2-9000-7000-8000-000000000901';

const INITIAL_PRODUCTS: readonly CatalogProduct[] = [
  {
    id: '0193a8b2-a000-7000-8000-000000000001',
    sku: 'SKU-TEA-250',
    name: 'Assam Leaf Tea 250g',
    productType: 'goods',
    defaultPrice: '240.00',
    currencyCode: 'INR',
    trackInventory: true,
  },
  {
    id: '0193a8b2-a000-7000-8000-000000000002',
    sku: 'SRV-INSTALL',
    name: 'On-site Setup Service',
    productType: 'service',
    defaultPrice: '1500.00',
    currencyCode: 'INR',
    trackInventory: false,
  },
];

export default function CatalogPage() {
  const [products, setProducts] = useState<readonly CatalogProduct[]>(INITIAL_PRODUCTS);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [productType, setProductType] = useState<'goods' | 'service' | 'bundle' | 'digital'>('goods');
  const [defaultPrice, setDefaultPrice] = useState('0.00');
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  function handleCreateProduct(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createProductRequestSchema.safeParse({
      sku,
      name,
      productType,
      baseUnitId: BASE_UNIT_ID,
      trackInventory: productType === 'goods',
      defaultPrice,
      currencyCode: currencyCode.toUpperCase(),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check product details.');
      return;
    }
    setError(undefined);
    const seq = String(products.length + 1).padStart(4, '0');
    setProducts((prev) => [
      ...prev,
      {
        id: `0193a8b2-a000-7000-8000-00000000${seq}`,
        sku: parsed.data.sku,
        name: parsed.data.name,
        productType: parsed.data.productType,
        defaultPrice: parsed.data.defaultPrice,
        currencyCode: parsed.data.currencyCode,
        trackInventory: parsed.data.trackInventory,
      },
    ]);
    setSku('');
    setName('');
    setDefaultPrice('0.00');
    setNotice(`Added "${parsed.data.name}" (${parsed.data.sku}) to catalog.`);
  }

  return (
    <div className="space-y-8" data-testid="catalog-page">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Catalog</h1>
        <p className="text-sm text-slate-600">
          Manage products, services, and decimal-precision base pricing.
        </p>
      </header>

      {notice ? (
        <Banner
          variant="success"
          title="Catalog updated"
          description={notice}
          onDismiss={() => {
            setNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="add-product-heading" className="space-y-4">
        <h2 id="add-product-heading" className="text-base font-semibold text-slate-900">
          Add catalog item
        </h2>
        <form onSubmit={handleCreateProduct} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-5">
          <Input
            id="catalog-sku"
            label="SKU"
            placeholder="SKU-COFFEE-500"
            value={sku}
            {...(error ? { error } : {})}
            onChange={(e) => {
              setSku(e.target.value);
            }}
            required
          />
          <Input
            id="catalog-name"
            label="Name"
            placeholder="Filter Coffee 500g"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            required
          />
          <Select
            id="catalog-type"
            label="Type"
            value={productType}
            options={[
              { value: 'goods', label: 'Goods (tracked)' },
              { value: 'service', label: 'Service' },
              { value: 'bundle', label: 'Bundle' },
              { value: 'digital', label: 'Digital' },
            ]}
            onChange={(e) => {
              setProductType(e.target.value as 'goods' | 'service' | 'bundle' | 'digital');
            }}
          />
          <CurrencyInput
            id="catalog-price"
            label="Default Price"
            currency={currencyCode}
            value={defaultPrice}
            onChange={setDefaultPrice}
            required
          />
          <div className="flex items-end gap-2">
            <Input
              id="catalog-currency"
              label="Currency"
              value={currencyCode}
              onChange={(e) => {
                setCurrencyCode(e.target.value);
              }}
              required
            />
            <Button type="submit" variant="primary" size="md">
              Add item
            </Button>
          </div>
        </form>
      </section>

      <Table
        caption="Catalog items"
        rows={products}
        rowKey={(p) => p.id}
        columns={[
          { key: 'sku', header: 'SKU', renderCell: (p) => <span className="font-mono text-xs">{p.sku}</span> },
          { key: 'name', header: 'Product', renderCell: (p) => p.name },
          { key: 'type', header: 'Type', renderCell: (p) => p.productType },
          {
            key: 'price',
            header: 'Price',
            align: 'right',
            renderCell: (p) => `${p.currencyCode} ${p.defaultPrice}`,
          },
        ]}
      />
    </div>
  );
}
