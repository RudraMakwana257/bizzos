import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CarrierShipmentStatus,
  CreateCarrierShipmentRequest,
  RecordCarrierTrackingEventRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface CarrierTrackingEventRecord {
  readonly id: string;
  readonly externalEventId: string;
  readonly carrierStatus: CarrierShipmentStatus;
  readonly location: string | null;
  readonly occurredAt: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface CarrierShipmentRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly fulfillmentId: string;
  readonly carrierCode: string;
  readonly serviceLevel: string;
  readonly trackingNumber: string;
  readonly weightKg: string | null;
  readonly shippingCost: string | null;
  readonly currencyCode: string | null;
  readonly idempotencyKey: string;
  carrierStatus: CarrierShipmentStatus;
  lastLocation: string | null;
  lastEventAt: string | null;
  readonly events: CarrierTrackingEventRecord[];
}

@Injectable()
export class LogisticsService {
  private readonly shipments = new Map<string, CarrierShipmentRecord>();
  private readonly shipmentIdem = new Map<string, CarrierShipmentRecord>();
  private readonly eventIdem = new Map<string, CarrierTrackingEventRecord>();

  createShipment(tenantId: string, input: CreateCarrierShipmentRequest): CarrierShipmentRecord {
    const idemKey = `${tenantId}:${input.idempotencyKey}`;
    const existing = this.shipmentIdem.get(idemKey);
    if (existing) {
      return existing;
    }

    for (const s of this.shipments.values()) {
      if (
        s.tenantId === tenantId &&
        s.carrierCode === input.carrierCode &&
        s.trackingNumber === input.trackingNumber
      ) {
        throw new ConflictException(
          `Tracking number "${input.trackingNumber}" already exists for carrier "${input.carrierCode}"`,
        );
      }
    }

    const shipment: CarrierShipmentRecord = {
      tenantId,
      id: generateUuidV7(),
      fulfillmentId: input.fulfillmentId,
      carrierCode: input.carrierCode,
      serviceLevel: input.serviceLevel,
      trackingNumber: input.trackingNumber,
      weightKg: input.weightKg ?? null,
      shippingCost: input.shippingCost ?? null,
      currencyCode: input.currencyCode ?? null,
      idempotencyKey: input.idempotencyKey,
      carrierStatus: 'label_created',
      lastLocation: null,
      lastEventAt: null,
      events: [],
    };
    this.shipments.set(`${tenantId}:${shipment.id}`, shipment);
    this.shipmentIdem.set(idemKey, shipment);
    return shipment;
  }

  getShipment(tenantId: string, shipmentId: string): CarrierShipmentRecord {
    const shipment = this.shipments.get(`${tenantId}:${shipmentId}`);
    if (!shipment) {
      throw new NotFoundException(`Carrier shipment ${shipmentId} not found`);
    }
    return shipment;
  }

  listShipments(tenantId: string, fulfillmentId?: string): CarrierShipmentRecord[] {
    return [...this.shipments.values()].filter(
      (s) => s.tenantId === tenantId && (!fulfillmentId || s.fulfillmentId === fulfillmentId),
    );
  }

  /**
   * Records an external carrier tracking event. Updates carrierStatus only and never
   * mutates authoritative fulfillment or inventory stock state.
   */
  recordTrackingEvent(
    tenantId: string,
    shipmentId: string,
    input: RecordCarrierTrackingEventRequest,
  ): { shipment: CarrierShipmentRecord; event: CarrierTrackingEventRecord } {
    const shipment = this.getShipment(tenantId, shipmentId);
    const eventKey = `${tenantId}:${shipment.id}:${input.externalEventId}`;
    const existing = this.eventIdem.get(eventKey);
    if (existing) {
      return { shipment, event: existing };
    }

    const event: CarrierTrackingEventRecord = {
      id: generateUuidV7(),
      externalEventId: input.externalEventId,
      carrierStatus: input.carrierStatus,
      location: input.location ?? null,
      occurredAt: input.occurredAt,
      payload: input.payload,
    };
    shipment.events.push(event);
    shipment.carrierStatus = input.carrierStatus;
    shipment.lastLocation = input.location ?? shipment.lastLocation;
    shipment.lastEventAt = input.occurredAt;
    this.eventIdem.set(eventKey, event);
    return { shipment, event };
  }
}
