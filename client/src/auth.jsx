import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, needsSetup: false, idleMinutes: 30, notice: '', error: '' });

  const refresh = useCallback(async () => {
    try {
      const setup = await api.get('/auth/setup');
      if (setup.needsSetup) {
        setState((s) => ({ ...s, loading: false, user: null, needsSetup: true, tokenRequired: setup.tokenRequired, error: '' }));
        return;
      }
      const me = await api.get('/auth/me').catch(() => null);
      setState((s) => ({ ...s, loading: false, needsSetup: false, error: '', notice: me ? '' : s.notice,
        user: me?.user ?? null, idleMinutes: me?.idleMinutes ?? 30 }));
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message }));
    }
  }, []);

  const logout = useCallback(async (notice = '') => {
    try { await api.post('/auth/logout'); } catch { /* the server session also expires by itself */ }
    setState((s) => ({ ...s, user: null, notice }));
  }, []);

  useEffect(() => {
    // Only react while someone is logged in, so the first visit shows no "expired" message.
    setUnauthorizedHandler((msg) => setState((s) => (s.user ? { ...s, user: null, notice: msg } : s)));
    refresh();
  }, [refresh]);

  // Auto logout after inactivity. Timestamps are compared so a sleeping phone is handled too.
  useEffect(() => {
    if (!state.user) return undefined;
    const limit = state.idleMinutes * 60e3;
    let last = Date.now();
    let lastPing = Date.now();
    const check = () => {
      if (Date.now() - last >= limit) logout('You were logged out because of inactivity.');
    };
    const active = () => {
      check();
      if (Date.now() - last >= limit) return;
      last = Date.now();
      if (last - lastPing > Math.min(60e3, limit / 3)) { lastPing = last; api.get('/auth/me').catch(() => {}); }
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 15e3);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      document.removeEventListener('visibilitychange', check);
      clearInterval(timer);
    };
  }, [state.user, state.idleMinutes, logout]);

  return <AuthContext.Provider value={{ ...state, refresh, logout }}>{children}</AuthContext.Provider>;
}
