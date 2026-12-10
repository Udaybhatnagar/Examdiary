import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { color, ROTATIONS, shortName, pct } from '../lib/colors.js';
import { daysLeft, fmtDateDay } from '../lib/dates.js';

export function Flame({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-4 2-5 0 2 1 3 2 3 0-4-1-6 1-9z" />
    </svg>
  );
}

export function Clip({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#56627E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.5l-8.5 8.5a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8" />
    </svg>
  );
}

export function FileIcon({ size = 22, stroke = '#B4235A' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}

export function UploadIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#1F2A44" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

export function Bar({ value, ink, size = '', style }) {
  return (
    <div className={'bar' + (size ? ' ' + size : '')} style={style}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: ink }} />
    </div>
  );
}

export function Loading({ text = 'Opening your diary…' }) {
  return <div className="loading">{text}</div>;
}

export function Modal({ title, onClose, children, width }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    const el = ref.current?.querySelector('input, textarea, select, button');
    el?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref} style={width ? { maxWidth: width } : undefined}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <h2 className="sec-title lg">{title}</h2>
          <button type="button" className="x-btn" style={{ opacity: 1, fontSize: 24 }} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// The countdown sticky note used on the dashboard.
export function CountdownSticky({ exam, index }) {
  const c = color(exam.color);
  const d = daysLeft(exam.exam_date);
  return (
    <Link to={`/exams/${exam.id}`} className="sticky" style={{ background: c.bg, transform: `rotate(${ROTATIONS[index % ROTATIONS.length]})` }}>
      <span className="tape" aria-hidden="true" />
      <span style={{ fontSize: 15, fontWeight: 800 }}>{exam.name}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#3D4866' }}>{exam.exam_date ? fmtDateDay(exam.exam_date) : 'Exam date not set'}</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
        <span className="hand" style={{ fontSize: 58, fontWeight: 700, lineHeight: 0.9 }}>
          {d === null ? '?' : d}
        </span>
        <span className="hand" style={{ fontSize: 24, fontWeight: 700 }}>
          {d === 1 ? 'day left' : d === 0 ? 'today!' : 'days left'}
        </span>
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, color: '#3D4866' }}>Syllabus {pct(exam.topics_done, exam.topics_total)}% done</span>
    </Link>
  );
}

// Coloured exam chips used to switch exams on several pages.
export function ExamChips({ exams, value, onChange, label = 'Choose exam', allLabel }) {
  return (
    <div role="group" aria-label={label} className="pills">
      {allLabel && (
        <button type="button" className={'pill sm' + (value === 'all' ? ' on' : '')} aria-pressed={value === 'all'} onClick={() => onChange('all')}>
          {allLabel}
        </button>
      )}
      {exams.map((e) => (
        <button
          type="button"
          key={e.id}
          className={'pill color' + (allLabel ? ' sm' : '') + (String(value) === String(e.id) ? ' on' : '')}
          aria-pressed={String(value) === String(e.id)}
          style={{ background: color(e.color).bg }}
          onClick={() => onChange(e.id)}
        >
          {shortName(e.name)}
        </button>
      ))}
    </div>
  );
}

// Click-to-reveal inline input ("+ add topic").
export function InlineAdd({ label, placeholder, onAdd, type = 'text' }) {
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', paddingTop: 4 }} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    if (!val.trim()) return setOpen(false);
    setBusy(true);
    const ok = await onAdd(val.trim());
    setBusy(false);
    if (ok !== false) setVal('');
  };
  return (
    <form className="inline-add" onSubmit={submit}>
      <label className="sr-only" htmlFor={'ia-' + label}>
        {placeholder}
      </label>
      <input
        id={'ia-' + label}
        className="input"
        type={type}
        value={val}
        placeholder={placeholder}
        autoFocus
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      <button className="btn sm primary" disabled={busy}>
        Add
      </button>
      <button type="button" className="link-btn" onClick={() => setOpen(false)}>
        Done
      </button>
    </form>
  );
}

export function useDebounced(fn, ms) {
  const t = useRef(null);
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => () => clearTimeout(t.current), []);
  return (...args) => {
    clearTimeout(t.current);
    t.current = setTimeout(() => f.current(...args), ms);
  };
}
