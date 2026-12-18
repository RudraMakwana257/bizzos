import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreatePurchaseOrderRequest,
  CreateSupplierBillRequest,
  CreateSupplierRequest,
  RecordGoodsReceiptRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { formatDecimal6, InventoryService, parseDecimal6 } from '../inventory/inventory.service.js';

const SCALE = 1_000_000n;

export interface SupplierRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly name: string;
  readonly taxId: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly paymentTermsDays: number;
}

export interface PurchaseOrderItemRecord {
  readonly id: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly orderedQty: string;
  receivedQty: string;
  readonly unitCost: string;
}

export interface PurchaseOrderRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly warehouseUnitId: string;
  readonly supplierId: string;
  readonly poNumber: string;
  readonly currencyCode: string;
  readonly totalAmount: string;
  status: 'draft' | 'approved' | 'partially_received' | 'received' | 'closed' | 'canceled';
  readonly items: PurchaseOrderItemRecord[];
}

export interface GoodsReceiptRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly purchaseOrderId: string;
  readonly receiptNumber: string;
  readonly idempotencyKey: string;
  readonly receivedAt: string;
}

export interface SupplierBillRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly supplierId: string;
  readonly purchaseOrderId: string | null;
  readonly goodsReceiptId: string | null;
  readonly billNumber: string;
  readonly currencyCode: string;
  readonly totalAmount: string;
  readonly dueDate: string;
  status: 'open' | 'approved' | 'paid' | 'voided';
}

@Injectable()
export class ProcurementService {
  private readonly suppliers = new Map<string, SupplierRecord>();
  private readonly purchaseOrders = new Map<string, PurchaseOrderRecord>();
  private readonly goodsReceipts = new Map<string, GoodsReceiptRecord>();
  private readonly receiptIdem = new Map<string, GoodsReceiptRecord>();
  private readonly bills = new Map<string, SupplierBillRecord>();
  private readonly billUnique = new Set<string>();
  private poSeq = 0;
  private grSeq = 0;

  constructor(private readonly inventory: InventoryService) {}

  createSupplier(tenantId: string, input: CreateSupplierRequest): SupplierRecord {
    const supplier: SupplierRecord = {
      tenantId,
      id: generateUuidV7(),
      name: input.name,
      taxId: input.taxId ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      paymentTermsDays: input.paymentTermsDays,
    };
    this.suppliers.set(`${tenantId}:${supplier.id}`, supplier);
    return supplier;
  }

