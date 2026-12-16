import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateLegalEntityRequest,
  CreateOperationalUnitRequest,
  LegalEntity,
  OperationalUnit,
  OrgClosureEntry,
  OrgEdge,
  OrgRelationshipType,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';

@Injectable()
export class OrgService {
  private readonly entities = new Map<string, LegalEntity>();
  private readonly units = new Map<string, OperationalUnit>();
  private readonly edges: OrgEdge[] = [];
  private readonly closure: OrgClosureEntry[] = [];

  createLegalEntity(tenantId: string, input: CreateLegalEntityRequest): LegalEntity {
    const now = new Date().toISOString();
    const entity: LegalEntity = {
      tenantId,
      id: generateUuidV7(),
      name: input.name,
      countryCode: input.countryCode,
      currencyCode: input.currencyCode,
      taxId: input.taxId ?? null,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    this.entities.set(`${tenantId}:${entity.id}`, entity);
    return entity;
  }

  createOperationalUnit(tenantId: string, input: CreateOperationalUnitRequest): OperationalUnit {
    const entity = this.entities.get(`${tenantId}:${input.legalEntityId}`);
    if (!entity) {
      throw new NotFoundException(
        `Legal entity "${input.legalEntityId}" not found in tenant "${tenantId}"`,
      );
    }

    const unit: OperationalUnit = {
      tenantId,
      id: generateUuidV7(),
      legalEntityId: input.legalEntityId,
      name: input.name,
      unitType: input.unitType,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    this.units.set(`${tenantId}:${unit.id}`, unit);

    // Seed self-closure (depth 0) for every supported relationship type.
    for (const rel of ['ownership', 'operational', 'reporting'] as const) {
      this.closure.push({
        tenantId,
        ancestorUnitId: unit.id,
        descendantUnitId: unit.id,
        depth: 0,
        relationshipType: rel,
      });
    }

    if (input.parentUnitId) {
      this.addOrgEdge(
        tenantId,
        input.parentUnitId,
        unit.id,
        input.relationshipType ?? 'operational',
      );
    }

    return unit;
  }

  /**
   * Adds a directed organizational edge and updates transitive closure,
   * rejecting self-loops and cycles (including indirect cycles).
   */
  addOrgEdge(
    tenantId: string,
    parentUnitId: string,
    childUnitId: string,
    relationshipType: OrgRelationshipType,
  ): OrgEdge {
    if (parentUnitId === childUnitId) {
      throw new ConflictException({
        code: 'CYCLE_DETECTED',
        message: 'Self-referential org hierarchy edge is forbidden',
      });
    }

    const parent = this.units.get(`${tenantId}:${parentUnitId}`);
    const child = this.units.get(`${tenantId}:${childUnitId}`);
    if (!parent || !child) {
      throw new NotFoundException('Parent or child operational unit not found in tenant');
    }

    // Acyclicity check: if child is already an ancestor of parent, adding parent -> child creates a cycle.
    const wouldCycle = this.closure.some(
      (c) =>
        c.tenantId === tenantId &&
        c.relationshipType === relationshipType &&
        c.ancestorUnitId === childUnitId &&
        c.descendantUnitId === parentUnitId,
    );
    if (wouldCycle) {
      throw new ConflictException({
        code: 'CYCLE_DETECTED',
        message: `Adding edge ${parentUnitId} -> ${childUnitId} would create a cycle`,
      });
    }

    const duplicate = this.edges.find(
      (e) =>
        e.tenantId === tenantId &&
        e.parentUnitId === parentUnitId &&
        e.childUnitId === childUnitId &&
        e.relationshipType === relationshipType,
    );
    if (duplicate) {
      return duplicate;
    }

    const edge: OrgEdge = {
      tenantId,
      parentUnitId,
      childUnitId,
      relationshipType,
      validFrom: new Date().toISOString(),
      validTo: null,
    };
    this.edges.push(edge);

    // Compute transitive closure: all ancestors of parent x all descendants of child.
    const ancestors = this.closure.filter(
      (c) =>
        c.tenantId === tenantId &&
        c.relationshipType === relationshipType &&
        c.descendantUnitId === parentUnitId,
    );
    const descendants = this.closure.filter(
      (c) =>
        c.tenantId === tenantId &&
        c.relationshipType === relationshipType &&
        c.ancestorUnitId === childUnitId,
    );

    for (const a of ancestors) {
      for (const d of descendants) {
        const depth = a.depth + 1 + d.depth;
        const exists = this.closure.some(
          (c) =>
            c.tenantId === tenantId &&
            c.relationshipType === relationshipType &&
            c.ancestorUnitId === a.ancestorUnitId &&
            c.descendantUnitId === d.descendantUnitId,
        );
        if (!exists) {
          this.closure.push({
            tenantId,
            ancestorUnitId: a.ancestorUnitId,
            descendantUnitId: d.descendantUnitId,
            depth,
            relationshipType,
          });
        }
      }
    }

    return edge;
  }

  getDescendants(
    tenantId: string,
    ancestorUnitId: string,
    relationshipType: OrgRelationshipType = 'operational',
  ): readonly OrgClosureEntry[] {
    return this.closure
      .filter(
        (c) =>
          c.tenantId === tenantId &&
          c.ancestorUnitId === ancestorUnitId &&
          c.relationshipType === relationshipType,
      )
      .sort((a, b) => a.depth - b.depth);
  }
}
