import { requireAccount } from '@/lib/queries';
import { WorkspaceNav } from '@/components/workspace-nav';

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { email } = await requireAccount();
  return (
    <div className="workspace">
      <WorkspaceNav email={email} />
      <main className="workspace-main" id="main">
        {children}
      </main>
    </div>
  );
}
