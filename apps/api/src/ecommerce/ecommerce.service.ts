import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import type {
  AddToCartRequest,
  CreateEcommerceCheckoutRequest,
  CustomerPortalAuthRequest,
  ShippingAddress,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { CatalogService } from '../catalog/catalog.service.js';
import { FulfillmentService, type FulfillmentRecord } from '../fulfillment/fulfillment.service.js';
import { formatDecimal6, InventoryService, parseDecimal6 } from '../inventory/inventory.service.js';
import { PaymentsService } from '../payments/payments.service.js';

const SCALE = 1_000_000n;

export interface CartItemRecord {
  readonly productId: string;
  readonly variantId: string | null;
  quantity: string;
}

export interface EcommerceCartRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly websiteId: string;
  readonly currencyCode: string;
  readonly items: CartItemRecord[];
  status: 'active' | 'checked_out' | 'abandoned';
}

export interface EcommerceOrderLineSnapshot {
  readonly productId: string;
  readonly variantId: string | null;
  readonly sku: string;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly lineTotal: string;
}

export interface EcommerceOrderRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly websiteId: string;
  readonly cartId: string;
  readonly legalEntityId: string;
  readonly warehouseUnitId: string;
  readonly orderNumber: string;
  readonly customerEmail: string;
  readonly shippingAddress: ShippingAddress;
  readonly currencyCode: string;
  readonly subtotalAmount: string;
  readonly taxAmount: string;
  readonly totalAmount: string;
  readonly lines: readonly EcommerceOrderLineSnapshot[];
  status: 'pending_payment' | 'paid' | 'fulfilling' | 'fulfilled' | 'canceled' | 'refunded';
  readonly idempotencyKey: string;
  readonly createdAt: string;
}

interface PortalSessionRecord {
  readonly tokenHash: string;
  readonly tenantId: string;
  readonly websiteId: string;
  readonly customerEmail: string;
  readonly expiresAt: Date;
}

@Injectable()
export class EcommerceService implements OnModuleInit {
  private readonly carts = new Map<string, EcommerceCartRecord>();
  private readonly orders = new Map<string, EcommerceOrderRecord>();
  private readonly orderIdem = new Map<string, EcommerceOrderRecord>();
  private readonly portalSessions = new Map<string, PortalSessionRecord>();
  private orderSeq = 0;

  constructor(
    private readonly catalog: CatalogService,
    private readonly inventory: InventoryService,
    private readonly payments: PaymentsService,
    private readonly fulfillment: FulfillmentService,
  ) {}

  onModuleInit(): void {
    this.payments.registerCaptureListener({
      onPaymentCaptured: (tenantId, ecommerceOrderId) => {
        this.markOrderPaidAndCreateFulfillment(tenantId, ecommerceOrderId);
        return Promise.resolve();
      },
    });
  }

  addToCart(tenantId: string, input: AddToCartRequest): EcommerceCartRecord {
    let cart: EcommerceCartRecord | undefined;
    if (input.cartId) {
      cart = this.carts.get(`${tenantId}:${input.cartId}`);
      if (!cart || cart.status !== 'active') {
        throw new NotFoundException(`Active cart "${input.cartId}" not found`);
      }
    } else {
      cart = {
        tenantId,
        id: generateUuidV7(),
        websiteId: input.websiteId,
        currencyCode: input.currencyCode,
        items: [],
        status: 'active',
      };
      this.carts.set(`${tenantId}:${cart.id}`, cart);
    }

    const existingItem = cart.items.find(
      (i) => i.productId === input.productId && i.variantId === (input.variantId ?? null),
    );
    if (existingItem) {
      existingItem.quantity = formatDecimal6(
        parseDecimal6(existingItem.quantity) + parseDecimal6(input.quantity),
      );
    } else {
      cart.items.push({
        productId: input.productId,
        variantId: input.variantId ?? null,
        quantity: formatDecimal6(parseDecimal6(input.quantity)),
      });
    }
    return cart;
  }

