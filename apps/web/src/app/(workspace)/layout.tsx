import type { ReactNode } from 'react';
import { WorkspaceShell } from '../../components/workspace-shell';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <div data-boundary="workspace">
      <WorkspaceShell>{children}</WorkspaceShell>
    </div>
  );
}
