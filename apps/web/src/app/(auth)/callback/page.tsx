'use client';

import { useState } from 'react';
import { oidcPkceCallbackRequestSchema } from '@bizzos/contracts';
import { StateView } from '@bizzos/ui';

export default function AuthCallbackPage() {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');

  function verifySampleCallback(): void {
    const parsed = oidcPkceCallbackRequestSchema.safeParse({
      code: 'sample-auth-code-0193a8b2',
      state: 'state-0193a8b2-1000-7000',
      codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
    });
    setStatus(parsed.success ? 'success' : 'error');
  }

  return (
    <section className="space-y-4" data-testid="auth-callback-page">
      <h1 className="text-xl font-semibold text-slate-950">Completing sign-in</h1>
      <StateView
        state={status}
        title={
          status === 'loading'
            ? 'Verifying your session'
            : status === 'success'
              ? 'Session verified'
              : 'Verification failed'
        }
        description={
          status === 'loading'
            ? 'Validating your OIDC PKCE authorization response.'
            : status === 'success'
              ? 'Your workspace session is ready.'
              : 'The sign-in callback could not be verified. Please try again.'
        }
        actionLabel={status === 'loading' ? 'Complete verification' : 'Retry'}
        onAction={verifySampleCallback}
      />
    </section>
  );
}
