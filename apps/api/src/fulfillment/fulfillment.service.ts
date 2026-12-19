import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateFulfillmentRequest,
  FulfillmentStatus,
  UpdateFulfillmentStatusRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface FulfillmentRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly ecommerceOrderId: string;
  readonly warehouseUnitId: string;
  readonly carrier: string;
  trackingNumber: string | null;
  status: FulfillmentStatus;
  readonly items: CreateFulfillmentRequest['items'];
  readonly createdAt: string;
  updatedAt: string;
}

@Injectable()
export class FulfillmentService {
  private readonly fulfillments = new Map<string, FulfillmentRecord>();
  private readonly byOrderId = new Map<string, string>();
  private readonly processedCarrierEvents = new Set<string>();

  /**
   * Creates a fulfillment for an e-commerce order idempotently:
   * repeated calls for the same (tenantId, ecommerceOrderId) return the single existing record.
   */
  createFulfillment(tenantId: string, input: CreateFulfillmentRequest): FulfillmentRecord {
    const orderKey = `${tenantId}:${input.ecommerceOrderId}`;
    const existingId = this.byOrderId.get(orderKey);
    if (existingId) {
      const existing = this.fulfillments.get(`${tenantId}:${existingId}`);
      if (existing) {
        return existing;
      }
    }

    const now = new Date().toISOString();
    const record: FulfillmentRecord = {
      tenantId,
      id: generateUuidV7(),
      ecommerceOrderId: input.ecommerceOrderId,
      warehouseUnitId: input.warehouseUnitId,
      carrier: input.carrier,
      trackingNumber: input.trackingNumber ?? null,
      status: 'pending',
      items: input.items,
      createdAt: now,
      updatedAt: now,
    };
    this.fulfillments.set(`${tenantId}:${record.id}`, record);
    this.byOrderId.set(orderKey, record.id);
    return record;
  }

  updateStatus(
    tenantId: string,
    fulfillmentId: string,
    input: UpdateFulfillmentStatusRequest,
    externalEventId?: string,
  ): { deduped: boolean; fulfillment: FulfillmentRecord } {
    const record = this.fulfillments.get(`${tenantId}:${fulfillmentId}`);
    if (!record) {
      throw new NotFoundException(`Fulfillment "${fulfillmentId}" not found`);
    }
    if (externalEventId) {
      const eventKey = `${tenantId}:${fulfillmentId}:${externalEventId}`;
      if (this.processedCarrierEvents.has(eventKey)) {
        return { deduped: true, fulfillment: record };
      }
      this.processedCarrierEvents.add(eventKey);
    }

    record.status = input.status;
    if (input.trackingNumber !== undefined) {
      record.trackingNumber = input.trackingNumber;
    }
    record.updatedAt = new Date().toISOString();
    return { deduped: false, fulfillment: record };
  }

  listByOrder(tenantId: string, ecommerceOrderId: string): readonly FulfillmentRecord[] {
    return [...this.fulfillments.values()].filter(
      (f) => f.tenantId === tenantId && f.ecommerceOrderId === ecommerceOrderId,
    );
  }
}
