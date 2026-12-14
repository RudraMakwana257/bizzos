import { describe, expect, it } from 'vitest';
import { type PolicyTuple, evaluatePolicy } from '../src/index.js';

function createValidTuple(): PolicyTuple {
  return {
    principal: { id: 'user-1', authenticated: true, type: 'user' },
    audience: { expected: 'api', actual: 'api' },
    tenant: { id: 'tenant-1', active: true },
    membership: { tenantId: 'tenant-1', status: 'active' },
    placement: { expectedCellId: 'cell-1', actualCellId: 'cell-1', fenced: false },
    permission: { required: 'journal:post', granted: ['journal:read', 'journal:post'] },
    resourceScope: {
      tenantId: 'tenant-1',
      orgUnitId: 'branch-a',
      allowedOrgUnitIds: ['branch-a', 'branch-b'],
    },
    context: { constraintsSatisfied: true },
    entitlement: {
      active: true,
      requiredFeature: 'accounting',
      enabledFeatures: ['accounting', 'pos'],
    },
    policyVersion: { expected: 3, actual: 3 },
    approval: {
      required: true,
      status: 'approved',
      requestedByPrincipalId: 'user-1',
      approvedByPrincipalId: 'user-2',
    },
  };
}

describe('@bizzos/permissions', () => {
  it('allows access when every policy tuple check passes', () => {
    const decision = evaluatePolicy(createValidTuple());
    expect(decision).toEqual({ allowed: true, policyVersion: 3 });
  });

  it('denies by default when tuple attributes are missing or inactive', () => {
    expect(evaluatePolicy({})).toMatchObject({
      allowed: false,
      step: 'identity',
      reasonCode: 'UNAUTHENTICATED',
    });

    const revokedMembership = createValidTuple();
    revokedMembership.membership.status = 'revoked';
    expect(evaluatePolicy(revokedMembership)).toMatchObject({
      allowed: false,
      step: 'tenant_membership',
      reasonCode: 'MEMBERSHIP_INACTIVE',
    });

    const fencedPlacement = createValidTuple();
    fencedPlacement.placement.fenced = true;
    expect(evaluatePolicy(fencedPlacement)).toMatchObject({
      allowed: false,
      step: 'placement',
      reasonCode: 'PLACEMENT_MISMATCH_OR_FENCED',
    });

    const stalePolicy = createValidTuple();
    stalePolicy.policyVersion.actual = 2;
    expect(evaluatePolicy(stalePolicy)).toMatchObject({
      allowed: false,
      step: 'permission',
      reasonCode: 'STALE_POLICY_VERSION',
    });

    const wrongScope = createValidTuple();
    wrongScope.resourceScope.orgUnitId = 'branch-c';
    expect(evaluatePolicy(wrongScope)).toMatchObject({
      allowed: false,
      step: 'scope',
      reasonCode: 'SCOPE_VIOLATION',
    });

    const inactiveEntitlement = createValidTuple();
    inactiveEntitlement.entitlement.active = false;
    expect(evaluatePolicy(inactiveEntitlement)).toMatchObject({
      allowed: false,
      step: 'entitlement',
      reasonCode: 'ENTITLEMENT_INACTIVE_OR_MISSING',
    });
  });

  it('rejects self-approval via separation-of-duties guard and unapproved actions', () => {
    const selfApproved = createValidTuple();
    selfApproved.approval.approvedByPrincipalId = 'user-1';
    expect(evaluatePolicy(selfApproved)).toMatchObject({
      allowed: false,
      step: 'approval',
      reasonCode: 'SOD_SELF_APPROVAL_FORBIDDEN',
    });

    const pendingApproval = createValidTuple();
    pendingApproval.approval.status = 'pending';
    expect(evaluatePolicy(pendingApproval)).toMatchObject({
      allowed: false,
      step: 'approval',
      reasonCode: 'APPROVAL_REQUIRED',
    });
  });
});
