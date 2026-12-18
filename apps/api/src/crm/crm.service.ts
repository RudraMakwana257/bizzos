import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateCrmLeadRequest,
  CreateCrmPartyRequest,
  CreateCrmTicketRequest,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

export interface CrmPartyRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly partyType: 'person' | 'organization';
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly isCustomer: boolean;
  readonly isSupplier: boolean;
  readonly taxId: string | null;
}

export interface CrmLeadRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly partyId: string | null;
  readonly title: string;
  readonly source: string | null;
  readonly estimatedValue: string | null;
  readonly stage: 'new' | 'qualified' | 'proposal' | 'won' | 'lost';
}

export interface CrmTicketRecord {
  readonly tenantId: string;
  readonly id: string;
  readonly partyId: string;
  readonly subject: string;
  readonly priority: 'low' | 'medium' | 'high' | 'urgent';
  readonly description: string;
  readonly status: 'open' | 'in_progress' | 'resolved' | 'closed';
}

@Injectable()
export class CrmService {
  private readonly parties = new Map<string, CrmPartyRecord>();
  private readonly leads = new Map<string, CrmLeadRecord>();
  private readonly tickets = new Map<string, CrmTicketRecord>();

  createParty(tenantId: string, input: CreateCrmPartyRequest): CrmPartyRecord {
    const party: CrmPartyRecord = {
      tenantId,
      id: generateUuidV7(),
      partyType: input.partyType,
      name: input.name,
      email: input.email ?? null,
      phone: input.phone ?? null,
      isCustomer: input.isCustomer,
      isSupplier: input.isSupplier,
      taxId: input.taxId ?? null,
    };
    this.parties.set(`${tenantId}:${party.id}`, party);
    return party;
  }

  listParties(tenantId: string): readonly CrmPartyRecord[] {
    return [...this.parties.values()].filter((p) => p.tenantId === tenantId);
  }

  createLead(tenantId: string, input: CreateCrmLeadRequest): CrmLeadRecord {
    if (input.partyId && !this.parties.has(`${tenantId}:${input.partyId}`)) {
      throw new NotFoundException(`CRM party "${input.partyId}" not found in tenant`);
    }
    const lead: CrmLeadRecord = {
      tenantId,
      id: generateUuidV7(),
      partyId: input.partyId ?? null,
      title: input.title,
      source: input.source ?? null,
      estimatedValue: input.estimatedValue ?? null,
      stage: input.stage,
    };
    this.leads.set(`${tenantId}:${lead.id}`, lead);
    return lead;
  }

  createTicket(tenantId: string, input: CreateCrmTicketRequest): CrmTicketRecord {
    if (!this.parties.has(`${tenantId}:${input.partyId}`)) {
      throw new NotFoundException(`CRM party "${input.partyId}" not found in tenant`);
    }
    const ticket: CrmTicketRecord = {
      tenantId,
      id: generateUuidV7(),
      partyId: input.partyId,
      subject: input.subject,
      priority: input.priority,
      description: input.description,
      status: 'open',
    };
    this.tickets.set(`${tenantId}:${ticket.id}`, ticket);
    return ticket;
  }
}
