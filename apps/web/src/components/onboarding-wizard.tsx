'use client';

import { useMemo, useState } from 'react';
import {
  moduleActivationPlanRequestSchema,
  onboardingRecommendationRequestSchema,
  type BusinessScale,
  type ModuleId,
  type UiPresentationMode,
} from '@bizzos/contracts';
import { Banner, Button, Input, Select, Table } from '@bizzos/ui';
import {
  computeOnboardingRecommendations,
  MODULE_CATALOG,
  resolveModuleDependencies,
} from './fixtures';
import { useWorkspaceSession } from './workspace-session';

type SalesChannel = 'pos' | 'online' | 'b2b' | 'marketplace' | 'services';

const CHANNEL_OPTIONS: readonly { readonly id: SalesChannel; readonly label: string }[] = [
  { id: 'pos', label: 'In-store POS' },
  { id: 'online', label: 'Online store' },
  { id: 'b2b', label: 'B2B / Wholesale' },
  { id: 'services', label: 'Services & appointments' },
  { id: 'marketplace', label: 'Marketplaces' },
];

/**
 * Intelligent onboarding wizard with module dependency preview and Essential/Professional/Enterprise mode selector.
 */
export function OnboardingWizard() {
  const { mode, setMode } = useWorkspaceSession();
  const [businessCategory, setBusinessCategory] = useState('Retail & Distribution');
  const [scale, setScale] = useState<BusinessScale>('small');
  const [salesChannels, setSalesChannels] = useState<SalesChannel[]>(['pos', 'online']);
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>([
    'MOD-001',
    'MOD-002',
    'MOD-003',
  ]);
  const [selectedMode, setSelectedMode] = useState<UiPresentationMode>(mode);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activatedPlan, setActivatedPlan] = useState<{
    readonly activate: readonly ModuleId[];
    readonly uiMode: UiPresentationMode;
  } | null>(null);

  const recommendations = useMemo(
    () => computeOnboardingRecommendations({ scale, salesChannels }),
    [scale, salesChannels],
  );

  const resolvedModules = useMemo(
    () => resolveModuleDependencies(selectedModules),
    [selectedModules],
  );

  const autoAddedDependencies = useMemo(
    () => resolvedModules.filter((id) => !selectedModules.includes(id)),
    [resolvedModules, selectedModules],
  );

  function toggleChannel(channel: SalesChannel): void {
    setSalesChannels((prev) =>
      prev.includes(channel) ? prev.filter((c) => c !== channel) : [...prev, channel],
    );
  }

  function toggleModule(moduleId: ModuleId): void {
    setSelectedModules((prev) =>
      prev.includes(moduleId) ? prev.filter((m) => m !== moduleId) : [...prev, moduleId],
    );
  }

  function applyRecommendations(): void {
    const parsed = onboardingRecommendationRequestSchema.safeParse({
      businessCategory,
      scale,
      salesChannels,
      needs: [],
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Check your business profile inputs.');
      return;
    }
    setErrorMessage(null);
    const recommendedIds = recommendations.filter((r) => r.recommended).map((r) => r.moduleId);
    setSelectedModules(resolveModuleDependencies(recommendedIds));
    setSelectedMode(scale === 'enterprise' ? 'enterprise' : scale === 'medium' ? 'professional' : 'essential');
  }

  function handleActivate(): void {
    const activate = resolveModuleDependencies(selectedModules);
    const disable = MODULE_CATALOG.map((m) => m.moduleId).filter((id) => !activate.includes(id));

    const parsed = moduleActivationPlanRequestSchema.safeParse({
      activate,
      disable,
      uiMode: selectedMode,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid activation plan.');
      return;
    }
    setErrorMessage(null);
    setMode(selectedMode);
    setActivatedPlan({ activate, uiMode: selectedMode });
  }

  return (
    <div className="space-y-8" data-testid="onboarding-wizard">
      <header className="space-y-1 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          Workspace Setup
        </h1>
        <p className="text-sm text-slate-600">
          Configure your business profile, preview module dependencies, and choose your workspace
          experience level.
        </p>
      </header>

      {errorMessage ? (
        <Banner variant="error" title="Check your setup details" description={errorMessage} />
      ) : null}

      {activatedPlan ? (
        <Banner
          variant="success"
          title="Workspace configuration applied"
          description={`Enabled ${activatedPlan.activate.join(', ')} in ${activatedPlan.uiMode} mode.`}
        />
      ) : null}

      <section aria-labelledby="profile-heading" className="space-y-4">
        <h2 id="profile-heading" className="text-base font-semibold text-slate-900">
          1. Business profile
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="onboarding-category"
            label="Business category"
            value={businessCategory}
            onChange={(e) => {
              setBusinessCategory(e.target.value);
            }}
            required
          />
          <Select
            id="onboarding-scale"
            label="Team & operations scale"
            value={scale}
            options={[
              { value: 'micro', label: 'Micro (1–5 people)' },
              { value: 'small', label: 'Small (6–25 people)' },
              { value: 'medium', label: 'Medium (26–150 people)' },
              { value: 'enterprise', label: 'Enterprise (multi-entity)' },
            ]}
            onChange={(e) => {
              setScale(e.target.value as BusinessScale);
            }}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-900">Sales & service channels</legend>
          <div className="flex flex-wrap gap-3">
            {CHANNEL_OPTIONS.map((ch) => {
              const checked = salesChannels.includes(ch.id);
              return (
                <label
                  key={ch.id}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      toggleChannel(ch.id);
                    }}
                  />
                  <span>{ch.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <Button variant="secondary" size="sm" onClick={applyRecommendations}>
            Apply recommended setup
          </Button>
        </div>
      </section>

      <section aria-labelledby="modules-heading" className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="modules-heading" className="text-base font-semibold text-slate-900">
              2. Modules & dependency preview
            </h2>
            <p className="text-sm text-slate-600">
              Required dependencies are automatically included so every enabled workflow stays
              consistent.
            </p>
          </div>
          <div className="min-w-[200px]">
            <Select
              id="onboarding-ui-mode"
              label="Presentation mode"
              value={selectedMode}
              options={[
                { value: 'essential', label: 'Essential — Everyday clarity' },
                { value: 'professional', label: 'Professional — Multi-view ops' },
                { value: 'enterprise', label: 'Enterprise — Multi-entity' },
              ]}
              onChange={(e) => {
                setSelectedMode(e.target.value as UiPresentationMode);
              }}
            />
          </div>
        </div>

        {autoAddedDependencies.length > 0 ? (
          <Banner
            variant="info"
            title="Required dependencies included"
            description={`Selecting your modules automatically includes: ${autoAddedDependencies.join(', ')}.`}
          />
        ) : null}

        <Table
          caption="Module dependency preview"
          rows={MODULE_CATALOG}
          rowKey={(m) => m.moduleId}
          columns={[
            {
              key: 'select',
              header: 'Enable',
              renderCell: (mod) => {
                const isSelected = selectedModules.includes(mod.moduleId);
                const isDependency = autoAddedDependencies.includes(mod.moduleId);
                return (
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Enable ${mod.moduleId} ${mod.name}`}
                      checked={isSelected || isDependency}
                      disabled={isDependency}
                      onChange={() => {
                        toggleModule(mod.moduleId);
                      }}
                    />
                    <span className="font-mono text-xs text-slate-700">{mod.moduleId}</span>
                  </label>
                );
              },
            },
            {
              key: 'name',
              header: 'Module',
              renderCell: (mod) => (
                <div>
                  <div className="font-medium text-slate-900">{mod.name}</div>
                  <div className="text-xs text-slate-600">{mod.summary}</div>
                </div>
              ),
            },
            {
              key: 'dependencies',
              header: 'Requires',
              renderCell: (mod) =>
                mod.requiredDependencies.length > 0 ? (
                  <span className="font-mono text-xs text-slate-700">
                    {mod.requiredDependencies.join(', ')}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">None</span>
                ),
            },
          ]}
        />
      </section>

      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <Button variant="primary" size="md" onClick={handleActivate}>
          Save & activate workspace
        </Button>
      </div>
    </div>
  );
}
