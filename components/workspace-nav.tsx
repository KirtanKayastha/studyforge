'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, LibraryBig, LogOut, Plus } from 'lucide-react';
import { signOut } from '@/app/actions';
import { Brand } from './brand';

export function WorkspaceNav({ email }: { email: string | null }) {
  const path = usePathname();
  return (
    <header className="workspace-nav">
      <div className="workspace-nav-inner">
        <Brand href="/dashboard" />
        <nav aria-label="Workspace">
          {[
            { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
            { label: 'Library', href: '/library', icon: LibraryBig },
          ].map(({ icon: Icon, label, href }) => (
            <Link key={href} href={href} aria-current={path.startsWith(href) ? 'page' : undefined}>
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="workspace-actions">
          <Link className="button button-primary button-small" href="/library/new">
            <Plus size={17} /> Add material
          </Link>
          <span className="avatar" title={email ?? 'Account'}>
            {email?.slice(0, 1).toUpperCase() ?? 'S'}
          </span>
          <form action={signOut}>
            <button aria-label="Sign out" title="Sign out" className="icon-button">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
