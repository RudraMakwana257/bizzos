'use client';

import { useState, type SyntheticEvent } from 'react';
import {
  createLegalEntityRequestSchema,
  createOperationalUnitRequestSchema,
  createRoleRequestSchema,
  inviteMemberRequestSchema,
  type LegalEntity,
  type OperationalUnit,
  type OperationalUnitType,
  type RoleDefinition,
  type TenantMembership,
} from '@bizzos/contracts';
import { Banner, Button, Input, ModeGate, Select, Table } from '@bizzos/ui';
import {
  FIXTURE_LEGAL_ENTITIES,
  FIXTURE_MEMBERSHIPS,
  FIXTURE_OPERATIONAL_UNITS,
  FIXTURE_ROLES,
} from './fixtures';
import { useWorkspaceSession } from './workspace-session';

/**
 * Organization, legal entity, operational unit, and RBAC membership management UX.
 * Uses progressive disclosure across Essential, Professional, and Enterprise modes.
 */
export function OrgRoleManager() {
  const { activeTenant } = useWorkspaceSession();
  const tenantId = activeTenant?.tenantId ?? FIXTURE_LEGAL_ENTITIES[0]?.tenantId ?? '';

  const [entities, setEntities] = useState<readonly LegalEntity[]>(FIXTURE_LEGAL_ENTITIES);
  const [units, setUnits] = useState<readonly OperationalUnit[]>(FIXTURE_OPERATIONAL_UNITS);
  const [members, setMembers] = useState<readonly TenantMembership[]>(FIXTURE_MEMBERSHIPS);
  const [roles, setRoles] = useState<readonly RoleDefinition[]>(FIXTURE_ROLES);

  // Member invite form (Essential+)
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleKey, setInviteRoleKey] = useState('cashier');
  const [inviteError, setInviteError] = useState<string | undefined>(undefined);

  // Operational unit form (Professional+)
  const [unitName, setUnitName] = useState('');
  const [unitType, setUnitType] = useState<OperationalUnitType>('branch');
  const [unitError, setUnitError] = useState<string | undefined>(undefined);

  // Legal entity & custom role forms (Enterprise)
  const [entityName, setEntityName] = useState('');
  const [entityCountry, setEntityCountry] = useState('IN');
  const [entityCurrency, setEntityCurrency] = useState('INR');
  const [entityError, setEntityError] = useState<string | undefined>(undefined);

  const [roleKey, setRoleKey] = useState('');
  const [roleName, setRoleName] = useState('');
  const [rolePermissions, setRolePermissions] = useState('pos:sell, inventory:read');
  const [roleError, setRoleError] = useState<string | undefined>(undefined);

  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  function handleInviteSubmit(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = inviteMemberRequestSchema.safeParse({
      email: inviteEmail,
      roleKey: inviteRoleKey,
    });
    if (!parsed.success) {
      setInviteError(parsed.error.issues[0]?.message ?? 'Enter a valid email and role.');
      return;
    }
    setInviteError(undefined);
    const seq = String(members.length + 1).padStart(4, '0');
    const now = new Date().toISOString();
    setMembers((prev) => [
      ...prev,
      {
        tenantId,
        membershipId: `0193a8b2-4000-7000-8000-00000000${seq}`,
        userId: `0193a8b2-0000-7000-8000-00000000${seq}`,
        roleKey: parsed.data.roleKey,
        status: 'invited',
        policyVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    setInviteEmail('');
    setStatusNotice(`Invited ${parsed.data.email} as ${parsed.data.roleKey}.`);
  }

  function handleUnitSubmit(e: SyntheticEvent): void {
    e.preventDefault();
    const primaryEntityId = entities[0]?.id ?? '';
    const parsed = createOperationalUnitRequestSchema.safeParse({
      legalEntityId: primaryEntityId,
      name: unitName,
      unitType,
    });
    if (!parsed.success) {
      setUnitError(parsed.error.issues[0]?.message ?? 'Enter a valid operational unit name.');
      return;
    }
    setUnitError(undefined);
    const seq = String(units.length + 1).padStart(4, '0');
    setUnits((prev) => [
      ...prev,
      {
        tenantId,
        id: `0193a8b2-3000-7000-8000-00000000${seq}`,
        legalEntityId: parsed.data.legalEntityId,
        name: parsed.data.name,
        unitType: parsed.data.unitType,
        status: 'active',
        createdAt: new Date().toISOString(),
      },
    ]);
    setUnitName('');
    setStatusNotice(`Added ${parsed.data.unitType} "${parsed.data.name}".`);
  }

  function handleEntitySubmit(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = createLegalEntityRequestSchema.safeParse({
      name: entityName,
      countryCode: entityCountry.toUpperCase(),
      currencyCode: entityCurrency.toUpperCase(),
    });
    if (!parsed.success) {
      setEntityError(parsed.error.issues[0]?.message ?? 'Check legal entity fields.');
      return;
    }
    setEntityError(undefined);
    const seq = String(entities.length + 1).padStart(4, '0');
    const now = new Date().toISOString();
    setEntities((prev) => [
      ...prev,
      {
        tenantId,
        id: `0193a8b2-2000-7000-8000-00000000${seq}`,
        name: parsed.data.name,
        countryCode: parsed.data.countryCode,
        currencyCode: parsed.data.currencyCode,
        taxId: null,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    setEntityName('');
    setStatusNotice(`Created legal entity "${parsed.data.name}".`);
  }

  function handleRoleSubmit(e: SyntheticEvent): void {
    e.preventDefault();
    const permissions = rolePermissions
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const parsed = createRoleRequestSchema.safeParse({
      roleKey,
      name: roleName,
      permissions,
    });
    if (!parsed.success) {
      setRoleError(parsed.error.issues[0]?.message ?? 'Check role key, name, and permissions.');
      return;
    }
    setRoleError(undefined);
    const seq = String(roles.length + 1).padStart(4, '0');
    setRoles((prev) => [
      ...prev,
      {
        tenantId,
        roleId: `0193a8b2-5000-7000-8000-00000000${seq}`,
        roleKey: parsed.data.roleKey,
        name: parsed.data.name,
        isSystem: false,
        policyVersion: 1,
        permissions: parsed.data.permissions,
      },
    ]);
    setRoleKey('');
    setRoleName('');
    setStatusNotice(`Created role "${parsed.data.name}" (${parsed.data.roleKey}).`);
  }

  return (
    <div className="space-y-8" data-testid="org-role-manager">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Organization & Access
        </h1>
        <p className="text-sm text-slate-600">
          Manage team members, locations, legal entities, and role permissions for{' '}
          <span className="font-medium text-slate-900">
            {activeTenant?.name ?? 'your workspace'}
          </span>
          .
        </p>
      </header>

      {statusNotice ? (
        <Banner
          variant="success"
          title="Updated"
          description={statusNotice}
          onDismiss={() => {
            setStatusNotice(null);
          }}
        />
      ) : null}

      <section aria-labelledby="team-heading" className="space-y-4">
        <h2 id="team-heading" className="text-base font-semibold text-slate-900">
          Team members
        </h2>
        <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
          <Input
            id="invite-email"
            label="Work email"
            type="email"
            placeholder="teammate@company.com"
            value={inviteEmail}
            {...(inviteError ? { error: inviteError } : {})}
            onChange={(e) => {
              setInviteEmail(e.target.value);
            }}
            required
          />
          <Select
            id="invite-role"
            label="Assigned role"
            value={inviteRoleKey}
            options={roles.map((r) => ({ value: r.roleKey, label: `${r.name} (${r.roleKey})` }))}
            onChange={(e) => {
              setInviteRoleKey(e.target.value);
            }}
          />
          <Button type="submit" variant="primary" size="md">
            Send invite
          </Button>
        </form>

        <Table
          caption="Workspace members"
          rows={members}
          rowKey={(m) => m.membershipId}
          columns={[
            {
              key: 'user',
              header: 'Member ID',
              renderCell: (m) => <span className="font-mono text-xs">{m.userId}</span>,
            },
            { key: 'role', header: 'Role', renderCell: (m) => m.roleKey },
            { key: 'status', header: 'Status', renderCell: (m) => m.status },
          ]}
        />
      </section>

      <ModeGate minMode="professional">
        <section aria-labelledby="units-heading" className="space-y-4 border-t border-slate-200 pt-6">
          <h2 id="units-heading" className="text-base font-semibold text-slate-900">
            Branches, stores & warehouses
          </h2>
          <form onSubmit={handleUnitSubmit} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
            <Input
              id="unit-name"
              label="Unit name"
              placeholder="Surat Branch"
              value={unitName}
              {...(unitError ? { error: unitError } : {})}
              onChange={(e) => {
                setUnitName(e.target.value);
              }}
              required
            />
            <Select
              id="unit-type"
              label="Unit type"
              value={unitType}
              options={[
                { value: 'branch', label: 'Branch' },
                { value: 'store', label: 'Store' },
                { value: 'warehouse', label: 'Warehouse' },
                { value: 'department', label: 'Department' },
              ]}
              onChange={(e) => {
                setUnitType(e.target.value as OperationalUnitType);
              }}
            />
            <Button type="submit" variant="secondary" size="md">
              Add unit
            </Button>
          </form>

          <Table
            caption="Operational units"
            rows={units}
            rowKey={(u) => u.id}
            columns={[
              { key: 'name', header: 'Name', renderCell: (u) => u.name },
              { key: 'type', header: 'Type', renderCell: (u) => u.unitType },
              { key: 'status', header: 'Status', renderCell: (u) => u.status },
            ]}
          />
        </section>
      </ModeGate>

      <ModeGate minMode="enterprise">
        <section
          aria-labelledby="entities-heading"
          className="space-y-4 border-t border-slate-200 pt-6"
        >
          <h2 id="entities-heading" className="text-base font-semibold text-slate-900">
            Legal entities & custom roles
          </h2>
          <form onSubmit={handleEntitySubmit} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
            <Input
              id="entity-name"
              label="Legal entity name"
              placeholder="Acme Exports LLP"
              value={entityName}
              {...(entityError ? { error: entityError } : {})}
              onChange={(e) => {
                setEntityName(e.target.value);
              }}
              required
            />
            <Input
              id="entity-country"
              label="Country (ISO-2)"
              value={entityCountry}
              onChange={(e) => {
                setEntityCountry(e.target.value);
              }}
              required
            />
            <Input
              id="entity-currency"
              label="Currency (ISO-4217)"
              value={entityCurrency}
              onChange={(e) => {
                setEntityCurrency(e.target.value);
              }}
              required
            />
            <Button type="submit" variant="secondary" size="md">
              Add entity
            </Button>
          </form>

          <Table
            caption="Legal entities"
            rows={entities}
            rowKey={(ent) => ent.id}
            columns={[
              { key: 'name', header: 'Legal Entity', renderCell: (ent) => ent.name },
              { key: 'country', header: 'Country', renderCell: (ent) => ent.countryCode },
              { key: 'currency', header: 'Currency', renderCell: (ent) => ent.currencyCode },
            ]}
          />

          <form onSubmit={handleRoleSubmit} className="grid grid-cols-1 items-end gap-3 pt-4 sm:grid-cols-4">
            <Input
              id="role-key"
              label="Role key"
              placeholder="inventory_auditor"
              value={roleKey}
              {...(roleError ? { error: roleError } : {})}
              onChange={(e) => {
                setRoleKey(e.target.value);
              }}
              required
            />
            <Input
              id="role-name"
              label="Display name"
              placeholder="Inventory Auditor"
              value={roleName}
              onChange={(e) => {
                setRoleName(e.target.value);
              }}
              required
            />
            <Input
              id="role-permissions"
              label="Permissions (domain:action)"
              value={rolePermissions}
              onChange={(e) => {
                setRolePermissions(e.target.value);
              }}
              required
            />
            <Button type="submit" variant="secondary" size="md">
              Create role
            </Button>
          </form>
        </section>
      </ModeGate>
    </div>
  );
}
