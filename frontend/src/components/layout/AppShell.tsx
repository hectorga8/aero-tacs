import { useState, type ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types/auth';

const ROLE_LABELS: Record<UserRole, string> = {
  PILOT: 'Piloto',
  MECHANIC: 'Mecánico',
};

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout(): Promise<void> {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-950 px-5 py-3">
        <span className="text-base font-bold tracking-widest text-emerald-400">
          AERO-TACS
        </span>

        {user !== null && (
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-slate-200">
              <span className="font-medium">{user.full_name}</span>
              <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs text-slate-300">
                {ROLE_LABELS[user.role]}
              </span>
              {user.unit !== null && user.unit.length > 0 && (
                <span className="text-xs text-slate-400">{user.unit}</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
              className="rounded border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cerrar sesión
            </button>
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
