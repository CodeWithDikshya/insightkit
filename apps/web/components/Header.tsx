'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AUTH_EVENT, getSession, setToken, type Session } from '../lib/api';

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const sync = () => setSession(getSession());
    sync();
    window.addEventListener(AUTH_EVENT, sync);
    window.addEventListener('storage', sync); // sign-in/out in another tab
    return () => {
      window.removeEventListener(AUTH_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return (
    <header className="topbar">
      <Link href={session ? '/dashboard' : '/'} className="brand">
        InsightKit
      </Link>
      {session ? (
        <div className="topbar__session">
          <nav className="topbar__nav" aria-label="Main">
            <Link href="/dashboard" aria-current={pathname === '/dashboard' ? 'page' : undefined}>
              Dashboard
            </Link>
            <Link href="/team" aria-current={pathname === '/team' ? 'page' : undefined}>
              Team
            </Link>
            <Link href="/account" aria-current={pathname === '/account' ? 'page' : undefined}>
              Account
            </Link>
          </nav>
          <span className="muted">
            {session.email}
          </span>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setToken(null);
              router.replace('/');
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </header>
  );
}
