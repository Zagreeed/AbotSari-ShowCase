import { useEffect, useState } from 'react';
import { geocode } from './geocoding';
import type { AddressResult } from './types';

export function useAddressSearch(query: string, enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const requestKey = JSON.stringify([query, enabled, attempt]);
  const active = enabled && query.trim().length >= 3;
  const [state, setState] = useState<{
    key: string;
    results: AddressResult[];
    error: boolean;
  }>({ key: '', results: [], error: false });
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void geocode(query.trim(), controller.signal)
        .then((results) => {
          clearTimeout(timeout);
          if (!controller.signal.aborted)
            setState({ key: requestKey, results, error: false });
        })
        .catch(() => {
          clearTimeout(timeout);
          if (!controller.signal.aborted)
            setState({ key: requestKey, results: [], error: true });
        });
    }, 350);
    const timeout = setTimeout(() => {
      setState({ key: requestKey, results: [], error: true });
      controller.abort();
    }, 10000);
    return () => {
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, active, requestKey]);
  const current = active && state.key === requestKey;
  return {
    results: current ? state.results : [],
    loading: active && !current,
    error: current && state.error,
    retry: () => setAttempt((value) => value + 1),
  };
}
