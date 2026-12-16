import { APP_NAME } from '@bizzos/config';

export default function PublicLandingPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Public Surface
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {APP_NAME}
        </h1>
        <p className="max-w-2xl text-base text-slate-600">
          Enterprise multi-tenant operating system shell. Public routes remain separated from
          authenticated tenant workspace boundaries.
        </p>
      </div>
    </section>
  );
}
