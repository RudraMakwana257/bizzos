export type PolicyEvaluationStep =
  | 'identity'
  | 'audience'
  | 'tenant_membership'
  | 'placement'
  | 'permission'
  | 'scope'
  | 'contextual_constraints'
  | 'entitlement'
  | 'approval'
  | 'step_up';

export type PolicyDenyReason =
  | 'UNAUTHENTICATED'
  | 'AUDIENCE_MISMATCH'
  | 'TENANT_INACTIVE_OR_MISSING'
  | 'MEMBERSHIP_INACTIVE'
  | 'PLACEMENT_MISMATCH_OR_FENCED'
  | 'STALE_POLICY_VERSION'
  | 'PERMISSION_DENIED'
  | 'SCOPE_VIOLATION'
  | 'CONTEXT_CONSTRAINT_FAILED'
  | 'ENTITLEMENT_INACTIVE_OR_MISSING'
  | 'APPROVAL_REQUIRED'
  | 'SOD_SELF_APPROVAL_FORBIDDEN'
  | 'STEP_UP_REQUIRED';

export interface PolicyTuple {
  principal: {
    id: string;
    authenticated: boolean;
    type: 'user' | 'service' | 'support' | 'ai';
  };
  audience: {
    expected: string;
    actual: string;
  };
  tenant: {
    id: string;
    active: boolean;
  };
  membership: {
    tenantId: string;
    status: 'active' | 'invited' | 'suspended' | 'revoked';
  };
  placement: {
    expectedCellId: string;
    actualCellId: string;
    fenced?: boolean;
  };
  permission: {
    required: string;
    granted: readonly string[];
  };
  resourceScope: {
    tenantId: string;
    orgUnitId?: string;
    allowedOrgUnitIds?: readonly string[];
  };
  context: {
    constraintsSatisfied: boolean;
    reason?: string;
  };
  entitlement: {
    active: boolean;
    requiredFeature?: string;
    enabledFeatures: readonly string[];
  };
  policyVersion: {
    expected: number;
    actual: number;
  };
  approval: {
    required: boolean;
    status?: 'pending' | 'approved' | 'rejected';
    requestedByPrincipalId?: string;
    approvedByPrincipalId?: string;
  };
  stepUp?: {
    required: boolean;
    verifiedUntil: Date | null;
    now?: Date;
  };
}

export type PolicyDecision =
  | {
      readonly allowed: true;
      readonly policyVersion: number;
    }
  | {
      readonly allowed: false;
      readonly step: PolicyEvaluationStep;
      readonly reasonCode: PolicyDenyReason;
      readonly message: string;
    };

function deny(
  step: PolicyEvaluationStep,
  reasonCode: PolicyDenyReason,
  message: string,
): PolicyDecision {
  return { allowed: false, step, reasonCode, message };
}

/**
 * Deny-by-default policy evaluation following the §22.2 decision order:
 * identity -> audience -> tenant membership -> placement -> permission ->
 * scope -> contextual constraints -> entitlement -> approval (with SoD guard).
 */
