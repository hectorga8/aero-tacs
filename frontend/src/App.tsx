import AppShell from './components/layout/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import AircraftDashboardPage from './pages/AircraftDashboardPage';
import LoginPage from './pages/LoginPage';

function AppContent() {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <div className="flex h-full items-center justify-center bg-slate-950 text-sm text-slate-300">
        Cargando sesión…
      </div>
    );
  }

  if (status === 'anonymous') {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <AircraftDashboardPage />
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
