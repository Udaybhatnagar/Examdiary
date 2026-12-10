import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fileUrl } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { color, pct, shortName } from '../lib/colors.js';
import { addDays, daysLeft, diffDays, fmtDM, fmtDayNum, greeting, hours, monthGrid, monthName, todayStr } from '../lib/dates.js';
import { Bar, Clip, CountdownSticky, InlineAdd, Loading, Modal } from '../components/ui.jsx';

const EVENT_KEYS = [
  ['notification_date', 'notification out'],
  ['form_last_date', 'form closes'],
  ['admit_card_date', 'admit card'],
  ['exam_date', 'exam day'],
  ['result_date', 'result']
];

export default function Dashboard() {
  const { exams, stats } = useApp();
  const act = useAction();
  const [tasks, setTasks] = useState(null);
  const [files, setFiles] = useState([]);
  const [mocks, setMocks] = useState([]);
  const [planOpen, setPlanOpen] = useState(false);
  const today = todayStr();

  const loadTasks = () =>
    api
      .get('/tasks?today=' + today)
      .then(setTasks)
      .catch(() => setTasks({ today: [], upcoming: [] }));

  useEffect(() => {
    loadTasks();
    api.get('/files?limit=3').then(setFiles).catch(() => {});
    api.get('/mocks').then(setMocks).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upcoming = useMemo(
    () => (exams || []).filter((e) => e.exam_date && daysLeft(e.exam_date) >= 0 && e.status !== 'done'),
    [exams]
  );

  const comingUp = useMemo(() => {
    const items = (tasks?.upcoming || []).map((t) => ({ key: 't' + t.id, date: t.due_date, what: t.text, taskId: t.id }));
    for (const e of exams || []) {
      for (const [k, label] of EVENT_KEYS) {
        const d = e[k];
        if (d && d > today && diffDays(today, d) <= 60) items.push({ key: `e${e.id}${k}`, date: d, what: `${shortName(e.name)}: ${label}`, examId: e.id });
      }
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }, [tasks, exams, today]);

  const mockStrip = useMemo(() => {
    if (!mocks.length) return null;
    const examId = mocks[0].exam_id;
    const list = mocks.filter((m) => m.exam_id === examId).slice(0, 8).reverse();
    const vals = list.map((m) => Math.round((m.score / m.max_marks) * 100));
    const all100 = list.every((m) => Number(m.max_marks) === 100);
    const last = vals[vals.length - 1];
    const diff = vals.length > 1 ? last - vals[vals.length - 2] : null;
    return { name: shortName(mocks[0].exam_name), vals, all100, last, diff };
  }, [mocks]);

  if (!exams || !stats) return <Loading />;

  const sMin = stats.settings.streak_min_minutes;
  const studied = new Map(stats.month_days.map((d) => [d.day, d.minutes]));
  const todayMin = stats.today_minutes;
  const closest = upcoming[0];
  const todayTasks = tasks?.today || [];
  const left = todayTasks.filter((t) => !t.done).length;

  const toggleTask = (t) =>
    act(async () => {
      await api.patch(`/tasks/${t.id}`, { done: !t.done, day: today });
      await loadTasks();
    });
  const addTask = (text) =>
    act(async () => {
      await api.post('/tasks', { text, due_date: today });
      await loadTasks();
    });
  const delTask = (id) =>
    act(async () => {
      await api.del(`/tasks/${id}`);
      await loadTasks();
    });

  let sub;
  if (!exams.length) sub = 'Start by adding the exams you are preparing for. Countdowns, syllabus and streaks build from there.';
  else {
    const parts = [];
    if (closest) {
      const d = daysLeft(closest.exam_date);
      parts.push(`Closest is ${shortName(closest.name)} ${d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}.`);
    }
    parts.push(
      todayMin >= sMin
        ? `You've studied ${hours(todayMin)} today, the streak is safe.`
        : todayMin
          ? `You've studied ${hours(todayMin)} today, ${sMin - todayMin} min more keeps the streak safe.`
          : `Study ${sMin} min today to keep the streak going.`
    );
    sub = parts.join(' ');
  }

  return (
    <>
      <div>
        <h1 className="page-title" style={{ fontSize: 46, lineHeight: 1.05 }}>
          {greeting()}! {upcoming.length ? `${upcoming.length} exam${upcoming.length === 1 ? '' : 's'} on the radar.` : 'Your diary is ready.'}
        </h1>
        <p className="page-sub">{sub}</p>
      </div>

      {upcoming.length ? (
        <section aria-label="Exam countdowns" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 22, paddingTop: 6 }}>
          {upcoming.map((e, i) => (
            <CountdownSticky key={e.id} exam={e} index={i} />
          ))}
        </section>
      ) : (
        <Link to="/exams#add" className="sticky" style={{ background: '#FFE97A', transform: 'rotate(-1.5deg)', maxWidth: 320 }}>
          <span className="tape" aria-hidden="true" />
          <span className="hand" style={{ fontSize: 34, fontWeight: 700, lineHeight: 1 }}>+ Add your first exam</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#3D4866' }}>BITS HD, GATE, BARC, ISRO, NET… each gets a countdown.</span>
        </Link>
      )}

      <div className="row" style={{ paddingTop: 8 }}>
        <section className="col" style={{ gap: 10 }}>
          <h2 className="sec-title lg">Syllabus progress</h2>
          {exams.length ? (
            exams
              .filter((e) => e.status !== 'done')
              .map((e) => {
                const p = pct(e.topics_done, e.topics_total);
                return (
                  <div key={e.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}>
                      <span>{e.name}</span>
                      <span>{p}%</span>
                    </div>
                    <Bar value={p} ink={color(e.color).ink} />
                  </div>
                );
              })
          ) : (
            <p className="empty">Progress bars appear once you add exams and topics.</p>
          )}
          <Link to="/syllabus" style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>
            Open syllabus checklist
          </Link>
        </section>

        <section className="col" style={{ gap: 10 }}>
          <h2 className="sec-title lg">{monthName(today)}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center', fontSize: 12, fontWeight: 800, color: '#56627E' }} aria-hidden="true">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
            {monthGrid(today).map((d, i) => {
              if (!d) return <div key={i} />;
              const m = studied.get(d) || 0;
              const hit = m >= sMin;
              let style = { color: '#7B859F' };
              if (d === today) style = { background: '#D6336C', color: '#FFFFFF' };
              else if (d < today) style = hit ? { border: '2px solid #D6336C', color: '#1F2A44' } : { color: '#56627E' };
              return (
                <div key={d} className="cal-cell" style={style} title={m ? `${hours(m)} studied` : undefined}>
                  {Number(d.slice(8))}
                </div>
              );
            })}
          </div>
          <div className="small-note">Circled = studied {sMin}+ min. Best streak so far: {stats.best_streak} day{stats.best_streak === 1 ? '' : 's'}.</div>
        </section>

        <section className="col" style={{ gap: 6 }}>
          <div className="card-head">
            <h2 className="sec-title lg">Today's to-do</h2>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#56627E' }}>{left} left</span>
          </div>
          {todayTasks.map((t) => (
            <div key={t.id} className="hover-row" style={{ display: 'flex', alignItems: 'center' }}>
              <label className={'check' + (t.done ? ' done' : '')} style={{ flex: 1 }}>
                <input type="checkbox" checked={t.done} onChange={() => toggleTask(t)} />
                <span className="txt">{t.text}</span>
              </label>
              <button type="button" className="x-btn" aria-label={`Delete ${t.text}`} onClick={() => delTask(t.id)}>
                ×
              </button>
            </div>
          ))}
          {tasks && !todayTasks.length && <p className="empty" style={{ fontSize: 22 }}>Nothing yet. What will you finish today?</p>}
          <InlineAdd label="+ add a task" placeholder="e.g. Solve 30 PYQs on DBMS" onAdd={addTask} />
          <Link to="/study?start=1" className="btn blue block" style={{ marginTop: 8, padding: 11 }}>
            Start 25-min focus
          </Link>
        </section>
      </div>

      <div className="row">
        <section className="card" style={{ flex: '1 1 300px', gap: 6 }}>
          <div className="card-head">
            <h2 className="sec-title">Coming up</h2>
            <button type="button" className="link-btn" style={{ fontSize: 14 }} onClick={() => setPlanOpen(true)}>
              + plan
            </button>
          </div>
          {comingUp.length ? (
            comingUp.map((it) => (
              <div key={it.key} className="dashed-row hover-row" style={{ alignItems: 'baseline', gap: 12 }}>
                <span style={{ flex: 'none', width: 64, fontSize: 13, fontWeight: 800, color: '#B4235A' }}>
                  {diffDays(today, it.date) <= 6 ? fmtDayNum(it.date) : fmtDM(it.date)}
                </span>
                {it.examId ? (
                  <Link to={`/exams/${it.examId}`} style={{ fontSize: 14, fontWeight: 600, color: '#1F2A44', flex: 1, textDecoration: 'none' }}>
                    {it.what}
                  </Link>
                ) : (
                  <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{it.what}</span>
                )}
                {it.taskId && (
                  <button type="button" className="x-btn" aria-label={`Delete ${it.what}`} onClick={() => delTask(it.taskId)}>
                    ×
                  </button>
                )}
              </div>
            ))
          ) : (
            <p className="small-note">Plans and exam dates for the next 60 days show here.</p>
          )}
        </section>

        <section className="card" style={{ flex: '1 1 300px', gap: 6 }}>
          <div className="card-head">
            <h2 className="sec-title">Latest files</h2>
            <Link to="/library" style={{ fontSize: 14, fontWeight: 800 }}>
              Library
            </Link>
          </div>
          {files.length ? (
            files.map((f) => (
              <a key={f.id} className="dashed-row" href={fileUrl(f.id)} target="_blank" rel="noreferrer">
                <Clip />
                <span className="grow">{f.title}</span>
                <span className="tag" style={{ background: color(f.exam_color).bg }}>
                  {f.kind}
                </span>
              </a>
            ))
          ) : (
            <p className="small-note">Upload previous papers, cutoffs and syllabi in the library.</p>
          )}
        </section>

        <section className="card" style={{ flex: '1 1 300px' }}>
          <div className="card-head">
            <h2 className="sec-title">Mock scores</h2>
            <Link to="/mocks" style={{ fontSize: 14, fontWeight: 800 }}>
              All mocks
            </Link>
          </div>
          {mockStrip ? (
            <>
              <div className="small-note">
                {mockStrip.name} mocks, {mockStrip.all100 ? 'out of 100' : 'as % of max'}. Latest {mockStrip.last}
                {mockStrip.diff !== null ? ` (${mockStrip.diff >= 0 ? '+' : ''}${mockStrip.diff})` : ''}
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 112 }} role="img" aria-label={`Scores: ${mockStrip.vals.join(', ')}`}>
                {mockStrip.vals.map((v, i) => (
                  <div
                    key={i}
                    style={{ flex: 1, maxWidth: 48, height: Math.max(4, Math.round(v * 1.05)), background: i === mockStrip.vals.length - 1 ? '#FFE97A' : '#FFFFFF', border: '2px solid #1F2A44', borderBottom: 0, borderRadius: '4px 4px 0 0' }}
                  />
                ))}
              </div>
              <div style={{ height: 2, background: '#1F2A44' }} />
            </>
          ) : (
            <p className="small-note">Log a mock test to see your score trend here.</p>
          )}
        </section>
      </div>

      {planOpen && <PlanModal onClose={() => setPlanOpen(false)} onSaved={loadTasks} />}
    </>
  );
}

function PlanModal({ onClose, onSaved }) {
  const act = useAction();
  const [text, setText] = useState('');
  const [date, setDate] = useState(addDays(todayStr(), 1));
  const save = async (e) => {
    e.preventDefault();
    const ok = await act(() => api.post('/tasks', { text, due_date: date }), 'Added to your plan');
    if (ok) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal title="Plan something" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="field">
          <label htmlFor="plan-text">What</label>
          <input id="plan-text" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="GATE full mock #9 (3 h)" required />
        </div>
        <div className="field">
          <label htmlFor="plan-date">When</label>
          <input id="plan-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">Add to plan</button>
        </div>
      </form>
    </Modal>
  );
}