export function evaluatePolicy(tuple: Partial<PolicyTuple>): PolicyDecision {
  // 1. Identity
  const principal = tuple.principal;
  if (!principal || !principal.authenticated || principal.id.trim().length === 0) {
    return deny('identity', 'UNAUTHENTICATED', 'Authenticated principal is required');
  }

  // 2. Audience
  const audience = tuple.audience;
  if (
    !audience ||
    audience.expected.trim().length === 0 ||
    audience.actual !== audience.expected
  ) {
    return deny('audience', 'AUDIENCE_MISMATCH', 'Token audience does not match target surface');
  }

  // 3. Tenant & membership
  const tenant = tuple.tenant;
  const membership = tuple.membership;
  if (!tenant || tenant.id.trim().length === 0 || !tenant.active) {
    return deny('tenant_membership', 'TENANT_INACTIVE_OR_MISSING', 'Active tenant is required');
  }
  if (!membership || membership.tenantId !== tenant.id || membership.status !== 'active') {
    return deny('tenant_membership', 'MEMBERSHIP_INACTIVE', 'Active tenant membership is required');
  }

  // 4. Placement
  const placement = tuple.placement;
  if (
    !placement ||
    placement.fenced === true ||
    placement.expectedCellId.trim().length === 0 ||
    placement.actualCellId !== placement.expectedCellId
  ) {
    return deny(
      'placement',
      'PLACEMENT_MISMATCH_OR_FENCED',
      'Placement cell mismatch or tenant is fenced',
    );
  }

  // 5. Policy version & permission
  const policyVersion = tuple.policyVersion;
  if (!policyVersion || policyVersion.actual !== policyVersion.expected) {
    return deny('permission', 'STALE_POLICY_VERSION', 'Policy version is missing or stale');
  }
  const permission = tuple.permission;
  if (
    !permission ||
    permission.required.trim().length === 0 ||
    !permission.granted.includes(permission.required)
  ) {
    return deny('permission', 'PERMISSION_DENIED', 'Required permission is not granted');
  }

  // 6. Resource scope
  const scope = tuple.resourceScope;
  if (!scope || scope.tenantId !== tenant.id) {
    return deny('scope', 'SCOPE_VIOLATION', 'Resource scope does not match tenant');
  }
  if (
    scope.orgUnitId !== undefined &&
    (!scope.allowedOrgUnitIds || !scope.allowedOrgUnitIds.includes(scope.orgUnitId))
  ) {
    return deny('scope', 'SCOPE_VIOLATION', 'Principal is not scoped to target organization unit');
  }

  // 7. Contextual constraints
  const context = tuple.context;
  if (!context || !context.constraintsSatisfied) {
    return deny(
      'contextual_constraints',
      'CONTEXT_CONSTRAINT_FAILED',
      context?.reason ?? 'Contextual constraints are not satisfied',
    );
  }

  // 8. Entitlement
  const entitlement = tuple.entitlement;
  if (!entitlement || !entitlement.active) {
    return deny('entitlement', 'ENTITLEMENT_INACTIVE_OR_MISSING', 'Active entitlement is required');
  }
  if (
    entitlement.requiredFeature !== undefined &&
    !entitlement.enabledFeatures.includes(entitlement.requiredFeature)
  ) {
    return deny(
      'entitlement',
      'ENTITLEMENT_INACTIVE_OR_MISSING',
      `Required feature "${entitlement.requiredFeature}" is not enabled`,
    );
  }

  // 9. Approval & separation-of-duties guard
  const approval = tuple.approval;
  if (!approval) {
    return deny('approval', 'APPROVAL_REQUIRED', 'Approval state must be explicitly provided');
  }
  if (approval.required) {
    if (
      approval.requestedByPrincipalId !== undefined &&
      approval.approvedByPrincipalId !== undefined &&
      approval.requestedByPrincipalId === approval.approvedByPrincipalId
    ) {
      return deny(
        'approval',
        'SOD_SELF_APPROVAL_FORBIDDEN',
        'Separation of duties forbids self-approval',
      );
    }
    if (
      approval.status !== 'approved' ||
      approval.approvedByPrincipalId === undefined ||
      approval.approvedByPrincipalId.trim().length === 0
    ) {
      return deny('approval', 'APPROVAL_REQUIRED', 'Action requires valid independent approval');
    }
  }

  // 10. Optional step-up authentication check for sensitive operations
  const stepUp = tuple.stepUp;
  if (stepUp?.required) {
    const now = stepUp.now ?? new Date();
    if (!stepUp.verifiedUntil || stepUp.verifiedUntil.getTime() <= now.getTime()) {
      return deny('step_up', 'STEP_UP_REQUIRED', 'Fresh step-up authentication is required');
    }
  }

  return {
    allowed: true,
    policyVersion: policyVersion.actual,
  };
}

export interface ExecutionRecheckInput {
  sessionActive: boolean;
  membershipStatus: 'active' | 'invited' | 'suspended' | 'revoked';
  expectedPolicyVersion: number;
  actualPolicyVersion: number;
  requiredPermission?: string;
  grantedPermissions?: readonly string[];
  stepUpRequired?: boolean;
  stepUpUntil?: Date | null;
  now?: Date;
}

/**
 * Re-evaluates authority at execution time for queued jobs, exports, and sensitive APIs
 * (T-FND-008, T-FND-012) so revoked memberships or stale policy versions fail closed.
 */
export function recheckExecutionAuthority(input: ExecutionRecheckInput): PolicyDecision {
  if (!input.sessionActive) {
    return deny('identity', 'UNAUTHENTICATED', 'Session is missing, expired, or revoked');
  }
  if (input.membershipStatus !== 'active') {
    return deny('tenant_membership', 'MEMBERSHIP_INACTIVE', 'Membership is no longer active');
  }
  if (input.actualPolicyVersion !== input.expectedPolicyVersion) {
    return deny('permission', 'STALE_POLICY_VERSION', 'Authority policy version is stale');
  }
  if (
    input.requiredPermission !== undefined &&
    (!input.grantedPermissions || !input.grantedPermissions.includes(input.requiredPermission))
  ) {
    return deny('permission', 'PERMISSION_DENIED', 'Required permission was revoked');
  }
  if (input.stepUpRequired) {
    const now = input.now ?? new Date();
    if (!input.stepUpUntil || input.stepUpUntil.getTime() <= now.getTime()) {
      return deny('step_up', 'STEP_UP_REQUIRED', 'Fresh step-up authentication is required');
    }
  }

  return {
    allowed: true,
    policyVersion: input.actualPolicyVersion,
  };
}
