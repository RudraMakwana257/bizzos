'use client';

import { useState, type SyntheticEvent } from 'react';
import { oidcPkceStartRequestSchema, type AuthAudience } from '@bizzos/contracts';
import { Banner, Button, Input, Select } from '@bizzos/ui';

const PKCE_DEMO_CHALLENGE = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';

export default function LoginPage() {
  const [provider, setProvider] = useState('google-workspace');
  const [audience, setAudience] = useState<AuthAudience>('workspace');
  const [redirectUri, setRedirectUri] = useState('https://app.example.com/callback');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: SyntheticEvent): void {
    e.preventDefault();
    const parsed = oidcPkceStartRequestSchema.safeParse({
      provider,
      audience,
      redirectUri,
      codeChallenge: PKCE_DEMO_CHALLENGE,
      codeChallengeMethod: 'S256',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter valid sign-in details.');
      setSubmitted(false);
      return;
    }
    setError(null);
    setSubmitted(true);
  }

  return (
    <section className="space-y-5" data-testid="auth-login-page">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-slate-950">Sign in</h1>
        <p className="text-sm text-slate-600">
          Authenticate with your organization identity provider via OIDC PKCE.
        </p>
      </div>

      {error ? <Banner variant="error" title="Sign-in error" description={error} /> : null}
      {submitted ? (
        <Banner
          variant="success"
          title="PKCE authorization prepared"
          description={`Ready to redirect to ${provider} for ${audience} access.`}
        />
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          id="auth-provider"
          label="Identity provider"
          value={provider}
          options={[
            { value: 'google-workspace', label: 'Google Workspace (OIDC)' },
            { value: 'microsoft-entra', label: 'Microsoft Entra ID (OIDC)' },
            { value: 'passkey-sso', label: 'Organization Passkey / SSO' },
          ]}
          onChange={(e) => {
            setProvider(e.target.value);
          }}
        />
        <Select
          id="auth-audience"
          label="Surface"
          value={audience}
          options={[
            { value: 'workspace', label: 'Business Workspace' },
            { value: 'portal', label: 'Customer / Vendor Portal' },
            { value: 'admin', label: 'Platform Admin' },
          ]}
          onChange={(e) => {
            setAudience(e.target.value as AuthAudience);
          }}
        />
        <Input
          id="auth-redirect"
          label="Callback URL"
          type="url"
          value={redirectUri}
          onChange={(e) => {
            setRedirectUri(e.target.value);
          }}
          required
        />
        <Button type="submit" variant="primary" size="md" className="w-full">
          Continue to sign in
        </Button>
      </form>
    </section>
  );
}
