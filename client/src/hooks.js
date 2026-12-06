import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/** Keep unfinished form values in localStorage until the form is submitted successfully. */
export function useDraft(key, initial) {
  const initialRef = useRef(initial);
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? { ...initialRef.current, ...JSON.parse(saved) } : initialRef.current;
    } catch {
      return initialRef.current;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage can be unavailable in private/restricted browser modes.
    }
  }, [key, value]);

  const clear = useCallback((next) => {
    try { localStorage.removeItem(key); } catch { /* Ignore restricted storage. */ }
    setValue(next ?? initialRef.current);
  }, [key]);

  return [value, setValue, clear];
}

/** Loads data for a path, cancels stale requests and exposes loading, error and reload. */
export function useFetch(path) {
  const [state, setState] = useState({ path: null, data: null, error: '', loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: '' }));
    api.get(path, { signal: ctrl.signal })
      .then((data) => setState({ path, data, error: '', loading: false }))
      .catch((e) => e.name !== 'AbortError' && setState({ path, data: null, error: e.message, loading: false }));
    return () => ctrl.abort();
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/** Runs a save action with busy, error and success state. */
export function useAction() {
  const [state, setState] = useState({ busy: false, error: '', success: '' });
  const run = useCallback(async (fn, success = '') => {
    setState({ busy: true, error: '', success: '' });
    try {
      await fn();
      setState({ busy: false, error: '', success });
      return true;
    } catch (e) {
      setState({ busy: false, error: e.message, success: '' });
      return false;
    }
  }, []);
  return { ...state, run };
}