  /**
   * Checks out a cart with authoritative server-side price recomputation from CatalogService
   * and atomic stock reservations in InventoryService (never trusts client-supplied prices).
   */
  async checkout(
    tenantId: string,
    input: CreateEcommerceCheckoutRequest,
  ): Promise<EcommerceOrderRecord> {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.orderIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    const cart = this.carts.get(`${tenantId}:${input.cartId}`);
    if (!cart || cart.websiteId !== input.websiteId || cart.status !== 'active') {
      throw new NotFoundException(`Active cart "${input.cartId}" not found for website`);
    }
    if (cart.items.length === 0) {
      throw new ConflictException({
        code: 'EMPTY_CART',
        message: 'Cannot checkout an empty cart',
      });
    }

    let subtotal = 0n;
    const lines: EcommerceOrderLineSnapshot[] = [];
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    for (const item of cart.items) {
      const snap = this.catalog.getPriceSnapshot(tenantId, item.productId);
      const unitPrice = parseDecimal6(snap.price);
      const qty = parseDecimal6(item.quantity);
      const lineTotal = (qty * unitPrice + SCALE / 2n) / SCALE;
      subtotal += lineTotal;

      lines.push({
        productId: item.productId,
        variantId: item.variantId,
        sku: snap.sku,
        quantity: item.quantity,
        unitPrice: formatDecimal6(unitPrice),
        lineTotal: formatDecimal6(lineTotal),
      });
    }

    this.orderSeq += 1;
    const orderId = generateUuidV7();
    for (const item of cart.items) {
      await this.inventory.createReservation(tenantId, {
        warehouseUnitId: input.warehouseUnitId,
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        sourceType: 'ecommerce_order',
        sourceId: orderId,
        expiresAt,
      });
    }

    cart.status = 'checked_out';
    const order: EcommerceOrderRecord = {
      tenantId,
      id: orderId,
      websiteId: input.websiteId,
      cartId: cart.id,
      legalEntityId: input.legalEntityId,
      warehouseUnitId: input.warehouseUnitId,
      orderNumber: `WEB-${String(this.orderSeq).padStart(6, '0')}`,
      customerEmail: input.customerEmail.toLowerCase(),
      shippingAddress: input.shippingAddress,
      currencyCode: input.currencyCode,
      subtotalAmount: formatDecimal6(subtotal),
      taxAmount: '0.000000',
      totalAmount: formatDecimal6(subtotal),
      lines,
      status: 'pending_payment',
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
    };
    this.orders.set(`${tenantId}:${order.id}`, order);
    this.orderIdem.set(idemKey, order);
    return order;
  }

  private markOrderPaidAndCreateFulfillment(tenantId: string, ecommerceOrderId: string): void {
    const order = this.orders.get(`${tenantId}:${ecommerceOrderId}`);
    if (!order) {
      return;
    }
    order.status = 'paid';
    this.fulfillment.createFulfillment(tenantId, {
      ecommerceOrderId: order.id,
      warehouseUnitId: order.warehouseUnitId,
      carrier: 'standard_carrier',
      items: order.lines.map((l) => ({
        productId: l.productId,
        variantId: l.variantId,
        quantity: l.quantity,
      })),
    });
  }

  /**
   * Issues a customer-scoped portal token for MOD-026 (cannot access workspace APIs or other customers).
   */
  issuePortalToken(
    tenantId: string,
    input: CustomerPortalAuthRequest,
  ): { portalToken: string; expiresAt: string } {
    const email = input.customerEmail.toLowerCase();
    const matched = [...this.orders.values()].find(
      (o) =>
        o.tenantId === tenantId &&
        o.websiteId === input.websiteId &&
        o.customerEmail === email &&
        o.orderNumber === input.orderNumber,
    );
    if (!matched) {
      throw new NotFoundException('Order not found for provided email and order number');
    }

    const portalToken = randomBytes(24).toString('base64url');
    const tokenHash = createHash('sha256').update(portalToken, 'utf8').digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    this.portalSessions.set(tokenHash, {
      tokenHash,
      tenantId,
      websiteId: input.websiteId,
      customerEmail: email,
      expiresAt,
    });
    return { portalToken, expiresAt: expiresAt.toISOString() };
  }

  getPortalOrder(
    portalToken: string,
    orderId: string,
  ): { order: EcommerceOrderRecord; shipments: readonly FulfillmentRecord[] } {
    const tokenHash = createHash('sha256').update(portalToken, 'utf8').digest('hex');
    const session = this.portalSessions.get(tokenHash);
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      throw new ForbiddenException({
        code: 'PORTAL_UNAUTHENTICATED',
        message: 'Customer portal token is invalid or expired',
      });
    }

    const order = this.orders.get(`${session.tenantId}:${orderId}`);
    if (
      !order ||
      order.websiteId !== session.websiteId ||
      order.customerEmail !== session.customerEmail
    ) {
      throw new ForbiddenException({
        code: 'PORTAL_SCOPE_DENIED',
        message: 'Order does not belong to this customer portal session',
      });
    }

    return {
      order,
      shipments: this.fulfillment.listByOrder(session.tenantId, order.id),
    };
  }
}
