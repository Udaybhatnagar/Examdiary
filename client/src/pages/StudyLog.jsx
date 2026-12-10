import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { MODES, useTimer } from '../context/TimerContext.jsx';
import { color, shortName } from '../lib/colors.js';
import { fmtDM, fmtDayMonth, hm, hours, todayStr } from '../lib/dates.js';
import { Loading, Modal } from '../components/ui.jsx';

const HEAT = ['#F0EEE4', '#C9EFC2', '#8FDB84', '#4CB944', '#2B7A25'];
const level = (m) => (m === null ? -1 : m <= 0 ? 0 : m < 60 ? 1 : m < 120 ? 2 : m < 180 ? 3 : 4);
const EXTRA_SUBJECTS = ['Previous paper', 'Mock test', 'Revision', 'General'];

export default function StudyLog() {
  const { exams, stats, refreshStats } = useApp();
  const act = useAction();
  const timer = useTimer();
  const [params, setParams] = useSearchParams();
  const [sessions, setSessions] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [modal, setModal] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const autoStarted = useRef(false);

  const loadSessions = useCallback(() => api.get('/sessions?limit=60').then(setSessions).catch(() => setSessions([])), []);
  useEffect(() => {
    loadSessions();
    const on = () => loadSessions();
    window.addEventListener('exam-diary:sessions-changed', on);
    return () => window.removeEventListener('exam-diary:sessions-changed', on);
  }, [loadSessions]);

  // Default the timer's exam to the closest one.
  useEffect(() => {
    if (exams?.length && !timer.examId) timer.setExamId(String(exams[0].id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams]);

  useEffect(() => {
    if (!timer.examId) return setSubjects([]);
    api
      .get(`/exams/${timer.examId}/subjects`)
      .then((s) => setSubjects(s.map((x) => x.name)))
      .catch(() => setSubjects([]));
    return undefined;
  }, [timer.examId]);

  // "Start 25-min focus" from the dashboard lands here with ?start=1.
  useEffect(() => {
    if (params.get('start') !== '1' || autoStarted.current) return;
    if (timer.running) {
      autoStarted.current = true;
      setParams({}, { replace: true });
      return;
    }
    if (timer.mode !== 0) {
      timer.pickMode(0);
      return;
    }
    autoStarted.current = true;
    timer.start();
    setParams({}, { replace: true });
  }, [params, timer, setParams]);

  if (!stats || !exams) return <Loading />;

  const goal = stats.settings.daily_goal_minutes;
  const mm = String(Math.floor(timer.left / 60)).padStart(2, '0');
  const ss = String(timer.left % 60).padStart(2, '0');
  const subjectOptions = [...subjects, ...EXTRA_SUBJECTS.filter((x) => !subjects.includes(x))];
  const diff = stats.last7_minutes - stats.prev7_minutes;
  const maxDay = Math.max(60, ...stats.last7.map((d) => d.minutes));

  const statCards = [
    { label: 'Today', value: hours(stats.today_minutes), sub: `${stats.today_sessions} session${stats.today_sessions === 1 ? '' : 's'} · goal ${hours(goal)}`, ink: '#1F2A44', action: () => setModal('settings') },
    { label: 'Last 7 days', value: hours(stats.last7_minutes), sub: `${diff >= 0 ? '+' : '−'}${hours(Math.abs(diff))} on the week before`, ink: '#1F2A44' },
    { label: 'Streak', value: `${stats.streak} day${stats.streak === 1 ? '' : 's'}`, sub: `Best run: ${stats.best_streak} days · min ${stats.settings.streak_min_minutes} min/day`, ink: '#B4235A', action: () => setModal('settings') },
    { label: 'Total logged', value: hours(stats.total_minutes), sub: stats.first_day ? `since ${fmtDM(stats.first_day)}` : 'start your first session', ink: '#1F2A44' }
  ];

  const delSession = async (s) => {
    if (!window.confirm(`Delete the ${hm(s.minutes)} session on ${fmtDayMonth(s.day)}?`)) return;
    if (await act(() => api.del(`/sessions/${s.id}`), 'Session deleted')) {
      loadSessions();
      refreshStats();
    }
  };

  return (
    <>
      <div>
        <h1 className="page-title">Study log</h1>
        <p className="page-sub">Every focus session lands here and feeds your streak. {stats.settings.streak_min_minutes} minutes a day keeps it alive.</p>
      </div>

      <div className="row stretch">
        <section aria-label="Focus timer" className="sticky" style={{ flex: '1 1 420px', minWidth: 0, background: '#D3F3CD', transform: 'rotate(-0.6deg)', boxShadow: '0 10px 18px rgba(31,42,68,0.14)', padding: '22px 24px', gap: 14 }}>
          <div role="group" aria-label="Timer mode" className="pills">
            {MODES.map((m, i) => (
              <button key={m.label} type="button" className={'pill sm' + (timer.mode === i ? ' on' : '')} aria-pressed={timer.mode === i} onClick={() => timer.pickMode(i)}>
                {m.label}
              </button>
            ))}
          </div>
          <div className="hand" role="timer" aria-live="off" style={{ fontSize: 120, fontWeight: 700, lineHeight: 0.9, letterSpacing: '0.02em' }}>
            {mm}:{ss}
          </div>
          <div className="grid2">
            <div className="field">
              <label htmlFor="tm-exam">Exam</label>
              <select id="tm-exam" className="input" value={timer.examId} onChange={(e) => timer.setExamId(e.target.value)}>
                <option value="">No exam</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tm-subj">Subject</label>
              <select id="tm-subj" className="input" value={timer.subject} onChange={(e) => timer.setSubject(e.target.value)}>
                <option value="">Pick a subject</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn primary" style={{ flex: 1, fontSize: 16, padding: 13 }} onClick={timer.toggle}>
              {timer.running ? 'Pause' : timer.left < MODES[timer.mode].seconds ? 'Resume' : MODES[timer.mode].focus ? 'Start focus' : 'Start break'}
            </button>
            <button type="button" className="btn" style={{ fontSize: 16, padding: '13px 18px' }} onClick={timer.reset}>
              Reset
            </button>
          </div>
          <p className="small-note" style={{ color: '#2C4A30' }}>
            Finished focus sessions are logged automatically. The timer keeps running when you switch tabs.
          </p>
        </section>

        <section aria-label="Totals" style={{ flex: '1 1 380px', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 18, alignContent: 'start' }}>
          {statCards.map((s) => (
            <div key={s.label} className="card" style={{ padding: '14px 16px', gap: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#56627E' }}>{s.label}</span>
              <span className="hand" style={{ fontSize: 52, fontWeight: 700, lineHeight: 1, color: s.ink }}>
                {s.value}
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#56627E' }}>
                {s.sub}
                {s.action && (
                  <>
                    {' '}
                    <button type="button" className="link-btn" style={{ fontSize: 12 }} onClick={s.action}>
                      change
                    </button>
                  </>
                )}
              </span>
            </div>
          ))}
        </section>
      </div>

      <div className="row stretch">
        <section className="card" style={{ flex: '3 1 440px', gap: 12 }}>
          <div className="card-head">
            <h2 className="sec-title">Last 18 weeks</h2>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#56627E' }}>darker = more hours</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateRows: 'repeat(7, 16px)', gridAutoColumns: '16px', gap: 4 }} role="img" aria-label="Study heatmap for the last 18 weeks">
              {stats.heatmap.map((c) => {
                const l = level(c.minutes);
                return <div key={c.day} title={c.minutes === null ? '' : `${fmtDayMonth(c.day)}: ${hours(c.minutes)}`} style={{ width: 16, height: 16, borderRadius: 4, background: l < 0 ? 'transparent' : HEAT[l] }} />;
              })}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: '#56627E' }}>
            Less
            {HEAT.map((h) => (
              <span key={h} style={{ width: 12, height: 12, borderRadius: 3, background: h }} />
            ))}
            More
          </div>
        </section>
        <section className="card" style={{ flex: '2 1 320px', gap: 10 }}>
          <h2 className="sec-title">Hours, last 7 days</h2>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 150 }}>
            {stats.last7.map((d, i) => {
              const px = Math.round((d.minutes / maxDay) * 104);
              return (
                <div key={d.day} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 800 }}>{d.minutes ? `${Math.round((d.minutes / 60) * 10) / 10}h` : '0'}</span>
                  <div style={{ width: '100%', height: Math.max(px, 2), background: i === 6 ? '#FFE97A' : '#D3F3CD', border: '2px solid #1F2A44', borderBottom: 0, borderRadius: '4px 4px 0 0' }} />
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#56627E' }}>{fmtDayMonth(d.day).slice(0, 3)}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="card" style={{ padding: '18px 20px 8px' }}>
        <div className="card-head">
          <h2 className="sec-title">Sessions</h2>
          <button type="button" className="btn sm" style={{ background: '#FFE97A', fontSize: 14, padding: '8px 14px' }} onClick={() => setModal('log')}>
            + Log manually
          </button>
        </div>
        {sessions === null ? (
          <Loading text="Loading sessions…" />
        ) : sessions.length ? (
          <div className="t-wrap">
            <table className="t" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '14%' }}>Date</th>
                  <th scope="col" style={{ width: '18%' }}>Exam</th>
                  <th scope="col" style={{ width: '20%' }}>Subject</th>
                  <th scope="col" style={{ width: '14%' }}>Time</th>
                  <th scope="col" style={{ width: '34%' }}>How it went</th>
                </tr>
              </thead>
              <tbody>
                {(showAll ? sessions : sessions.slice(0, 8)).map((s) => (
                  <tr key={s.id} className="hover-row">
                    <td style={{ fontWeight: 700 }}>{fmtDayMonth(s.day)}</td>
                    <td>
                      {s.exam_name ? (
                        <span className="tag" style={{ background: color(s.exam_color).bg, fontSize: 13, padding: '2px 8px' }}>
                          {shortName(s.exam_name)}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{s.subject || <span className="muted">—</span>}</td>
                    <td style={{ fontWeight: 800 }}>{hm(s.minutes)}</td>
                    <td>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="hand" style={{ fontSize: 20, flex: 1 }}>
                          {s.note}
                        </span>
                        <button type="button" className="x-btn" aria-label="Delete session" onClick={() => delSession(s)}>
                          ×
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sessions.length > 8 && (
              <button type="button" className="link-btn" style={{ margin: '6px 12px 12px', fontSize: 14 }} onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer' : `Show all ${sessions.length} recent sessions`}
              </button>
            )}
          </div>
        ) : (
          <p className="empty" style={{ paddingBottom: 10 }}>
            No sessions yet. Start the focus timer or log one by hand.
          </p>
        )}
      </section>

      {modal === 'log' && (
        <LogModal
          exams={exams}
          defaultExam={timer.examId}
          onClose={() => setModal(null)}
          onSaved={() => {
            loadSessions();
            refreshStats();
          }}
        />
      )}
      {modal === 'settings' && <SettingsModal settings={stats.settings} onClose={() => setModal(null)} onSaved={refreshStats} />}
    </>
  );
}

function LogModal({ exams, defaultExam, onClose, onSaved }) {
  const act = useAction();
  const [f, setF] = useState({ day: todayStr(), exam_id: defaultExam || '', subject: '', h: '1', m: '0', note: '' });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    const minutes = (Number(f.h) || 0) * 60 + (Number(f.m) || 0);
    const ok = await act(() => api.post('/sessions', { day: f.day, exam_id: f.exam_id || null, subject: f.subject, minutes, note: f.note, source: 'manual' }), 'Session logged');
    if (ok) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal title="Log a study session" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="grid2">
          <div className="field">
            <label htmlFor="lg-day">Date</label>
            <input id="lg-day" type="date" className="input" value={f.day} max={todayStr()} onChange={set('day')} required />
          </div>
          <div className="field">
            <label htmlFor="lg-exam">Exam</label>
            <select id="lg-exam" className="input" value={f.exam_id} onChange={set('exam_id')}>
              <option value="">No exam</option>
              {exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="lg-h">Hours</label>
            <input id="lg-h" type="number" min="0" max="23" className="input" value={f.h} onChange={set('h')} />
          </div>
          <div className="field">
            <label htmlFor="lg-m">Minutes</label>
            <input id="lg-m" type="number" min="0" max="59" className="input" value={f.m} onChange={set('m')} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="lg-sub">Subject</label>
          <input id="lg-sub" className="input" value={f.subject} onChange={set('subject')} placeholder="Databases" />
        </div>
        <div className="field">
          <label htmlFor="lg-note">How it went</label>
          <input id="lg-note" className="input" value={f.note} onChange={set('note')} placeholder="30 PYQs, 24 right" />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">Save session</button>
        </div>
      </form>
    </Modal>
  );
}

function SettingsModal({ settings, onClose, onSaved }) {
  const act = useAction();
  const [goal, setGoal] = useState(String(settings.daily_goal_minutes / 60));
  const [min, setMin] = useState(String(settings.streak_min_minutes));
  const save = async (e) => {
    e.preventDefault();
    const ok = await act(() => api.put('/settings', { daily_goal_minutes: Math.round(Number(goal) * 60), streak_min_minutes: Number(min) }), 'Goals updated');
    if (ok) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal title="Daily goals" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="field">
          <label htmlFor="st-goal">Daily study goal (hours)</label>
          <input id="st-goal" type="number" min="0.5" max="16" step="0.5" className="input" value={goal} onChange={(e) => setGoal(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="st-min">Minutes a day that count for the streak</label>
          <input id="st-min" type="number" min="5" max="600" step="5" className="input" value={min} onChange={(e) => setMin(e.target.value)} required />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">Save</button>
        </div>
      </form>
    </Modal>
  );
}
