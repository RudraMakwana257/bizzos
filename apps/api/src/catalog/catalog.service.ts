import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreatePriceListRequest,
  CreateProductRequest,
  CreateProductVariantRequest,
  CreateUnitRequest,
  UpsertPriceListItemRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface UnitRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly precisionScale: number;
}

export interface ProductPriceSnapshot {
  readonly productId: string;
  readonly sku: string;
  readonly unitCode: string;
  readonly precisionScale: number;
  readonly price: string;
  readonly currencyCode: string;
  readonly effectiveFrom: string;
}

export interface ProductRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly productType: 'goods' | 'service' | 'bundle' | 'digital';
  readonly baseUnitId: string;
  readonly trackInventory: boolean;
  defaultPrice: string;
  readonly currencyCode: string;
  readonly taxCategoryCode: string | null;
  readonly priceHistory: ProductPriceSnapshot[];
}

export interface ProductVariantRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly productId: string;
  readonly sku: string;
  readonly name: string;
  readonly attributes: Record<string, string>;
  readonly priceOverride: string | null;
}

export interface PriceListRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly name: string;
  readonly currencyCode: string;
  readonly validFrom: string | null;
  readonly validTo: string | null;
}

export interface PriceListItemRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly priceListId: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly unitPrice: string;
  readonly minQty: string;
}

@Injectable()
export class CatalogService {
  private readonly units = new Map<string, UnitRecord>();
  private readonly products = new Map<string, ProductRecord>();
  private readonly variants = new Map<string, ProductVariantRecord>();
  private readonly priceLists = new Map<string, PriceListRecord>();
  private readonly priceListItems = new Map<string, PriceListItemRecord>();

  createUnit(tenantId: string, input: CreateUnitRequest): UnitRecord {
    for (const u of this.units.values()) {
      if (u.tenantId === tenantId && u.code === input.code) {
        throw new ConflictException(`Unit code "${input.code}" already exists`);
      }
    }
    const unit: UnitRecord = {
      tenantId,
      id: generateUuidV7(),
      code: input.code,
      name: input.name,
      precisionScale: input.precisionScale,
    };
    this.units.set(`${tenantId}:${unit.id}`, unit);
    return unit;
  }

  createProduct(tenantId: string, input: CreateProductRequest, effectiveAt = new Date()): ProductRecord {
    const unit = this.units.get(`${tenantId}:${input.baseUnitId}`);
    if (!unit) {
      throw new NotFoundException(`Unit "${input.baseUnitId}" not found in tenant`);
    }
    for (const p of this.products.values()) {
      if (p.tenantId === tenantId && p.sku === input.sku) {
        throw new ConflictException(`Product SKU "${input.sku}" already exists`);
      }
    }

    const id = generateUuidV7();
    const effectiveFrom = effectiveAt.toISOString();
    const product: ProductRecord = {
      tenantId,
      id,
      sku: input.sku,
      name: input.name,
      productType: input.productType,
      baseUnitId: input.baseUnitId,
      trackInventory: input.trackInventory,
      defaultPrice: input.defaultPrice,
      currencyCode: input.currencyCode,
      taxCategoryCode: input.taxCategoryCode ?? null,
      priceHistory: [
        {
          productId: id,
          sku: input.sku,
          unitCode: unit.code,
          precisionScale: unit.precisionScale,
          price: input.defaultPrice,
          currencyCode: input.currencyCode,
          effectiveFrom,
        },
      ],
    };
    this.products.set(`${tenantId}:${id}`, product);
    return product;
  }

  /**
   * Updates the current product price while appending an immutable historical snapshot.
   */
  updateProductPrice(
    tenantId: string,
    productId: string,
    newPrice: string,
    effectiveAt = new Date(),
  ): ProductPriceSnapshot {
    const product = this.products.get(`${tenantId}:${productId}`);
    if (!product) {
      throw new NotFoundException(`Product "${productId}" not found in tenant`);
    }
    const unit = this.units.get(`${tenantId}:${product.baseUnitId}`);
    const snapshot: ProductPriceSnapshot = {
      productId: product.id,
      sku: product.sku,
      unitCode: unit?.code ?? 'UNIT',
      precisionScale: unit?.precisionScale ?? 2,
      price: newPrice,
      currencyCode: product.currencyCode,
      effectiveFrom: effectiveAt.toISOString(),
    };
    product.defaultPrice = newPrice;
    product.priceHistory.push(snapshot);
    return snapshot;
  }

  /**
   * Resolves the historical price + unit snapshot effective at `asOf` (defaults to latest).
   */
  getPriceSnapshot(tenantId: string, productId: string, asOf?: Date): ProductPriceSnapshot {
    const product = this.products.get(`${tenantId}:${productId}`);
    if (!product) {
      throw new NotFoundException(`Product "${productId}" not found in tenant`);
    }
    const targetMs = (asOf ?? new Date()).getTime();
    let matched: ProductPriceSnapshot | undefined;
    for (const snap of product.priceHistory) {
      if (new Date(snap.effectiveFrom).getTime() <= targetMs) {
        matched = snap;
      }
    }
    if (!matched) {
      throw new NotFoundException(`No price snapshot effective at ${new Date(targetMs).toISOString()}`);
    }
    return matched;
  }

  createVariant(tenantId: string, input: CreateProductVariantRequest): ProductVariantRecord {
    const product = this.products.get(`${tenantId}:${input.productId}`);
    if (!product) {
      throw new NotFoundException(`Product "${input.productId}" not found in tenant`);
    }
    for (const v of this.variants.values()) {
      if (v.tenantId === tenantId && v.sku === input.sku) {
        throw new ConflictException(`Variant SKU "${input.sku}" already exists`);
      }
    }
    const variant: ProductVariantRecord = {
      tenantId,
      id: generateUuidV7(),
      productId: input.productId,
      sku: input.sku,
      name: input.name,
      attributes: input.attributes,
      priceOverride: input.priceOverride ?? null,
    };
    this.variants.set(`${tenantId}:${variant.id}`, variant);
    return variant;
  }

  createPriceList(tenantId: string, input: CreatePriceListRequest): PriceListRecord {
    const pl: PriceListRecord = {
      tenantId,
      id: generateUuidV7(),
      name: input.name,
      currencyCode: input.currencyCode,
      validFrom: input.validFrom ?? null,
      validTo: input.validTo ?? null,
    };
    this.priceLists.set(`${tenantId}:${pl.id}`, pl);
    return pl;
  }

  upsertPriceListItem(tenantId: string, input: UpsertPriceListItemRequest): PriceListItemRecord {
    if (!this.priceLists.has(`${tenantId}:${input.priceListId}`)) {
      throw new NotFoundException(`Price list "${input.priceListId}" not found in tenant`);
    }
    if (!this.products.has(`${tenantId}:${input.productId}`)) {
      throw new NotFoundException(`Product "${input.productId}" not found in tenant`);
    }
    if (input.variantId && !this.variants.has(`${tenantId}:${input.variantId}`)) {
      throw new NotFoundException(`Variant "${input.variantId}" not found in tenant`);
    }
    const item: PriceListItemRecord = {
      tenantId,
      id: generateUuidV7(),
      priceListId: input.priceListId,
      productId: input.productId,
      variantId: input.variantId ?? null,
      unitPrice: input.unitPrice,
      minQty: input.minQty,
    };
    this.priceListItems.set(
      `${tenantId}:${input.priceListId}:${input.productId}:${input.variantId ?? 'base'}`,
      item,
    );
    return item;
  }
}
