import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { color, shortName } from '../lib/colors.js';
import { fmtDayMonth, hm, todayStr } from '../lib/dates.js';
import { ExamChips, Loading, Modal } from '../components/ui.jsx';

const toPct = (m) => Math.round((m.score / m.max_marks) * 100);

export default function Mocks() {
  const { exams, refreshExams } = useApp();
  const act = useAction();
  const [params, setParams] = useSearchParams();
  const [mocks, setMocks] = useState(null);
  const [targetOpen, setTargetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => api.get('/mocks').then(setMocks).catch(() => setMocks([])), []);
  useEffect(() => {
    load();
  }, [load]);

  const examId = useMemo(() => {
    if (!exams?.length) return null;
    const p = params.get('exam');
    if (p && exams.some((e) => String(e.id) === p)) return Number(p);
    if (mocks?.length) return mocks[0].exam_id;
    return exams[0].id;
  }, [exams, mocks, params]);

  if (!exams || !mocks) return <Loading />;
  if (!exams.length)
    return (
      <div>
        <h1 className="page-title">Mock tests</h1>
        <p className="page-sub">
          Add an exam first, then log its mocks here. <Link to="/exams#add">Add an exam</Link>
        </p>
      </div>
    );

  const exam = exams.find((e) => e.id === examId);
  const list = mocks.filter((m) => m.exam_id === examId).slice().reverse();
  const vals = list.map(toPct);
  const target = Number(exam?.mock_target ?? 70);

  const del = async (m) => {
    if (!window.confirm(`Delete ${m.name || 'this mock'} (${m.score} / ${m.max_marks})?`)) return;
    if (await act(() => api.del(`/mocks/${m.id}`), 'Mock deleted')) load();
  };

  // Section accuracy: average per section name across this exam's mocks.
  const secMap = new Map();
  for (const m of list) {
    for (const s of m.sections || []) {
      const cur = secMap.get(s.name) || { sum: 0, n: 0 };
      cur.sum += Number(s.accuracy);
      cur.n++;
      secMap.set(s.name, cur);
    }
  }
  const sections = [...secMap.entries()].map(([name, v]) => ({ name, pct: Math.round(v.sum / v.n) }));
  const weakest = sections.length > 1 ? sections.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;

  const best = vals.length ? Math.max(...vals) : null;
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  const last = vals.length ? vals[vals.length - 1] : null;
  const diff = vals.length > 1 ? last - vals[vals.length - 2] : null;

  return (
    <>
      <div className="title-row">
        <div>
          <h1 className="page-title">Mock tests</h1>
          <p className="page-sub">Log every mock to see the trend, your best score and the sections dragging you down.</p>
        </div>
        <ExamChips exams={exams} value={examId} onChange={(id) => setParams({ exam: id })} />
      </div>

      <MockForm key={examId} exams={exams} examId={examId} onSaved={load} />

      <div className="row stretch">
        <section className="card" style={{ flex: '3 1 460px' }}>
          <div className="card-head">
            <h2 className="sec-title">{exam ? shortName(exam.name) : ''} score trend</h2>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#56627E' }}>
              dashed line = your target {target}{' '}
              <button type="button" className="link-btn" onClick={() => setTargetOpen(true)}>
                change
              </button>
            </span>
          </div>
          {vals.length ? <TrendChart vals={vals} target={target} name={exam?.name} /> : <p className="empty">Log the first mock for {exam?.name} and the line starts here.</p>}
        </section>
        <section style={{ flex: '2 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
            {[
              { label: 'Best', value: best ?? '–', bg: '#D3F3CD' },
              { label: 'Average', value: avg ?? '–', bg: '#FFFFFF' },
              { label: 'Last', value: last === null ? '–' : `${last}${diff === null ? '' : diff >= 0 ? ' +' + diff : ' ' + diff}`, bg: '#FFE97A' }
            ].map((s) => (
              <div key={s.label} style={{ background: s.bg, border: '2px solid #1F2A44', borderRadius: 12, padding: '10px 12px' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#3D4866' }}>{s.label}</div>
                <div className="hand" style={{ fontSize: 44, fontWeight: 700, lineHeight: 1 }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>
          <div className="card" style={{ padding: '14px 16px', gap: 7, flex: 1 }}>
            <h2 className="sec-title" style={{ fontSize: 28 }}>
              Section accuracy
            </h2>
            {sections.length ? (
              <>
                {sections.map((s) => (
                  <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ flex: 'none', width: 96, fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.name}>
                      {s.name}
                    </span>
                    <div className="bar md" style={{ flex: 1 }}>
                      <span style={{ width: `${s.pct}%`, background: s.pct < 50 ? '#F06595' : '#4DABF7' }} />
                    </div>
                    <span style={{ flex: 'none', width: 36, textAlign: 'right', fontSize: 13, fontWeight: 800 }}>{s.pct}%</span>
                  </div>
                ))}
                {weakest && (
                  <div className="hand" style={{ fontSize: 22, fontWeight: 700, color: '#B4235A' }}>
                    Weakest: {weakest.name}. Plan 3 sessions on it this week.
                  </div>
                )}
              </>
            ) : (
              <p className="small-note">Add section-wise accuracy when you log a mock (optional) to see your weak areas here.</p>
            )}
          </div>
        </section>
      </div>

      <section className="card" style={{ padding: '18px 20px 8px' }}>
        <h2 className="sec-title">All mocks</h2>
        {mocks.length ? (
          <div className="t-wrap">
            <table className="t" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '14%' }}>Date</th>
                  <th scope="col" style={{ width: '16%' }}>Exam</th>
                  <th scope="col" style={{ width: '22%' }}>Test</th>
                  <th scope="col" style={{ width: '16%' }}>Score</th>
                  <th scope="col" style={{ width: '14%' }}>Accuracy</th>
                  <th scope="col" style={{ width: '18%' }}>Time</th>
                </tr>
              </thead>
              <tbody>
                {(showAll ? mocks : mocks.slice(0, 10)).map((m) => (
                  <tr key={m.id} className="hover-row">
                    <td style={{ fontWeight: 700 }}>{fmtDayMonth(m.taken_on)}</td>
                    <td>
                      <span className="tag" style={{ background: color(m.exam_color).bg, fontSize: 13, padding: '2px 8px' }}>
                        {shortName(m.exam_name)}
                      </span>
                    </td>
                    <td>{m.name || <span className="muted">—</span>}</td>
                    <td style={{ fontWeight: 800 }}>
                      {m.score} / {m.max_marks}
                    </td>
                    <td>{m.accuracy === null ? <span className="muted">—</span> : `${m.accuracy}%`}</td>
                    <td>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ flex: 1 }}>{m.time_minutes ? hm(m.time_minutes) : <span className="muted">—</span>}</span>
                        <button type="button" className="x-btn" aria-label="Delete mock" onClick={() => del(m)}>
                          ×
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {mocks.length > 10 && (
              <button type="button" className="link-btn" style={{ margin: '6px 12px 12px', fontSize: 14 }} onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer' : `Show all ${mocks.length} mocks`}
              </button>
            )}
          </div>
        ) : (
          <p className="empty" style={{ paddingBottom: 10 }}>
            No mocks logged yet.
          </p>
        )}
      </section>

      {targetOpen && exam && (
        <TargetModal
          exam={exam}
          onClose={() => setTargetOpen(false)}
          onSaved={async () => {
            await refreshExams();
          }}
        />
      )}
    </>
  );
}

function TrendChart({ vals, target, name }) {
  const lo = Math.max(0, Math.min(40, Math.floor((Math.min(...vals, target) - 10) / 20) * 20));
  const span = 100 - lo;
  const y = (v) => Math.round(200 - ((v - lo) / span) * 180);
  const n = vals.length;
  const x = (i) => Math.round(60 + (n === 1 ? 250 : i * (500 / (n - 1))));
  const ticks = [0, 1, 2, 3].map((i) => lo + (span / 3) * i).map((v) => Math.round(v));
  const pts = vals.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg viewBox="0 0 600 230" role="img" aria-label={`${name} mock scores in percent: ${vals.join(', ')}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {ticks.map((t, i) => (
        <g key={t}>
          <line x1="40" y1={y(t)} x2="580" y2={y(t)} stroke={i === 0 ? '#1F2A44' : '#E1EAF7'} strokeWidth={i === 0 ? 2 : 1.5} />
          <text x="30" y={y(t) + 4} textAnchor="end" fontSize="12" fill="#56627E">
            {t}
          </text>
        </g>
      ))}
      <line x1="40" y1={y(target)} x2="580" y2={y(target)} stroke="#B4235A" strokeWidth="2" strokeDasharray="8 6" />
      {n > 1 && <polyline points={pts} fill="none" stroke="#1F2A44" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {vals.map((v, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(v)} r="7" fill={i === n - 1 ? '#FFE97A' : '#FFFFFF'} stroke="#1F2A44" strokeWidth="2" />
          <text x={x(i)} y={y(v) - 14} textAnchor="middle" fontSize="13" fontWeight="800" fill="#1F2A44">
            {v}
          </text>
          {(n <= 12 || i % Math.ceil(n / 12) === 0 || i === n - 1) && (
            <text x={x(i)} y="222" textAnchor="middle" fontSize="12" fill="#56627E">
              M{i + 1}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

function MockForm({ exams, examId, onSaved }) {
  const act = useAction();
  const blank = { exam_id: examId ? String(examId) : '', name: '', taken_on: todayStr(), score: '', max_marks: '100', time_minutes: '', accuracy: '' };
  const [f, setF] = useState(blank);
  const [secOpen, setSecOpen] = useState(false);
  const [secs, setSecs] = useState([{ name: '', accuracy: '' }]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await act(() => api.post('/mocks', { ...f, sections: secOpen ? secs : [] }), 'Mock saved');
    setBusy(false);
    if (ok) {
      setF({ ...blank, exam_id: f.exam_id });
      setSecs([{ name: '', accuracy: '' }]);
      onSaved();
    }
  };

  return (
    <form onSubmit={save} aria-label="Log a mock test" style={{ background: '#FFE3C7', border: '2px solid #1F2A44', borderRadius: 14, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, alignItems: 'end' }}>
        <div className="field" style={{ gridColumn: 'span 2' }}>
          <label htmlFor="m-exam" style={{ fontSize: 12 }}>Exam</label>
          <select id="m-exam" className="input sm" value={f.exam_id} onChange={set('exam_id')} required>
            {exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-name" style={{ fontSize: 12 }}>Test name</label>
          <input id="m-name" className="input sm" value={f.name} onChange={set('name')} placeholder="Full mock #9" />
        </div>
        <div className="field">
          <label htmlFor="m-date" style={{ fontSize: 12 }}>Date</label>
          <input id="m-date" type="date" className="input sm" value={f.taken_on} max={todayStr()} onChange={set('taken_on')} required />
        </div>
        <div className="field">
          <label htmlFor="m-score" style={{ fontSize: 12 }}>Score</label>
          <input id="m-score" type="number" step="any" className="input sm" value={f.score} onChange={set('score')} placeholder="72" required />
        </div>
        <div className="field">
          <label htmlFor="m-max" style={{ fontSize: 12 }}>Out of</label>
          <input id="m-max" type="number" step="any" min="1" className="input sm" value={f.max_marks} onChange={set('max_marks')} required />
        </div>
        <div className="field">
          <label htmlFor="m-acc" style={{ fontSize: 12 }}>Accuracy %</label>
          <input id="m-acc" type="number" min="0" max="100" step="any" className="input sm" value={f.accuracy} onChange={set('accuracy')} placeholder="78" />
        </div>
        <div className="field">
          <label htmlFor="m-time" style={{ fontSize: 12 }}>Time (min)</label>
          <input id="m-time" type="number" min="1" className="input sm" value={f.time_minutes} onChange={set('time_minutes')} placeholder="180" />
        </div>
        <button className="btn primary" style={{ fontSize: 15, padding: '10px 14px' }} disabled={busy}>
          {busy ? 'Saving…' : 'Save mock'}
        </button>
      </div>
      {secOpen ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 800 }}>Section accuracy</span>
          {secs.map((s, i) => (
            <span key={i} style={{ display: 'flex', gap: 4 }}>
              <input
                className="input sm"
                style={{ width: 130 }}
                aria-label={`Section ${i + 1} name`}
                placeholder="Networks"
                value={s.name}
                onChange={(e) => setSecs((a) => a.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              />
              <input
                className="input sm"
                style={{ width: 70 }}
                type="number"
                min="0"
                max="100"
                aria-label={`Section ${i + 1} accuracy percent`}
                placeholder="%"
                value={s.accuracy}
                onChange={(e) => setSecs((a) => a.map((x, j) => (j === i ? { ...x, accuracy: e.target.value } : x)))}
              />
            </span>
          ))}
          <button type="button" className="link-btn" onClick={() => setSecs((a) => [...a, { name: '', accuracy: '' }])}>
            + section
          </button>
          <button type="button" className="link-btn danger" onClick={() => setSecOpen(false)}>
            remove
          </button>
        </div>
      ) : (
        <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setSecOpen(true)}>
          + add section-wise accuracy (optional)
        </button>
      )}
    </form>
  );
}

function TargetModal({ exam, onClose, onSaved }) {
  const act = useAction();
  const [v, setV] = useState(String(exam.mock_target ?? 70));
  const save = async (e) => {
    e.preventDefault();
    if (await act(() => api.put(`/exams/${exam.id}`, { mock_target: v }), 'Target updated')) {
      await onSaved();
      onClose();
    }
  };
  return (
    <Modal title={`Target for ${shortName(exam.name)}`} onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="field">
          <label htmlFor="tg">Target score (% of max marks)</label>
          <input id="tg" type="number" min="1" max="100" className="input" value={v} onChange={(e) => setV(e.target.value)} required />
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
