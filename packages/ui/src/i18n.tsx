'use client';

import { createContext, useContext, type ReactNode } from 'react';

export type SupportedLocale = 'en' | 'hi' | 'gu';
export type TextDirection = 'ltr' | 'rtl';

export interface LocaleMetadata {
  readonly code: SupportedLocale;
  readonly bcp47: string;
  readonly nativeName: string;
  readonly direction: TextDirection;
  readonly defaultTimeZone: string;
}

export const LOCALE_METADATA: Record<SupportedLocale, LocaleMetadata> = {
  en: {
    code: 'en',
    bcp47: 'en-IN',
    nativeName: 'English',
    direction: 'ltr',
    defaultTimeZone: 'UTC',
  },
  hi: {
    code: 'hi',
    bcp47: 'hi-IN',
    nativeName: 'हिन्दी',
    direction: 'ltr',
    defaultTimeZone: 'Asia/Kolkata',
  },
  gu: {
    code: 'gu',
    bcp47: 'gu-IN',
    nativeName: 'ગુજરાતી',
    direction: 'ltr',
    defaultTimeZone: 'Asia/Kolkata',
  },
};

export interface UiMessages {
  readonly shell: {
    readonly skipToContent: string;
    readonly openMenu: string;
    readonly closeMenu: string;
    readonly primaryNavigation: string;
    readonly closeDialog: string;
    readonly dismissBanner: string;
  };
  readonly modes: {
    readonly essential: string;
    readonly professional: string;
    readonly enterprise: string;
  };
  readonly states: {
    readonly loadingTitle: string;
    readonly loadingDescription: string;
    readonly emptyTitle: string;
    readonly emptyDescription: string;
    readonly errorTitle: string;
    readonly errorDescription: string;
    readonly successTitle: string;
    readonly successDescription: string;
    readonly permissionDeniedTitle: string;
    readonly permissionDeniedDescription: string;
    readonly offlineTitle: string;
    readonly offlineDescription: string;
    readonly retry: string;
  };
}

