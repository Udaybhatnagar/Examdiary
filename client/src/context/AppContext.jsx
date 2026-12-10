import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { todayStr } from '../lib/dates.js';

const AppCtx = createContext(null);

export function AppProvider({ children }) {
  const [exams, setExams] = useState(null);
  const [stats, setStats] = useState(null);
  const [toast, setToast] = useState(null);
  const [bootError, setBootError] = useState(null);
  const timer = useRef(null);

  const notify = useCallback((message, kind = 'ok') => {
    clearTimeout(timer.current);
    setToast({ message, kind });
    timer.current = setTimeout(() => setToast(null), kind === 'error' ? 5000 : 2600);
  }, []);

  const refreshExams = useCallback(async () => {
    try {
      const rows = await api.get('/exams');
      setExams(rows);
      setBootError(null);
      return rows;
    } catch (e) {
      setBootError(e.message);
      return null;
    }
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      setStats(await api.get('/stats?today=' + todayStr()));
    } catch (e) {
      setBootError(e.message);
    }
  }, []);

  useEffect(() => {
    refreshExams();
    refreshStats();
  }, [refreshExams, refreshStats]);

  return (
    <AppCtx.Provider value={{ exams, stats, refreshExams, refreshStats, notify, bootError }}>
      {children}
      {toast && (
        <div className={'toast' + (toast.kind === 'error' ? ' error' : '')} role="status" aria-live="polite">
          {toast.message}
        </div>
      )}
    </AppCtx.Provider>
  );
}

export const useApp = () => useContext(AppCtx);

// Run an async action and show any error as a toast.
export function useAction() {
  const { notify } = useApp();
  return useCallback(
    async (fn, okMessage) => {
      try {
        const out = await fn();
        if (okMessage) notify(okMessage);
        return out;
      } catch (e) {
        notify(e.message, 'error');
        return undefined;
      }
    },
    [notify]
  );
}
