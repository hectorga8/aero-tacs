import { useCallback, useEffect, useRef, useState } from 'react';
import { getDiagnostics } from '../api/aircraft';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AircraftDiagnosticsResponse } from '../types/aircraft';

const POLL_INTERVAL_MS = 15_000;

export type DiagnosticsLoadStatus = 'loading' | 'ready' | 'error';

export interface UseDiagnosticsResult {
  data: AircraftDiagnosticsResponse | null;
  status: DiagnosticsLoadStatus;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => void;
}

/**
 * Carga y actualiza cada 15 s el diagnóstico de una aeronave.
 * Pausa el polling si la pestaña está oculta y descarta respuestas atrasadas al cambiar de aeronave.
 */
export function useDiagnostics(aircraftId: number | null): UseDiagnosticsResult {
  const { logout } = useAuth();
  const [data, setData] = useState<AircraftDiagnosticsResponse | null>(null);
  const [status, setStatus] = useState<DiagnosticsLoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const requestCounterRef = useRef(0);
  const hasDataRef = useRef(false);
  const activeAircraftIdRef = useRef<number | null>(aircraftId);

  const fetchForCurrent = useCallback(
    async (targetId: number) => {
      const requestId = ++requestCounterRef.current;

      try {
        const result = await getDiagnostics(targetId);
        // Descartamos respuestas tardías si cambió la aeronave o llegó otra petición más nueva.
        if (
          activeAircraftIdRef.current !== targetId ||
          requestCounterRef.current !== requestId
        ) {
          return;
        }

        hasDataRef.current = true;
        setData(result);
        setStatus('ready');
        setError(null);
        setLastUpdated(new Date());
      } catch (err: unknown) {
        if (
          activeAircraftIdRef.current !== targetId ||
          requestCounterRef.current !== requestId
        ) {
          return;
        }

        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }

        const message =
          err instanceof ApiError
            ? err.message
            : 'No se pudo cargar el diagnóstico';

        if (hasDataRef.current) {
          // Conservamos los últimos datos válidos para no vaciar la pantalla durante un fallo puntual.
          setError(message);
        } else {
          setStatus('error');
          setError(message);
        }
      }
    },
    [logout]
  );

  useEffect(() => {
    activeAircraftIdRef.current = aircraftId;
    hasDataRef.current = false;
    requestCounterRef.current += 1;

    if (aircraftId === null) {
      setData(null);
      setStatus('ready');
      setError(null);
      setLastUpdated(null);
      return;
    }

    setData(null);
    setStatus('loading');
    setError(null);
    setLastUpdated(null);

    let intervalId: number | null = null;
    const currentId = aircraftId;

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startPolling = () => {
      stopPolling();
      if (document.visibilityState === 'visible') {
        intervalId = window.setInterval(() => {
          void fetchForCurrent(currentId);
        }, POLL_INTERVAL_MS);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchForCurrent(currentId);
        startPolling();
      } else {
        stopPolling();
      }
    };

    void fetchForCurrent(currentId);
    startPolling();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      activeAircraftIdRef.current = null;
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [aircraftId, fetchForCurrent]);

  const refresh = useCallback(() => {
    if (aircraftId !== null) {
      void fetchForCurrent(aircraftId);
    }
  }, [aircraftId, fetchForCurrent]);

  return { data, status, error, lastUpdated, refresh };
}
