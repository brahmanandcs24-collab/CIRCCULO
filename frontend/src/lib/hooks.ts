import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { errorMessage } from './api';

interface State<T> { data: T | null; loading: boolean; refreshing: boolean; error: string | null }

/**
 * Small data-fetching hook with loading / error / refresh states.
 * Re-fetches whenever the screen regains focus (keeps lists fresh after actions).
 */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = [], { refetchOnFocus = true } = {}) {
  const [state, setState] = useState<State<T>>({ data: null, loading: true, refreshing: false, error: null });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const run = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    setState((s) => ({
      ...s,
      loading: mode === 'initial' && s.data === null,
      refreshing: mode === 'refresh',
      error: mode === 'silent' ? s.error : null,
    }));
    try {
      const data = await fnRef.current();
      if (alive.current) setState({ data, loading: false, refreshing: false, error: null });
    } catch (e) {
      if (alive.current) setState((s) => ({ ...s, loading: false, refreshing: false, error: errorMessage(e) }));
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run('initial'); }, deps);

  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) { first.current = false; return; }
      if (refetchOnFocus) run('silent');
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refetchOnFocus, run])
  );

  return { ...state, refetch: () => run('refresh'), reload: () => run('initial') };
}

/** Wraps an async action with a busy flag + error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(errorMessage(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}
