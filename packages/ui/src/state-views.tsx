'use client';

import type { ReactNode } from 'react';
import { useLocale } from './i18n.js';
import { Button } from './primitives.js';

export type StandardViewState =
  | 'loading'
  | 'empty'
  | 'error'
  | 'success'
  | 'permission-denied'
  | 'offline';

export interface StateViewProps {
  readonly state: StandardViewState;
  readonly title?: string;
  readonly description?: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly children?: ReactNode;
}

const STATE_ACCENT: Record<StandardViewState, string> = {
  loading: 'border-slate-200 bg-white text-slate-900',
  empty: 'border-slate-200 bg-white text-slate-900',
  error: 'border-slate-200 border-l-4 border-l-red-700 bg-white text-slate-900',
  success: 'border-slate-200 border-l-4 border-l-emerald-700 bg-white text-slate-900',
  'permission-denied': 'border-slate-200 border-l-4 border-l-amber-700 bg-white text-slate-900',
  offline: 'border-slate-300 border-l-4 border-l-slate-600 bg-slate-50 text-slate-900',
};

/** Standardized accessible view for loading, empty, error, success, denied, and offline states. */
export function StateView({
  state,
  title,
  description,
  actionLabel,
  onAction,
  children,
}: StateViewProps) {
  const { messages } = useLocale();
  const defaults = {
    loading: {
      title: messages.states.loadingTitle,
      description: messages.states.loadingDescription,
    },
    empty: {
      title: messages.states.emptyTitle,
      description: messages.states.emptyDescription,
    },
    error: {
      title: messages.states.errorTitle,
      description: messages.states.errorDescription,
    },
    success: {
      title: messages.states.successTitle,
      description: messages.states.successDescription,
    },
    'permission-denied': {
      title: messages.states.permissionDeniedTitle,
      description: messages.states.permissionDeniedDescription,
    },
    offline: {
      title: messages.states.offlineTitle,
      description: messages.states.offlineDescription,
    },
  }[state];

  const isAlert = state === 'error' || state === 'permission-denied';
  const resolvedActionLabel = actionLabel ?? (onAction ? messages.states.retry : undefined);

  return (
    <section
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      aria-busy={state === 'loading' || undefined}
      data-bizzos-state={state}
      className={[
        'flex flex-col items-start gap-3 rounded-lg border p-6',
        STATE_ACCENT[state],
      ].join(' ')}
    >
      <h2 className="text-base font-semibold">{title ?? defaults.title}</h2>
      <p className="text-sm">{description ?? defaults.description}</p>
      {children}
      {onAction && resolvedActionLabel ? (
        <Button variant="secondary" size="sm" onClick={onAction}>
          {resolvedActionLabel}
        </Button>
      ) : null}
    </section>
  );
}
