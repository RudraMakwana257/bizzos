import { APP_NAME } from '@bizzos/config';
import { WorkspaceOverviewPanel } from '../../../components/workspace-overview-panel';

export default function WorkspaceHomePage() {
  return (
    <section className="space-y-6">
      <header className="space-y-2 border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          {APP_NAME} Workspace
        </h1>
        <p className="max-w-2xl text-sm text-slate-600">
          Authenticated tenant workspace shell. Responses on this boundary enforce{' '}
          <code>Cache-Control: no-store, private</code>.
        </p>
      </header>
      <WorkspaceOverviewPanel />
    </section>
  );
}
