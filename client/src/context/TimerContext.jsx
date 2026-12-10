import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { todayStr } from '../lib/dates.js';
import { useApp } from './AppContext.jsx';

export const MODES = [
  { label: 'Focus 25', seconds: 25 * 60, focus: true },
  { label: 'Short break 5', seconds: 5 * 60, focus: false },
  { label: 'Long break 15', seconds: 15 * 60, focus: false }
];

const KEY = 'exam-diary-timer';
const TimerCtx = createContext(null);

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s.mode === 'number') return s;
  } catch {
    /* ignore */
  }
  return null;
}

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.3);
    });
  } catch {
    /* audio not available */
  }
}

export function TimerProvider({ children }) {
  const { refreshStats, notify } = useApp();
  const saved = load();
  const [mode, setMode] = useState(saved?.mode ?? 0);
  const [running, setRunning] = useState(!!saved?.running);
  const [endAt, setEndAt] = useState(saved?.endAt ?? null);
  const [pausedLeft, setPausedLeft] = useState(saved?.pausedLeft ?? MODES[saved?.mode ?? 0].seconds);
  const [examId, setExamId] = useState(saved?.examId ?? '');
  const [subject, setSubject] = useState(saved?.subject ?? '');
  const [now, setNow] = useState(Date.now());
  const finishing = useRef(false);

  const left = running && endAt ? Math.max(0, Math.round((endAt - now) / 1000)) : pausedLeft;

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ mode, running, endAt, pausedLeft, examId, subject }));
  }, [mode, running, endAt, pausedLeft, examId, subject]);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    const m = MODES[mode];
    setRunning(false);
    setEndAt(null);
    setPausedLeft(m.seconds);
    beep();
    if (m.focus) {
      try {
        await api.post('/sessions', {
          exam_id: examId || null,
          subject,
          minutes: Math.round(m.seconds / 60),
          day: todayStr(),
          note: 'Focus session',
          source: 'timer'
        });
        notify(`Nice! ${Math.round(m.seconds / 60)} minutes logged.`);
        refreshStats();
        window.dispatchEvent(new Event('exam-diary:sessions-changed'));
      } catch (e) {
        notify(e.message, 'error');
      }
    } else {
      notify('Break over. Back to it!');
    }
    finishing.current = false;
  }, [mode, examId, subject, notify, refreshStats]);

  useEffect(() => {
    if (running && left === 0) finish();
  }, [running, left, finish]);

  useEffect(() => {
    const base = 'Exam Diary';
    if (running) {
      const mm = String(Math.floor(left / 60)).padStart(2, '0');
      const ss = String(left % 60).padStart(2, '0');
      document.title = `${mm}:${ss} · ${MODES[mode].focus ? 'Focus' : 'Break'} · ${base}`;
    } else {
      document.title = base;
    }
  }, [running, left, mode]);

  const start = () => {
    setEndAt(Date.now() + pausedLeft * 1000);
    setNow(Date.now());
    setRunning(true);
  };
  const pause = () => {
    setPausedLeft(left);
    setRunning(false);
    setEndAt(null);
  };
  const toggle = () => (running ? pause() : start());
  const reset = () => {
    setRunning(false);
    setEndAt(null);
    setPausedLeft(MODES[mode].seconds);
  };
  const pickMode = (i) => {
    setMode(i);
    setRunning(false);
    setEndAt(null);
    setPausedLeft(MODES[i].seconds);
  };

  return (
    <TimerCtx.Provider value={{ mode, left, running, examId, subject, setExamId, setSubject, toggle, start, reset, pickMode }}>
      {children}
    </TimerCtx.Provider>
  );
}

export const useTimer = () => useContext(TimerCtx);
