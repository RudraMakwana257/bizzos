import { APP_NAME } from '@bizzos/config';
import type { HealthStatus } from '@bizzos/contracts';

const initialWebStatus: HealthStatus = {
  status: 'ok',
  service: 'web',
  version: '0.0.0',
  timestamp: new Date(0).toISOString(),
  checks: {
    shell: 'pass',
  },
};

export default function PublicStatusPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold text-slate-900">{APP_NAME} Service Status</h1>
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Service</dt>
            <dd className="font-medium text-slate-900">{initialWebStatus.service}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium text-emerald-700">{initialWebStatus.status}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Version</dt>
            <dd className="font-medium text-slate-900">{initialWebStatus.version}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
