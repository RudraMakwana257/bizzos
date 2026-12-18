import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateStockReservationRequest,
  RecordStockMovementRequest,
  StockMovementType,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

const SCALE = 1_000_000n;

export function parseDecimal6(value: string): bigint {
  const trimmed = value.trim();
  const neg = trimmed.startsWith('-');
  const unsigned = neg ? trimmed.slice(1) : trimmed;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const padded = (fracPart + '000000').slice(0, 6);
  const scaled = BigInt(intPart) * SCALE + BigInt(padded);
  return neg ? -scaled : scaled;
}

export function formatDecimal6(value: bigint): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(6, '0');
  return `${neg ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

export interface StockItemRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly warehouseUnitId: string;
  readonly productId: string;
  readonly variantId: string | null;
  onHand: string;
  reserved: string;
  avgUnitCost: string;
  updatedAt: string;
}

export interface StockMovementRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly warehouseUnitId: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly movementType: StockMovementType;
  readonly quantityDelta: string;
  readonly unitCost: string;
  readonly sourceType: string;
  readonly sourceId: string;
  readonly reason: string | null;
  readonly occurredAt: string;
}

export interface StockReservationRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly warehouseUnitId: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly quantity: string;
  readonly sourceType: string;
  readonly sourceId: string;
  status: 'active' | 'released' | 'fulfilled' | 'expired';
  readonly expiresAt: string;
}

@Injectable()
export class InventoryService {
  private readonly items = new Map<string, StockItemRecord>();
  private readonly movements: StockMovementRecord[] = [];
  private readonly reservations = new Map<string, StockReservationRecord>();
  private readonly locks = new Map<string, Promise<void>>();

  private itemKey(
    tenantId: string,
    warehouseUnitId: string,
    productId: string,
    variantId: string | null,
  ): string {
    return `${tenantId}:${warehouseUnitId}:${productId}:${variantId ?? 'base'}`;
  }

  /**
   * Serializes concurrent mutations on the same stock item key (T-FND-004).
   */
  async withStockLock<T>(
    tenantId: string,
    warehouseUnitId: string,
    productId: string,
    variantId: string | null,
    fn: () => Promise<T> | T,
  ): Promise<T> {
    const key = this.itemKey(tenantId, warehouseUnitId, productId, variantId);
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chain = prev.then(() => next);
    this.locks.set(key, chain);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === chain) {
        this.locks.delete(key);
      }
    }
  }

  private getOrCreateItem(
    tenantId: string,
    warehouseUnitId: string,
    productId: string,
    variantId: string | null,
  ): StockItemRecord {
    const key = this.itemKey(tenantId, warehouseUnitId, productId, variantId);
    let item = this.items.get(key);
    if (!item) {
      item = {
        tenantId,
        id: generateUuidV7(),
        warehouseUnitId,
        productId,
        variantId,
        onHand: '0.000000',
        reserved: '0.000000',
        avgUnitCost: '0.000000',
        updatedAt: new Date().toISOString(),
      };
      this.items.set(key, item);
    }
    return item;
  }

  async recordMovement(
    tenantId: string,
    input: RecordStockMovementRequest,
  ): Promise<{ item: StockItemRecord; movement: StockMovementRecord }> {
    const variantId = input.variantId ?? null;
    return this.withStockLock(tenantId, input.warehouseUnitId, input.productId, variantId, () => {
      const item = this.getOrCreateItem(tenantId, input.warehouseUnitId, input.productId, variantId);
      const onHand = parseDecimal6(item.onHand);
      const reserved = parseDecimal6(item.reserved);
      const delta = parseDecimal6(input.quantityDelta);
      const unitCost = parseDecimal6(input.unitCost);
      const nextOnHand = onHand + delta;
      const nextAvailable = nextOnHand - reserved;

      if (!input.allowNegativeStock && nextAvailable < 0n) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: `Insufficient available stock for product ${input.productId} (available=${formatDecimal6(onHand - reserved)}, requestedDelta=${input.quantityDelta})`,
        });
      }

      // Weighted-average cost update on inbound stock receipts.
      if (delta > 0n && (input.movementType === 'receipt' || input.movementType === 'transfer_in')) {
        const oldCost = parseDecimal6(item.avgUnitCost);
        const totalValueScaled =
          (onHand > 0n ? onHand : 0n) * oldCost + delta * unitCost;
        const totalQty = (onHand > 0n ? onHand : 0n) + delta;
        if (totalQty > 0n) {
          item.avgUnitCost = formatDecimal6(totalValueScaled / totalQty);
        }
      }

      item.onHand = formatDecimal6(nextOnHand);
      item.updatedAt = new Date().toISOString();

      const movement: StockMovementRecord = {
        tenantId,
        id: generateUuidV7(),
        warehouseUnitId: input.warehouseUnitId,
        productId: input.productId,
        variantId,
        movementType: input.movementType,
        quantityDelta: formatDecimal6(delta),
        unitCost: formatDecimal6(unitCost),
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        reason: input.reason ?? null,
        occurredAt: item.updatedAt,
      };
      this.movements.push(movement);

      return { item: { ...item }, movement };
    });
  }

  async createReservation(
    tenantId: string,
    input: CreateStockReservationRequest,
  ): Promise<StockReservationRecord> {
    const variantId = input.variantId ?? null;
    return this.withStockLock(tenantId, input.warehouseUnitId, input.productId, variantId, () => {
      const item = this.getOrCreateItem(tenantId, input.warehouseUnitId, input.productId, variantId);
      const onHand = parseDecimal6(item.onHand);
      const reserved = parseDecimal6(item.reserved);
      const qty = parseDecimal6(input.quantity);
      const available = onHand - reserved;

      if (qty <= 0n || available < qty) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: `Cannot reserve ${input.quantity}; available=${formatDecimal6(available)}`,
        });
      }

      item.reserved = formatDecimal6(reserved + qty);
      item.updatedAt = new Date().toISOString();

      const reservation: StockReservationRecord = {
        tenantId,
        id: generateUuidV7(),
        warehouseUnitId: input.warehouseUnitId,
        productId: input.productId,
        variantId,
        quantity: formatDecimal6(qty),
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        status: 'active',
        expiresAt: input.expiresAt,
      };
      this.reservations.set(`${tenantId}:${reservation.id}`, reservation);
      return reservation;
    });
  }

  async releaseReservation(tenantId: string, reservationId: string): Promise<StockReservationRecord> {
    const res = this.reservations.get(`${tenantId}:${reservationId}`);
    if (!res) {
      throw new NotFoundException(`Reservation "${reservationId}" not found`);
    }
    if (res.status !== 'active') {
      return res;
    }

    return this.withStockLock(tenantId, res.warehouseUnitId, res.productId, res.variantId, () => {
      if (res.status !== 'active') {
        return res;
      }
      const item = this.getOrCreateItem(tenantId, res.warehouseUnitId, res.productId, res.variantId);
      const reserved = parseDecimal6(item.reserved);
      const qty = parseDecimal6(res.quantity);
      item.reserved = formatDecimal6(reserved >= qty ? reserved - qty : 0n);
      item.updatedAt = new Date().toISOString();
      res.status = 'released';
      return res;
    });
  }

  getStockItem(
    tenantId: string,
    warehouseUnitId: string,
    productId: string,
    variantId: string | null = null,
  ): StockItemRecord {
    const key = this.itemKey(tenantId, warehouseUnitId, productId, variantId);
    const item = this.items.get(key);
    if (!item) {
      return {
        tenantId,
        id: generateUuidV7(),
        warehouseUnitId,
        productId,
        variantId,
        onHand: '0.000000',
        reserved: '0.000000',
        avgUnitCost: '0.000000',
        updatedAt: new Date().toISOString(),
      };
    }
    return { ...item };
  }
}
