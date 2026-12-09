export default function App() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 px-6 py-4">
        <h1 className="text-xl font-bold tracking-wider text-emerald-400">
          AERO-TACS
        </h1>
        <p className="text-xs text-slate-400">
          Sistema Táctico de Diagnóstico de Flota y Telemetría
        </p>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-6 text-center max-w-md">
          <p className="text-sm text-slate-300">
            Estructura inicial del frontend lista.
          </p>
        </div>
      </main>

      <footer className="border-t border-slate-800 px-6 py-3 text-center text-xs text-slate-500">
        Datos ficticios y simulados con fines académicos. No representan datos reales de las Fuerzas Armadas.
      </footer>
    </div>
  );
}
