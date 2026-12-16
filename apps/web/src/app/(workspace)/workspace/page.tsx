import { APP_NAME } from '@bizzos/config';

export default function WorkspaceHomePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">{APP_NAME} Workspace</h1>
      <p className="max-w-2xl text-sm text-slate-600">
        Authenticated tenant workspace shell. Responses on this boundary enforce{' '}
        <code>Cache-Control: no-store, private</code>.
      </p>
    </section>
  );
}
