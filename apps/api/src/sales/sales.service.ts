import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  CreateSalesOrderRequest,
  CreateSalesReturnRequest,
  FinalizeSalesOrderRequest,
  RecordManualPaymentRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { AccountingService } from '../accounting/accounting.service.js';
import { formatDecimal6, InventoryService, parseDecimal6 } from '../inventory/inventory.service.js';

const SCALE = 1_000_000n;

export interface SalesOrderItemRecord {
  readonly id: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly taxRatePercent: string;
  readonly taxAmount: string;
  readonly discountAmount: string;
  readonly lineTotal: string;
}

export interface SalesOrderRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly warehouseUnitId: string;
  readonly customerPartyId: string | null;
  readonly orderNumber: string;
  readonly channel: 'pos' | 'direct' | 'b2b';
  readonly currencyCode: string;
  readonly subtotalAmount: string;
  readonly taxAmount: string;
  readonly discountAmount: string;
  readonly totalAmount: string;
  status: 'draft' | 'finalized' | 'partially_returned' | 'returned' | 'canceled';
  version: number;
  finalizedAt: string | null;
  readonly items: SalesOrderItemRecord[];
}

export interface InvoiceRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly legalEntityId: string;
  readonly salesOrderId: string;
  readonly invoiceNumber: string;
  readonly currencyCode: string;
  readonly totalAmount: string;
  paidAmount: string;
  status: 'issued' | 'partially_paid' | 'paid' | 'voided';
  readonly issuedAt: string;
}

export interface ManualPaymentRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly invoiceId: string;
  readonly amount: string;
  readonly currencyCode: string;
  readonly method: 'cash' | 'bank_transfer' | 'cheque' | 'upi_manual';
  readonly reference: string | null;
  readonly idempotencyKey: string;
  readonly receivedAt: string;
}

export interface SalesReturnRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly salesOrderId: string;
  readonly invoiceId: string | null;
  readonly returnNumber: string;
  readonly reason: string;
  readonly totalRefundAmount: string;
}

export interface SalesAccountingConfig {
  readonly fiscalPeriodId: string;
  readonly cashAccountId: string;
  readonly revenueAccountId: string;
  readonly cogsAccountId: string;
  readonly inventoryAccountId: string;
}

@Injectable()
export class SalesService {
  private readonly orders = new Map<string, SalesOrderRecord>();
  private readonly invoices = new Map<string, InvoiceRecord>();
  private readonly payments = new Map<string, ManualPaymentRecord>();
  private readonly returns = new Map<string, SalesReturnRecord>();
  private readonly finalizeIdem = new Map<
    string,
    { order: SalesOrderRecord; invoice: InvoiceRecord; journalEntryId: string | null }
  >();
  private readonly returnIdem = new Map<string, SalesReturnRecord>();
  private readonly paymentIdem = new Map<string, ManualPaymentRecord>();
  private orderSeq = 0;
  private invoiceSeq = 0;
  private returnSeq = 0;

  constructor(
    private readonly inventory: InventoryService,
    private readonly accounting: AccountingService,
  ) {}