  createPurchaseOrder(tenantId: string, input: CreatePurchaseOrderRequest): PurchaseOrderRecord {
    if (!this.suppliers.has(`${tenantId}:${input.supplierId}`)) {
      throw new NotFoundException(`Supplier "${input.supplierId}" not found in tenant`);
    }

    let total = 0n;
    const items: PurchaseOrderItemRecord[] = input.lines.map((line) => {
      const qty = parseDecimal6(line.quantity);
      const cost = parseDecimal6(line.unitCost);
      total += (qty * cost + SCALE / 2n) / SCALE;
      return {
        id: generateUuidV7(),
        productId: line.productId,
        variantId: line.variantId ?? null,
        orderedQty: formatDecimal6(qty),
        receivedQty: '0.000000',
        unitCost: formatDecimal6(cost),
      };
    });

    this.poSeq += 1;
    const po: PurchaseOrderRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      warehouseUnitId: input.warehouseUnitId,
      supplierId: input.supplierId,
      poNumber: `PO-${String(this.poSeq).padStart(6, '0')}`,
      currencyCode: input.currencyCode,
      totalAmount: formatDecimal6(total),
      status: 'draft',
      items,
    };
    this.purchaseOrders.set(`${tenantId}:${po.id}`, po);
    return po;
  }

  approvePurchaseOrder(tenantId: string, poId: string): PurchaseOrderRecord {
    const po = this.purchaseOrders.get(`${tenantId}:${poId}`);
    if (!po) {
      throw new NotFoundException(`Purchase order "${poId}" not found`);
    }
    po.status = 'approved';
    return po;
  }

  async recordGoodsReceipt(
    tenantId: string,
    input: RecordGoodsReceiptRequest,
  ): Promise<GoodsReceiptRecord> {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.receiptIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const po = this.purchaseOrders.get(`${tenantId}:${input.purchaseOrderId}`);
    if (!po || (po.status !== 'approved' && po.status !== 'partially_received')) {
      throw new ConflictException({
        code: 'PO_NOT_RECEIVABLE',
        message: `Purchase order "${input.purchaseOrderId}" must be approved before receiving`,
      });
    }

    for (const line of input.lines) {
      const poItem = po.items.find((i) => i.id === line.poItemId);
      if (!poItem) {
        throw new NotFoundException(`PO item "${line.poItemId}" not found`);
      }
      const qty = parseDecimal6(line.receivedQuantity);
      const already = parseDecimal6(poItem.receivedQty);
      const ordered = parseDecimal6(poItem.orderedQty);
      if (already + qty > ordered) {
        throw new UnprocessableEntityException({
          code: 'OVER_RECEIPT',
          message: 'Received quantity exceeds ordered quantity',
        });
      }
    }

    for (const line of input.lines) {
      const poItem = po.items.find((i) => i.id === line.poItemId);
      if (!poItem) continue;
      const qty = parseDecimal6(line.receivedQuantity);
      poItem.receivedQty = formatDecimal6(parseDecimal6(poItem.receivedQty) + qty);

      await this.inventory.recordMovement(tenantId, {
        warehouseUnitId: po.warehouseUnitId,
        productId: poItem.productId,
        variantId: poItem.variantId,
        movementType: 'receipt',
        quantityDelta: formatDecimal6(qty),
        unitCost: poItem.unitCost,
        sourceType: 'goods_receipt',
        sourceId: po.id,
        allowNegativeStock: false,
      });
    }

    const fullyReceived = po.items.every(
      (i) => parseDecimal6(i.receivedQty) === parseDecimal6(i.orderedQty),
    );
    po.status = fullyReceived ? 'received' : 'partially_received';

    this.grSeq += 1;
    const receipt: GoodsReceiptRecord = {
      tenantId,
      id: generateUuidV7(),
      purchaseOrderId: po.id,
      receiptNumber: `GR-${String(this.grSeq).padStart(6, '0')}`,
      idempotencyKey: input.idempotencyKey,
      receivedAt: new Date().toISOString(),
    };
    this.goodsReceipts.set(`${tenantId}:${receipt.id}`, receipt);
    this.receiptIdem.set(idemKey, receipt);
    return receipt;
  }

  /**
   * Records a supplier bill with duplicate invoice rejection and 3-way match validation
   * against Purchase Order and Goods Receipt.
   */
  createSupplierBill(tenantId: string, input: CreateSupplierBillRequest): SupplierBillRecord {
    if (!this.suppliers.has(`${tenantId}:${input.supplierId}`)) {
      throw new NotFoundException(`Supplier "${input.supplierId}" not found`);
    }

    const uniqueKey = `${tenantId}:${input.supplierId}:${input.billNumber}`;
    if (this.billUnique.has(uniqueKey)) {
      throw new ConflictException({
        code: 'DUPLICATE_SUPPLIER_BILL',
        message: `Bill "${input.billNumber}" already exists for supplier "${input.supplierId}"`,
      });
    }

    if (input.purchaseOrderId) {
      const po = this.purchaseOrders.get(`${tenantId}:${input.purchaseOrderId}`);
      if (!po || po.supplierId !== input.supplierId) {
        throw new NotFoundException(`Purchase order "${input.purchaseOrderId}" not found for supplier`);
      }
      if (input.goodsReceiptId) {
        const gr = this.goodsReceipts.get(`${tenantId}:${input.goodsReceiptId}`);
        if (!gr || gr.purchaseOrderId !== po.id) {
          throw new UnprocessableEntityException({
            code: 'THREE_WAY_MATCH_FAILED',
            message: 'Goods receipt does not match purchase order',
          });
        }
      }

      let receivedValue = 0n;
      for (const item of po.items) {
        receivedValue +=
          (parseDecimal6(item.receivedQty) * parseDecimal6(item.unitCost) + SCALE / 2n) / SCALE;
      }
      const billAmount = parseDecimal6(input.totalAmount);
      if (receivedValue <= 0n || billAmount > receivedValue) {
        throw new UnprocessableEntityException({
          code: 'THREE_WAY_MATCH_FAILED',
          message: `Bill amount (${input.totalAmount}) exceeds received PO value (${formatDecimal6(receivedValue)})`,
        });
      }
    }

    this.billUnique.add(uniqueKey);
    const bill: SupplierBillRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      supplierId: input.supplierId,
      purchaseOrderId: input.purchaseOrderId ?? null,
      goodsReceiptId: input.goodsReceiptId ?? null,
      billNumber: input.billNumber,
      currencyCode: input.currencyCode,
      totalAmount: formatDecimal6(parseDecimal6(input.totalAmount)),
      dueDate: input.dueDate,
      status: 'open',
    };
    this.bills.set(`${tenantId}:${bill.id}`, bill);
    return bill;
  }
}
