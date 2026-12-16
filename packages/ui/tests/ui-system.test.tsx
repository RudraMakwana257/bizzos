import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { APP_NAME } from '@bizzos/config';
import {
  ACCESSIBILITY_TOKENS,
  Banner,
  Button,
  DARK_THEME_COLORS,
  Dialog,
  formatLocaleNumber,
  getContrastRatio,
  getThemeCssVars,
  Input,
  LIGHT_THEME_COLORS,
  LOCALE_METADATA,
  LocaleProvider,
  meetsWcagAA,
  ModeGate,
  NavShell,
  PresentationModeProvider,
  Select,
  StateView,
  Table,
  UI_MESSAGES,
  type StandardViewState,
  type SupportedLocale,
  type ThemeMode,
} from '../src/index.js';

describe('@bizzos/ui design tokens and WCAG 2.2 AA contrast', () => {
  it.each<ThemeMode>(['light', 'dark'])(
    'satisfies WCAG 2.2 AA contrast ratios for %s theme text and UI tokens',
    (mode) => {
      const colors = mode === 'light' ? LIGHT_THEME_COLORS : DARK_THEME_COLORS;

      for (const surface of [colors.bgCanvas, colors.bgSurface, colors.bgSubtle]) {
        expect(meetsWcagAA(colors.textPrimary, surface)).toBe(true);
        expect(meetsWcagAA(colors.textSecondary, surface)).toBe(true);
        expect(meetsWcagAA(colors.textMuted, surface)).toBe(true);
      }

      expect(meetsWcagAA(colors.accentPrimaryText, colors.accentPrimary)).toBe(true);
      expect(meetsWcagAA(colors.dangerText, colors.dangerBg)).toBe(true);
      expect(meetsWcagAA(colors.statusSuccessText, colors.statusSuccessBg)).toBe(true);
      expect(meetsWcagAA(colors.statusWarningText, colors.statusWarningBg)).toBe(true);
      expect(meetsWcagAA(colors.statusErrorText, colors.statusErrorBg)).toBe(true);
      expect(meetsWcagAA(colors.statusInfoText, colors.statusInfoBg)).toBe(true);

      // Non-text UI contrast (>= 3:1) for focus indicators and strong borders
      expect(getContrastRatio(colors.focusRing, colors.bgSurface)).toBeGreaterThanOrEqual(3);
      expect(getContrastRatio(colors.borderStrong, colors.bgSurface)).toBeGreaterThanOrEqual(3);
    },
  );

  it('exposes touch target tokens and CSS custom properties for light and dark themes', () => {
    expect(ACCESSIBILITY_TOKENS.minTouchTargetPx).toBeGreaterThanOrEqual(44);
    expect(getThemeCssVars('light')['--bizzos-bg-canvas']).toBe(LIGHT_THEME_COLORS.bgCanvas);
    expect(getThemeCssVars('dark')['--bizzos-bg-canvas']).toBe(DARK_THEME_COLORS.bgCanvas);
  });
});