export const UI_MESSAGES: Record<SupportedLocale, UiMessages> = {
  en: {
    shell: {
      skipToContent: 'Skip to main content',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      primaryNavigation: 'Primary navigation',
      closeDialog: 'Close dialog',
      dismissBanner: 'Dismiss notification',
    },
    modes: {
      essential: 'Essential',
      professional: 'Professional',
      enterprise: 'Enterprise',
    },
    states: {
      loadingTitle: 'Loading workspace data',
      loadingDescription: 'Fetching the latest records for your organization.',
      emptyTitle: 'Nothing here yet',
      emptyDescription: 'Add a record or adjust your filters to see results here.',
      errorTitle: 'We could not load this right now',
      errorDescription: 'Check your connection and try again. Your workspace data remains safe.',
      successTitle: 'Changes saved',
      successDescription: 'Your updates have been recorded.',
      permissionDeniedTitle: 'You do not have access to this area',
      permissionDeniedDescription:
        'Ask your workspace administrator if you need permission to view or edit these records.',
      offlineTitle: 'Working offline',
      offlineDescription:
        'Saved drafts and recent reads remain available. Actions requiring live verification will resume once you reconnect.',
      retry: 'Try again',
    },
  },
  hi: {
    shell: {
      skipToContent: 'मुख्य सामग्री पर जाएं',
      openMenu: 'नेविगेशन मेनू खोलें',
      closeMenu: 'नेविगेशन मेनू बंद करें',
      primaryNavigation: 'मुख्य नेविगेशन',
      closeDialog: 'संवाद बंद करें',
      dismissBanner: 'सूचना हटाएं',
    },
    modes: {
      essential: 'आवश्यक',
      professional: 'प्रोफेशनल',
      enterprise: 'एंटरप्राइज़',
    },
    states: {
      loadingTitle: 'कार्यक्षेत्र डेटा लोड हो रहा है',
      loadingDescription: 'आपके संगठन के लिए नवीनतम रिकॉर्ड प्राप्त किए जा रहे हैं।',
      emptyTitle: 'अभी कोई रिकॉर्ड नहीं है',
      emptyDescription: 'इस दृश्य को भरने के लिए अपनी पहली प्रविष्टि बनाएं।',
      errorTitle: 'यह दृश्य लोड करने में असमर्थ',
      errorDescription: 'एक अप्रत्याशित त्रुटि हुई। कृपया पुनः प्रयास करें।',
      successTitle: 'कार्य पूर्ण हुआ',
      successDescription: 'आपके परिवर्तन सहेजे गए हैं।',
      permissionDeniedTitle: 'पहुंच प्रतिबंधित है',
      permissionDeniedDescription:
        'आपकी वर्तमान भूमिका के पास इस संसाधन को देखने या बदलने की अनुमति नहीं है।',
      offlineTitle: 'आप ऑफ़लाइन हैं',
      offlineDescription:
        'ऑफ़लाइन रहते हुए विशेषाधिकार प्राप्त कार्य रुके हुए हैं। सहेजे गए ड्राफ्ट उपलब्ध हैं।',
      retry: 'पुनः प्रयास करें',
    },
  },
  gu: {
    shell: {
      skipToContent: 'મુખ્ય સામગ્રી પર જાઓ',
      openMenu: 'નેવિગેશન મેનૂ ખોલો',
      closeMenu: 'નેવિગેશન મેનૂ બંધ કરો',
      primaryNavigation: 'મુખ્ય નેવિગેશન',
      closeDialog: 'ડાયલોગ બંધ કરો',
      dismissBanner: 'સૂચના બંધ કરો',
    },
    modes: {
      essential: 'આવશ્યક',
      professional: 'પ્રોફેશનલ',
      enterprise: 'એન્ટરપ્રાઇઝ',
    },
    states: {
      loadingTitle: 'વર્કસ્પેસ ડેટા લોડ થઈ રહ્યો છે',
      loadingDescription: 'તમારા ટેનન્ટ માટે નવીનતમ રેકોર્ડ્સ લાવવામાં આવી રહ્યા છે.',
      emptyTitle: 'હજી કોઈ રેકોર્ડ નથી',
      emptyDescription: 'આ દૃશ્ય ભરવા માટે તમારી પ્રથમ નોંધ બનાવો.',
      errorTitle: 'આ દૃશ્ય લોડ કરી શકાયું નથી',
      errorDescription: 'અનપેક્ષિત ભૂલ આવી છે. કૃપા કરીને ફરી પ્રયાસ કરો.',
      successTitle: 'કાર્ય પૂર્ણ થયું',
      successDescription: 'તમારા ફેરફારો સાચવવામાં આવ્યા છે.',
      permissionDeniedTitle: 'પ્રવેશ પ્રતિબંધિત છે',
      permissionDeniedDescription:
        'તમારી વર્તમાન ભૂમિકા પાસે આ સંસાધન જોવા કે બદલવાની પરવાનગી નથી.',
      offlineTitle: 'તમે ઑફલાઇન છો',
      offlineDescription:
        'ઑફલાઇન હોવા દરમિયાન વિશેષાધિકૃત ક્રિયાઓ થોભાવી દેવામાં આવી છે. સાચવેલા ડ્રાફ્ટ્સ ઉપલબ્ધ છે.',
      retry: 'ફરી પ્રયાસ કરો',
    },
  },
};

export interface LocaleContextValue {
  readonly locale: SupportedLocale;
  readonly metadata: LocaleMetadata;
  readonly messages: UiMessages;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'en',
  metadata: LOCALE_METADATA.en,
  messages: UI_MESSAGES.en,
});

export interface LocaleProviderProps {
  readonly locale?: SupportedLocale;
  readonly children: ReactNode;
}

/** Provides active locale metadata and translated UI messages. */
export function LocaleProvider({ locale = 'en', children }: LocaleProviderProps) {
  const value: LocaleContextValue = {
    locale,
    metadata: LOCALE_METADATA[locale],
    messages: UI_MESSAGES[locale],
  };
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/** Read current locale metadata and messages from context. */
export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

/** Return the message bundle for a given locale. */
export function getLocaleMessages(locale: SupportedLocale = 'en'): UiMessages {
  return UI_MESSAGES[locale];
}

/** Format numbers for display without inferring currency from language. */
export function formatLocaleNumber(
  value: number,
  locale: SupportedLocale = 'en',
  options?: Intl.NumberFormatOptions,
): string {
  const bcp47 = LOCALE_METADATA[locale].bcp47;
  return new Intl.NumberFormat(bcp47, options).format(value);
}

/** Format dates using explicit locale and timezone. */
export function formatLocaleDate(
  date: Date,
  locale: SupportedLocale = 'en',
  timeZone?: string,
): string {
  const meta = LOCALE_METADATA[locale];
  return new Intl.DateTimeFormat(meta.bcp47, {
    dateStyle: 'medium',
    timeZone: timeZone ?? meta.defaultTimeZone,
  }).format(date);
}
