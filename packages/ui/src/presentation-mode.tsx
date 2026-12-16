'use client';

import { createContext, useContext, type ReactNode } from 'react';

export type PresentationMode = 'essential' | 'professional' | 'enterprise';

const MODE_RANK: Record<PresentationMode, number> = {
  essential: 0,
  professional: 1,
  enterprise: 2,
};

export interface PresentationModeDefinition {
  readonly mode: PresentationMode;
  readonly label: string;
  readonly summary: string;
}

export const PRESENTATION_MODES: readonly PresentationModeDefinition[] = [
  {
    mode: 'essential',
    label: 'Essential',
    summary: 'Focused daily workflows with minimal cognitive load.',
  },
  {
    mode: 'professional',
    label: 'Professional',
    summary: 'Multi-view operations, bulk actions, and detailed controls.',
  },
  {
    mode: 'enterprise',
    label: 'Enterprise',
    summary: 'Full governance, multi-entity consolidation, and audit depth.',
  },
] as const;

export interface PresentationModeContextValue {
  readonly mode: PresentationMode;
  readonly setMode?: (nextMode: PresentationMode) => void;
}

const PresentationModeContext = createContext<PresentationModeContextValue>({
  mode: 'essential',
});

/** Check whether the active presentation mode meets or exceeds the minimum required tier. */
export function isModeAtLeast(
  current: PresentationMode,
  minimum: PresentationMode,
): boolean {
  return MODE_RANK[current] >= MODE_RANK[minimum];
}

export interface PresentationModeProviderProps {
  readonly mode?: PresentationMode;
  readonly onModeChange?: (nextMode: PresentationMode) => void;
  readonly children: ReactNode;
}

/** Context wrapper governing Essential / Professional / Enterprise progressive disclosure. */
export function PresentationModeProvider({
  mode = 'essential',
  onModeChange,
  children,
}: PresentationModeProviderProps) {
  const value: PresentationModeContextValue = onModeChange
    ? { mode, setMode: onModeChange }
    : { mode };

  return (
    <PresentationModeContext.Provider value={value}>
      <div data-bizzos-mode={mode}>{children}</div>
    </PresentationModeContext.Provider>
  );
}

/** Access the current presentation mode and optional switcher callback. */
export function usePresentationMode(): PresentationModeContextValue {
  return useContext(PresentationModeContext);
}

export interface ModeGateProps {
  readonly minMode: PresentationMode;
  readonly fallback?: ReactNode;
  readonly children: ReactNode;
}

/** Progressive disclosure gate that renders children when active mode >= minMode. */
export function ModeGate({ minMode, fallback = null, children }: ModeGateProps) {
  const { mode } = usePresentationMode();
  return <>{isModeAtLeast(mode, minMode) ? children : fallback}</>;
}