describe('@bizzos/ui accessible primitives', () => {
  it('renders Button with 44px touch target, focus ring, and loading ARIA attributes', () => {
    const html = renderToStaticMarkup(
      <Button variant="primary" loading>
        Save
      </Button>,
    );
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('focus-visible:outline-2');
  });

  it('wires Input and Select labels, hints, and error alerts via ARIA attributes', () => {
    const inputHtml = renderToStaticMarkup(
      <Input id="org-name" label="Organization" hint="Legal entity name" error="Required" required />,
    );
    expect(inputHtml).toContain('for="org-name"');
    expect(inputHtml).toContain('aria-invalid="true"');
    expect(inputHtml).toContain('aria-describedby="org-name-hint org-name-error"');
    expect(inputHtml).toContain('role="alert"');

    const selectHtml = renderToStaticMarkup(
      <Select
        id="currency"
        label="Currency"
        placeholder="Select currency"
        options={[{ value: 'INR', label: 'INR' }]}
        error="Pick one"
      />,
    );
    expect(selectHtml).toContain('for="currency"');
    expect(selectHtml).toContain('aria-invalid="true"');
    expect(selectHtml).toContain('aria-describedby="currency-error"');
  });

  it('renders Dialog with modal ARIA attributes and omits DOM when closed', () => {
    const closedHtml = renderToStaticMarkup(
      <Dialog open={false} title="Confirm" onClose={() => {}}>
        Body
      </Dialog>,
    );
    expect(closedHtml).toBe('');

    const openHtml = renderToStaticMarkup(
      <Dialog open title="Confirm" description="Review before posting" onClose={() => {}}>
        Body
      </Dialog>,
    );
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('aria-modal="true"');
    expect(openHtml).toContain('aria-labelledby=');
    expect(openHtml).toContain('aria-describedby=');
    expect(openHtml).toContain('aria-label="Close dialog"');
  });

  it('renders Table with semantic caption and column scopes and Banner with live roles', () => {
    const tableHtml = renderToStaticMarkup(
      <Table
        caption="Invoices"
        columns={[{ key: 'id', header: 'ID', renderCell: (r: { id: string }) => r.id }]}
        rows={[]}
        rowKey={(r) => r.id}
        emptyMessage="No invoices"
      />,
    );
    expect(tableHtml).toContain('<caption class="sr-only">Invoices</caption>');
    expect(tableHtml).toContain('scope="col"');
    expect(tableHtml).toContain('No invoices');

    const errorBanner = renderToStaticMarkup(
      <Banner variant="error" title="Sync failed" onDismiss={() => {}} />,
    );
    expect(errorBanner).toContain('role="alert"');
    expect(errorBanner).toContain('aria-label="Dismiss notification"');

    const infoBanner = renderToStaticMarkup(<Banner variant="info" title="Saved" />);
    expect(infoBanner).toContain('role="status"');
  });

  it('renders NavShell with skip link, APP_NAME, primary nav landmark, and aria-current', () => {
    const html = renderToStaticMarkup(
      <NavShell
        navItems={[
          { id: 'home', label: 'Overview', href: '/workspace' },
          { id: 'ledger', label: 'Ledger', href: '/workspace/ledger' },
        ]}
        activeHref="/workspace"
      >
        <p>Dashboard</p>
      </NavShell>,
    );
    expect(html).toContain('href="#main-content"');
    expect(html).toContain('id="main-content"');
    expect(html).toContain(APP_NAME);
    expect(html).toContain('aria-label="Primary navigation"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('dir="ltr"');
  });
});

describe('@bizzos/ui state views, presentation modes, and i18n', () => {
  it.each<StandardViewState>([
    'loading',
    'empty',
    'error',
    'success',
    'permission-denied',
    'offline',
  ])('renders %s standard state view with accessible live-region semantics', (state) => {
    const html = renderToStaticMarkup(<StateView state={state} onAction={() => {}} />);
    expect(html).toContain(`data-bizzos-state="${state}"`);
    if (state === 'error' || state === 'permission-denied') {
      expect(html).toContain('role="alert"');
      expect(html).toContain('aria-live="assertive"');
    } else {
      expect(html).toContain('role="status"');
      expect(html).toContain('aria-live="polite"');
    }
    if (state === 'loading') {
      expect(html).toContain('aria-busy="true"');
    }
  });

  it('gates progressive disclosure across Essential, Professional, and Enterprise modes', () => {
    const essentialHtml = renderToStaticMarkup(
      <PresentationModeProvider mode="essential">
        <ModeGate minMode="essential">
          <span>Core</span>
        </ModeGate>
        <ModeGate minMode="professional">
          <span>Bulk</span>
        </ModeGate>
        <ModeGate minMode="enterprise">
          <span>Consolidation</span>
        </ModeGate>
      </PresentationModeProvider>,
    );
    expect(essentialHtml).toContain('Core');
    expect(essentialHtml).not.toContain('Bulk');
    expect(essentialHtml).not.toContain('Consolidation');

    const enterpriseHtml = renderToStaticMarkup(
      <PresentationModeProvider mode="enterprise">
        <ModeGate minMode="professional">
          <span>Bulk</span>
        </ModeGate>
        <ModeGate minMode="enterprise">
          <span>Consolidation</span>
        </ModeGate>
      </PresentationModeProvider>,
    );
    expect(enterpriseHtml).toContain('Bulk');
    expect(enterpriseHtml).toContain('Consolidation');
  });

  it.each<SupportedLocale>(['en', 'hi', 'gu'])(
    'provides localized shell and state messages for %s without inferring currency',
    (locale) => {
      const messages = UI_MESSAGES[locale];
      expect(messages.shell.skipToContent.length).toBeGreaterThan(0);
      expect(messages.states.offlineTitle.length).toBeGreaterThan(0);
      expect(LOCALE_METADATA[locale].direction).toBe('ltr');

      const formatted = formatLocaleNumber(12345.67, locale);
      expect(formatted).not.toMatch(/[₹$€£]/);

      const html = renderToStaticMarkup(
        <LocaleProvider locale={locale}>
          <StateView state="empty" />
        </LocaleProvider>,
      );
      expect(html).toContain(messages.states.emptyTitle);
    },
  );
});
