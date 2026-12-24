import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

function mapLoginError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'INVALID_CREDENTIALS':
        return 'Número de servicio o contraseña incorrectos';
      case 'TOO_MANY_REQUESTS':
        return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo';
      case 'VALIDATION_ERROR':
        return 'Revisa los datos introducidos';
      case 'NETWORK_ERROR':
        return 'No se pudo conectar con el servidor';
      default:
        return 'Ha ocurrido un error inesperado';
    }
  }
  return 'Ha ocurrido un error inesperado';
}

export default function LoginPage() {
  const { login } = useAuth();
  const [serviceNumber, setServiceNumber] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await login(serviceNumber.trim(), password);
    } catch (err: unknown) {
      setErrorMessage(mapLoginError(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col justify-between bg-slate-950 px-4 py-8 text-slate-100">
      <div className="flex flex-1 items-center justify-center">
        <main className="w-full max-w-md rounded-lg border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-widest text-emerald-400">
              AERO-TACS
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Acceso al sistema de diagnóstico de flota
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="service_number"
                className="block text-sm font-medium text-slate-200"
              >
                Número de servicio
              </label>
              <input
                id="service_number"
                name="service_number"
                type="text"
                autoComplete="username"
                required
                value={serviceNumber}
                onChange={(e) => setServiceNumber(e.target.value)}
                disabled={isSubmitting}
                className="mt-1.5 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-200"
              >
                Contraseña
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                className="mt-1.5 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-60"
              />
            </div>

            {errorMessage !== null && (
              <div
                role="alert"
                className="rounded border border-red-800 bg-red-950/70 px-3 py-2.5 text-sm text-red-200"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
        </main>
      </div>

      <footer className="mt-8 text-center text-xs text-slate-500">
        Datos simulados. Proyecto sin relación oficial con ninguna fuerza armada ni fabricante.
      </footer>
    </div>
  );
}
