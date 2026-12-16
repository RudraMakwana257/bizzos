import { describe, expect, it } from 'vitest';
import { type PolicyTuple, evaluatePolicy, recheckExecutionAuthority } from '../src/index.js';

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

  it('enforces step-up authentication and execution-time revocation (T-FND-008, T-FND-012)', () => {
    const now = new Date('2026-12-16T12:00:00.000Z');
    const expiredStepUp = createValidTuple();
    expiredStepUp.stepUp = {
      required: true,
      verifiedUntil: new Date('2026-12-16T11:59:59.000Z'),
      now,
    };
    expect(evaluatePolicy(expiredStepUp)).toMatchObject({
      allowed: false,
      step: 'step_up',
      reasonCode: 'STEP_UP_REQUIRED',
    });

    const validStepUp = createValidTuple();
    validStepUp.stepUp = {
      required: true,
      verifiedUntil: new Date('2026-12-16T12:05:00.000Z'),
      now,
    };
    expect(evaluatePolicy(validStepUp)).toEqual({ allowed: true, policyVersion: 3 });

    // T-FND-008: queued job fails execution recheck when policyVersion bumps
    expect(
      recheckExecutionAuthority({
        sessionActive: true,
        membershipStatus: 'active',
        expectedPolicyVersion: 3,
        actualPolicyVersion: 4,
        requiredPermission: 'payroll:approve',
        grantedPermissions: ['payroll:approve'],
      }),
    ).toMatchObject({ allowed: false, reasonCode: 'STALE_POLICY_VERSION' });

    // T-FND-012: export download fails execution recheck when membership is revoked
    expect(
      recheckExecutionAuthority({
        sessionActive: true,
        membershipStatus: 'revoked',
        expectedPolicyVersion: 3,
        actualPolicyVersion: 3,
        requiredPermission: 'exports:download',
        grantedPermissions: ['exports:download'],
      }),
    ).toMatchObject({ allowed: false, reasonCode: 'MEMBERSHIP_INACTIVE' });

    // Valid active authority passes
    expect(
      recheckExecutionAuthority({
        sessionActive: true,
        membershipStatus: 'active',
        expectedPolicyVersion: 3,
        actualPolicyVersion: 3,
        requiredPermission: 'exports:download',
        grantedPermissions: ['exports:download'],
        stepUpRequired: true,
        stepUpUntil: new Date('2026-12-16T12:05:00.000Z'),
        now,
      }),
    ).toEqual({ allowed: true, policyVersion: 3 });
  });
});
