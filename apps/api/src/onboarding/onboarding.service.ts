import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import type {
  ModuleActivationPlanRequest,
  ModuleActivationRecord,
  ModuleId,
  ModuleRecommendationItem,
  OnboardingRecommendationRequest,
  OnboardingRecommendationResponse,
  UiPresentationMode,
} from '@bizzos/contracts';
import { generateUuidV7 } from '@bizzos/domain-kernel';
import { BillingService } from '../billing/billing.service.js';

const MODULE_DEPENDENCIES: Partial<Record<ModuleId, readonly ModuleId[]>> = {
  'MOD-006': ['MOD-005', 'MOD-009', 'MOD-012'],
  'MOD-007': ['MOD-005', 'MOD-011'],
  'MOD-010': ['MOD-009'],
  'MOD-011': ['MOD-009'],
  'MOD-013': ['MOD-009', 'MOD-012'],
  'MOD-014': ['MOD-012', 'MOD-013'],
  'MOD-017': ['MOD-016', 'MOD-009', 'MOD-010'],
};

@Injectable()
export class OnboardingService {
  private readonly activations = new Map<string, ModuleActivationRecord>();

  constructor(private readonly billingService: BillingService) {}

  private key(tenantId: string, moduleId: ModuleId): string {
    return `${tenantId}:${moduleId}`;
  }

  recommendModules(
    tenantId: string,
    input: OnboardingRecommendationRequest,
  ): OnboardingRecommendationResponse {
    const suggestedUiMode: UiPresentationMode =
      input.scale === 'micro'
        ? 'essential'
        : input.scale === 'enterprise'
          ? 'enterprise'
          : 'professional';

    const recommended = new Set<ModuleId>(['MOD-001', 'MOD-002', 'MOD-003', 'MOD-004', 'MOD-009']);
    if (input.salesChannels.includes('pos')) {
      recommended.add('MOD-005');
      recommended.add('MOD-006');
      recommended.add('MOD-012');
    }
    if (input.salesChannels.includes('online') || input.salesChannels.includes('marketplace')) {
      recommended.add('MOD-005');
      recommended.add('MOD-007');
      recommended.add('MOD-008');
      recommended.add('MOD-011');
    }
    if (input.salesChannels.includes('b2b')) {
      recommended.add('MOD-005');
      recommended.add('MOD-013');
      recommended.add('MOD-018');
    }
    if (input.needs.includes('gst') || input.needs.includes('tax')) {
      recommended.add('MOD-010');
    }
    if (input.needs.includes('inventory')) {
      recommended.add('MOD-012');
    }
    if (input.needs.includes('hr') || input.needs.includes('payroll')) {
      recommended.add('MOD-016');
      recommended.add('MOD-017');
    }

    const items: ModuleRecommendationItem[] = [...recommended].map((moduleId) => ({
      moduleId,
      recommended: true,
      requiredDependencies: [...(MODULE_DEPENDENCIES[moduleId] ?? [])],
      entitled: this.billingService.isModuleEntitled(tenantId, moduleId),
      reason: `Recommended for ${input.businessCategory} (${input.scale})`,
    }));

    return { suggestedUiMode, recommendations: items };
  }

  /**
   * Applies module activations and disables.
   * Validates dependencies & entitlements; disabling preserves records and history.
   */
  applyActivationPlan(
    tenantId: string,
    input: ModuleActivationPlanRequest,
  ): readonly ModuleActivationRecord[] {
    const uiMode: UiPresentationMode = input.uiMode ?? 'essential';
    const currentActive = new Set<ModuleId>();
    for (const rec of this.activations.values()) {
      if (rec.tenantId === tenantId && rec.status === 'active') {
        currentActive.add(rec.moduleId);
      }
    }

    const disableSet = new Set<ModuleId>(input.disable);
    for (const d of disableSet) {
      currentActive.delete(d);
    }
    for (const a of input.activate) {
      currentActive.add(a);
    }

    // Validate entitlements and dependencies for all target active modules.
    for (const moduleId of input.activate) {
      if (!this.billingService.isModuleEntitled(tenantId, moduleId)) {
        throw new ForbiddenException({
          code: 'ENTITLEMENT_REQUIRED',
          message: `Module ${moduleId} is not entitled under current plan/trial`,
        });
      }
      const deps = MODULE_DEPENDENCIES[moduleId] ?? [];
      const missing = deps.filter((dep) => !currentActive.has(dep));
      if (missing.length > 0) {
        throw new ConflictException({
          code: 'MODULE_DEPENDENCY_MISSING',
          message: `Module ${moduleId} requires active dependencies: ${missing.join(', ')}`,
        });
      }
    }

    const now = new Date().toISOString();
    for (const moduleId of input.activate) {
      const k = this.key(tenantId, moduleId);
      const existing = this.activations.get(k);
      this.activations.set(k, {
        tenantId,
        id: existing?.id ?? generateUuidV7(),
        moduleId,
        status: 'active',
        uiMode,
        configVersion: (existing?.configVersion ?? 0) + 1,
        activatedAt: existing?.activatedAt ?? now,
        disabledAt: null,
      });
    }

    for (const moduleId of input.disable) {
      const k = this.key(tenantId, moduleId);
      const existing = this.activations.get(k);
      if (existing) {
        // Preserve record, id, activatedAt, and increment configVersion instead of deleting.
        this.activations.set(k, {
          ...existing,
          status: 'disabled',
          configVersion: existing.configVersion + 1,
          disabledAt: now,
        });
      }
    }

    return this.listModules(tenantId);
  }

  listModules(tenantId: string): readonly ModuleActivationRecord[] {
    const result: ModuleActivationRecord[] = [];
    for (const rec of this.activations.values()) {
      if (rec.tenantId === tenantId) {
        result.push(rec);
      }
    }
    return result;
  }
}