  createOrder(tenantId: string, input: CreateSalesOrderRequest): SalesOrderRecord {
    let subtotal = 0n;
    let totalTax = 0n;
    let totalDiscount = 0n;
    const divisor100 = 100n * SCALE;

    const items: SalesOrderItemRecord[] = input.lines.map((line) => {
      const qty = parseDecimal6(line.quantity);
      const price = parseDecimal6(line.unitPrice);
      const discount = parseDecimal6(line.discountAmount);
      const taxRate = parseDecimal6(line.taxRatePercent);

      const lineSubtotal = (qty * price + SCALE / 2n) / SCALE;
      const taxable = lineSubtotal > discount ? lineSubtotal - discount : 0n;
      const lineTax = (taxable * taxRate + divisor100 / 2n) / divisor100;
      const lineTotal = taxable + lineTax;

      subtotal += lineSubtotal;
      totalDiscount += discount;
      totalTax += lineTax;

      return {
        id: generateUuidV7(),
        productId: line.productId,
        variantId: line.variantId ?? null,
        quantity: formatDecimal6(qty),
        unitPrice: formatDecimal6(price),
        taxRatePercent: formatDecimal6(taxRate),
        taxAmount: formatDecimal6(lineTax),
        discountAmount: formatDecimal6(discount),
        lineTotal: formatDecimal6(lineTotal),
      };
    });

    this.orderSeq += 1;
    const order: SalesOrderRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      warehouseUnitId: input.warehouseUnitId,
      customerPartyId: input.customerPartyId ?? null,
      orderNumber: `SO-${String(this.orderSeq).padStart(6, '0')}`,
      channel: input.channel,
      currencyCode: input.currencyCode,
      subtotalAmount: formatDecimal6(subtotal),
      taxAmount: formatDecimal6(totalTax),
      discountAmount: formatDecimal6(totalDiscount),
      totalAmount: formatDecimal6(subtotal - totalDiscount + totalTax),
      status: 'draft',
      version: 1,
      finalizedAt: null,
      items,
    };
    this.orders.set(`${tenantId}:${order.id}`, order);
    return order;
  }

  /**
   * Atomically finalizes a sales order: checks optimistic version, decrements stock
   * in deterministic order (rolling back on failure per T-FND-004), creates invoice,
   * records optional payment, and posts balanced Dr Cash / Cr Revenue + Dr COGS / Cr Inventory.
   */
  async finalizeOrder(
    tenantId: string,
    orderId: string,
    input: FinalizeSalesOrderRequest,
    accountingConfig?: SalesAccountingConfig,
  ): Promise<{ order: SalesOrderRecord; invoice: InvoiceRecord; journalEntryId: string | null }> {
    const idemKey = `${tenantId}:${orderId}:${input.idempotencyKey}`;
    const existingResult = this.finalizeIdem.get(idemKey);
    if (existingResult) {
      return existingResult;
    }

    const order = this.orders.get(`${tenantId}:${orderId}`);
    if (!order) {
      throw new NotFoundException(`Sales order "${orderId}" not found`);
    }
    if (order.status !== 'draft') {
      throw new ConflictException({
        code: 'ORDER_ALREADY_FINALIZED',
        message: `Order "${orderId}" is already ${order.status}`,
      });
    }
    if (order.version !== input.expectedVersion) {
      throw new ConflictException({
        code: 'VERSION_CONFLICT',
        message: `Expected version ${String(input.expectedVersion)}, found ${String(order.version)}`,
      });
    }

    // Sort items deterministically before acquiring stock locks.
    const sortedItems = [...order.items].sort((a, b) =>
      `${a.productId}:${a.variantId ?? ''}`.localeCompare(`${b.productId}:${b.variantId ?? ''}`),
    );
    const decremented: Array<{ item: SalesOrderItemRecord; unitCost: string }> = [];

    try {
      for (const item of sortedItems) {
        const stock = this.inventory.getStockItem(
          tenantId,
          order.warehouseUnitId,
          item.productId,
          item.variantId,
        );
        await this.inventory.recordMovement(tenantId, {
          warehouseUnitId: order.warehouseUnitId,
          productId: item.productId,
          variantId: item.variantId,
          movementType: 'sale',
          quantityDelta: `-${item.quantity}`,
          unitCost: stock.avgUnitCost,
          sourceType: 'sales_order',
          sourceId: order.id,
          allowNegativeStock: false,
        });
        decremented.push({ item, unitCost: stock.avgUnitCost });
      }
    } catch (error) {
      // Compensate any stock decrements already applied in this finalization attempt.
      for (const prev of decremented) {
        await this.inventory.recordMovement(tenantId, {
          warehouseUnitId: order.warehouseUnitId,
          productId: prev.item.productId,
          variantId: prev.item.variantId,
          movementType: 'return_in',
          quantityDelta: prev.item.quantity,
          unitCost: prev.unitCost,
          sourceType: 'sales_order_rollback',
          sourceId: order.id,
          allowNegativeStock: true,
        });
      }
      throw error;
    }

    const now = new Date().toISOString();
    order.status = 'finalized';
    order.version += 1;
    order.finalizedAt = now;

    this.invoiceSeq += 1;
    const invoice: InvoiceRecord = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: order.legalEntityId,
      salesOrderId: order.id,
      invoiceNumber: `INV-${String(this.invoiceSeq).padStart(6, '0')}`,
      currencyCode: order.currencyCode,
      totalAmount: order.totalAmount,
      paidAmount: '0.000000',
      status: 'issued',
      issuedAt: now,
    };
    this.invoices.set(`${tenantId}:${invoice.id}`, invoice);

    const paid = parseDecimal6(input.paidAmount);
    if (paid > 0n) {
      this.recordManualPayment(tenantId, {
        invoiceId: invoice.id,
        amount: input.paidAmount,
        currencyCode: order.currencyCode,
        method: input.paymentMethod === 'manual_bank' ? 'bank_transfer' : 'cash',
        idempotencyKey: `pay:${input.idempotencyKey}`,
      });
    }

    let journalEntryId: string | null = null;
    if (accountingConfig) {
      let totalCogs = 0n;
      for (const d of decremented) {
        totalCogs +=
          (parseDecimal6(d.item.quantity) * parseDecimal6(d.unitCost) + SCALE / 2n) / SCALE;
      }

      const lines = [
        {
          accountId: accountingConfig.cashAccountId,
          debit: order.totalAmount,
          credit: '0',
          currencyCode: order.currencyCode,
          exchangeRate: '1',
        },
        {
          accountId: accountingConfig.revenueAccountId,
          debit: '0',
          credit: order.totalAmount,
          currencyCode: order.currencyCode,
          exchangeRate: '1',
        },
      ];
      if (totalCogs > 0n) {
        const cogsStr = formatDecimal6(totalCogs);
        lines.push(
          {
            accountId: accountingConfig.cogsAccountId,
            debit: cogsStr,
            credit: '0',
            currencyCode: order.currencyCode,
            exchangeRate: '1',
          },
          {
            accountId: accountingConfig.inventoryAccountId,
            debit: '0',
            credit: cogsStr,
            currencyCode: order.currencyCode,
            exchangeRate: '1',
          },
        );
      }

      const draft = this.accounting.createDraftJournalEntry(tenantId, {
        legalEntityId: order.legalEntityId,
        fiscalPeriodId: accountingConfig.fiscalPeriodId,
        entryDate: now.slice(0, 10),
        sourceType: 'sales_order',
        sourceId: order.id,
        postingKey: `sale:${order.id}`,
        memo: `POS sale ${order.orderNumber}`,
        lines,
      });
      const posted = this.accounting.postJournalEntry(tenantId, draft.id);
      journalEntryId = posted.id;
    }

    const result = { order, invoice, journalEntryId };
    this.finalizeIdem.set(idemKey, result);
    return result;
  }

  recordManualPayment(tenantId: string, input: RecordManualPaymentRequest): ManualPaymentRecord {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.paymentIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const invoice = this.invoices.get(`${tenantId}:${input.invoiceId}`);
    if (!invoice) {
      throw new NotFoundException(`Invoice "${input.invoiceId}" not found`);
    }

    const paid = parseDecimal6(invoice.paidAmount);
    const total = parseDecimal6(invoice.totalAmount);
    const amount = parseDecimal6(input.amount);
    if (paid + amount > total) {
      throw new UnprocessableEntityException({
        code: 'OVERPAYMENT',
        message: 'Payment amount exceeds remaining invoice balance',
      });
    }

    invoice.paidAmount = formatDecimal6(paid + amount);
    invoice.status = paid + amount === total ? 'paid' : 'partially_paid';

    const payment: ManualPaymentRecord = {
      tenantId,
      id: generateUuidV7(),
      invoiceId: invoice.id,
      amount: formatDecimal6(amount),
      currencyCode: input.currencyCode,
      method: input.method,
      reference: input.reference ?? null,
      idempotencyKey: input.idempotencyKey,
      receivedAt: new Date().toISOString(),
    };
    this.payments.set(`${tenantId}:${payment.id}`, payment);
    this.paymentIdem.set(idemKey, payment);
    return payment;
  }

  async recordReturn(tenantId: string, input: CreateSalesReturnRequest): Promise<SalesReturnRecord> {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.returnIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const order = this.orders.get(`${tenantId}:${input.salesOrderId}`);
    if (!order || order.status === 'draft' || order.status === 'canceled') {
      throw new NotFoundException(`Finalized sales order "${input.salesOrderId}" not found`);
    }

    let refundTotal = 0n;
    for (const retItem of input.items) {
      const orderItem = order.items.find((i) => i.id === retItem.orderItemId);
      if (!orderItem) {
        throw new NotFoundException(`Order item "${retItem.orderItemId}" not found`);
      }
      const retQty = parseDecimal6(retItem.quantity);
      const origQty = parseDecimal6(orderItem.quantity);
      if (retQty > origQty) {
        throw new UnprocessableEntityException({
          code: 'OVER_RETURN',
          message: 'Return quantity exceeds sold quantity',
        });
      }

      const unitPrice = parseDecimal6(orderItem.unitPrice);
      refundTotal += (retQty * unitPrice + SCALE / 2n) / SCALE;

      const stock = this.inventory.getStockItem(
        tenantId,
        order.warehouseUnitId,
        orderItem.productId,
        orderItem.variantId,
      );
      await this.inventory.recordMovement(tenantId, {
        warehouseUnitId: order.warehouseUnitId,
        productId: orderItem.productId,
        variantId: orderItem.variantId,
        movementType: 'return_in',
        quantityDelta: formatDecimal6(retQty),
        unitCost: stock.avgUnitCost,
        sourceType: 'sales_return',
        sourceId: order.id,
        reason: input.reason,
        allowNegativeStock: false,
      });
    }

    order.status = 'returned';
    this.returnSeq += 1;
    const record: SalesReturnRecord = {
      tenantId,
      id: generateUuidV7(),
      salesOrderId: order.id,
      invoiceId: input.invoiceId ?? null,
      returnNumber: `RET-${String(this.returnSeq).padStart(6, '0')}`,
      reason: input.reason,
      totalRefundAmount: formatDecimal6(refundTotal),
    };
    this.returns.set(`${tenantId}:${record.id}`, record);
    this.returnIdem.set(idemKey, record);
    return record;
  }

  getInvoice(tenantId: string, invoiceId: string): InvoiceRecord {
    const inv = this.invoices.get(`${tenantId}:${invoiceId}`);
    if (!inv) {
      throw new NotFoundException(`Invoice "${invoiceId}" not found`);
    }
    return inv;
  }
}
