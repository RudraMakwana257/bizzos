'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { SessionSummary, UiPresentationMode } from '@bizzos/contracts';
import {
  LocaleProvider,
  PresentationModeProvider,
  type SupportedLocale,
} from '@bizzos/ui';
import {
  FIXTURE_SESSION,
  FIXTURE_TENANTS,
  type WorkspaceTenantOption,
} from './fixtures';
import {
  logoutAndPurgeAllCaches,
  switchTenantAndPurgeCache,
  TenantScopedCache,
} from './workspace-cache';

export interface WorkspaceSessionContextValue {
  readonly session: SessionSummary | null;
  readonly tenants: readonly WorkspaceTenantOption[];
  readonly activeTenant: WorkspaceTenantOption | null;
  readonly mode: UiPresentationMode;
  readonly locale: SupportedLocale;
  readonly cache: TenantScopedCache;
  readonly lastPurgedCount: number;
  readonly setMode: (nextMode: UiPresentationMode) => void;
  readonly setLocale: (nextLocale: SupportedLocale) => void;
  readonly switchTenant: (nextTenantId: string) => void;
  readonly logout: () => void;
}

const defaultCache = new TenantScopedCache();

const WorkspaceSessionContext = createContext<WorkspaceSessionContextValue>({
  session: FIXTURE_SESSION,
  tenants: FIXTURE_TENANTS,
  activeTenant: FIXTURE_TENANTS[0] ?? null,
  mode: 'essential',
  locale: 'en',
  cache: defaultCache,
  lastPurgedCount: 0,
  setMode: () => {},
  setLocale: () => {},
  switchTenant: () => {},
  logout: () => {},
});

export interface WorkspaceSessionProviderProps {
  readonly initialSession?: SessionSummary | null;
  readonly initialTenants?: readonly WorkspaceTenantOption[];
  readonly initialMode?: UiPresentationMode;
  readonly initialLocale?: SupportedLocale;
  readonly children: ReactNode;
}

/** Provides tenant-scoped session state, cache isolation, presentation mode, and locale. */
export function WorkspaceSessionProvider({
  initialSession = FIXTURE_SESSION,
  initialTenants = FIXTURE_TENANTS,
  initialMode = 'essential',
  initialLocale = 'en',
  children,
}: WorkspaceSessionProviderProps) {
  const [cache] = useState(() => {
    const instance = new TenantScopedCache();
    if (initialSession?.activeTenantId) {
      instance.set(initialSession.activeTenantId, 'workspace:bootstrapped', true);
    }
    return instance;
  });
  const [session, setSession] = useState<SessionSummary | null>(initialSession);
  const [mode, setMode] = useState<UiPresentationMode>(initialMode);
  const [locale, setLocale] = useState<SupportedLocale>(initialLocale);
  const [lastPurgedCount, setLastPurgedCount] = useState(0);

  const switchTenant = useCallback(
    (nextTenantId: string) => {
      setSession((prev) => {
        if (!prev) return null;
        const result = switchTenantAndPurgeCache(cache, prev.activeTenantId, nextTenantId);
        setLastPurgedCount(result.purgedEntries);
        cache.set(nextTenantId, 'workspace:bootstrapped', true);
        return { ...prev, activeTenantId: nextTenantId };
      });
    },
    [cache],
  );

  const logout = useCallback(() => {
    const purged = logoutAndPurgeAllCaches(cache);
    setLastPurgedCount(purged);
    setSession(null);
  }, [cache]);

  const activeTenant = useMemo(() => {
    if (!session?.activeTenantId) return null;
    return initialTenants.find((t) => t.tenantId === session.activeTenantId) ?? null;
  }, [initialTenants, session]);

  const value = useMemo<WorkspaceSessionContextValue>(
    () => ({
      session,
      tenants: initialTenants,
      activeTenant,
      mode,
      locale,
      cache,
      lastPurgedCount,
      setMode,
      setLocale,
      switchTenant,
      logout,
    }),
    [session, initialTenants, activeTenant, mode, locale, cache, lastPurgedCount, switchTenant, logout],
  );

  return (
    <WorkspaceSessionContext.Provider value={value}>
      <LocaleProvider locale={locale}>
        <PresentationModeProvider mode={mode} onModeChange={setMode}>
          {children}
        </PresentationModeProvider>
      </LocaleProvider>
    </WorkspaceSessionContext.Provider>
  );
}

/** Read active workspace session, tenant switcher, and cache controls. */
export function useWorkspaceSession(): WorkspaceSessionContextValue {
  return useContext(WorkspaceSessionContext);
}
