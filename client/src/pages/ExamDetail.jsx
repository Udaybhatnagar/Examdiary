import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fileSize, fileUrl } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { color, colorFor, pct, shortName } from '../lib/colors.js';
import { daysLeft, fmtDM, fmtDate, fmtDateDay, fromTimestamp, todayStr, weeksDays } from '../lib/dates.js';
import { Bar, Clip, FileIcon, Loading } from '../components/ui.jsx';

const STEPS = [
  ['notification_date', 'Notification'],
  ['form_last_date', 'Form last date'],
  ['admit_card_date', 'Admit card'],
  ['exam_date', 'Exam day'],
  ['result_date', 'Result']
];

export default function ExamDetail() {
  const { id } = useParams();
  const { refreshExams } = useApp();
  const act = useAction();
  const [exam, setExam] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback(
    () =>
      api
        .get(`/exams/${id}`)
        .then((x) => {
          setExam(x);
          setErr(null);
        })
        .catch((e) => setErr(e.message)),
    [id]
  );
  useEffect(() => {
    load();
  }, [load]);

  if (err)
    return (
      <div>
        <h1 className="page-title">Exam not found</h1>
        <p className="page-sub">
          <Link to="/exams">Back to my exams</Link>
        </p>
      </div>
    );
  if (!exam) return <Loading />;

  const c = color(exam.color);
  const d = daysLeft(exam.exam_date);
  const today = todayStr();
  const update = async (patch, msg) => {
    const out = await act(() => api.put(`/exams/${exam.id}`, patch), msg);
    if (out) {
      await load();
      refreshExams();
    }
  };

  return (
    <>
      <nav aria-label="Breadcrumb" style={{ fontSize: 14, fontWeight: 700, color: '#56627E' }}>
        <Link to="/exams" style={{ fontWeight: 800 }}>
          My exams
        </Link>{' '}
        / {exam.name}
      </nav>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'center' }}>
        <div className="sticky" style={{ flex: 'none', width: 230, background: c.bg, transform: 'rotate(-2deg)', boxShadow: '0 10px 16px rgba(31,42,68,0.16)', padding: '22px 20px' }}>
          <span className="tape" style={{ width: 80, marginLeft: -40, transform: 'rotate(3deg)' }} aria-hidden="true" />
          <span className="hand" style={{ fontSize: 96, fontWeight: 700, lineHeight: 0.85 }}>
            {d === null ? '?' : Math.abs(d)}
          </span>
          <span className="hand" style={{ fontSize: 30, fontWeight: 700, lineHeight: 1 }}>
            {d === null ? 'set the exam date' : d < 0 ? 'days ago' : d === 1 ? 'day left' : 'days left'}
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#3D4866' }}>
            {exam.exam_date ? `${d >= 0 ? weeksDays(d) + ' · ' : ''}${fmtDateDay(exam.exam_date)}` : 'Add it in Key dates below'}
          </span>
        </div>
        <div style={{ flex: '1 1 400px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h1 className="hand" style={{ margin: 0, fontSize: 58, fontWeight: 700, lineHeight: 1 }}>
            {exam.name}
          </h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 22px', fontSize: 14, fontWeight: 600 }}>
            {exam.conducted_by && (
              <span>
                <strong>Conducted by</strong> {exam.conducted_by}
              </span>
            )}
            {exam.discipline && (
              <span>
                <strong>Paper</strong> {exam.discipline}
              </span>
            )}
            {exam.mode && (
              <span>
                <strong>Mode</strong> {exam.mode}
              </span>
            )}
            <span>
              <strong>Official site</strong>{' '}
              {exam.website ? (
                <a href={exam.website} target="_blank" rel="noreferrer" style={{ fontWeight: 800 }}>
                  {exam.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </a>
              ) : (
                <Link to={`/exams?edit=${exam.id}#add`} style={{ fontWeight: 800 }}>
                  + add link
                </Link>
              )}
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6, alignItems: 'center' }}>
            {exam.status === 'applied' ? (
              <button type="button" className="btn" onClick={() => update({ status: 'not_applied', applied_on: null }, 'Marked as not applied')}>
                Applied{exam.applied_on ? ` on ${fmtDM(exam.applied_on)}` : ''} · undo
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={() => update({ status: 'applied', applied_on: today }, 'Marked as applied')}>
                Mark as applied
              </button>
            )}
            {d !== null && d < 0 && exam.status !== 'done' && (
              <button type="button" className="btn" onClick={() => update({ status: 'done' }, 'Exam marked as done. Well played!')}>
                Mark exam as done
              </button>
            )}
            <Link to={`/exams?edit=${exam.id}#add`} className="btn">
              Edit exam
            </Link>
            <Link to={`/mocks?exam=${exam.id}`} className="btn">
              Log a mock
            </Link>
          </div>
        </div>
      </div>

      <KeyDates exam={exam} ink={c.ink} today={today} onSave={(k, v) => update({ [k]: v || null }, 'Date saved')} />

      <div className="row top">
        <SyllabusCard exam={exam} ink={c.ink} onChanged={() => (load(), refreshExams())} />
        <CutoffsCard exam={exam} onSaved={load} />
      </div>

      <div className="row top">
        <section aria-labelledby="fl" className="card" style={{ flex: '1 1 380px', gap: 6 }}>
          <div className="card-head">
            <h2 id="fl" className="sec-title">
              Files for this exam
            </h2>
            <Link to={`/library?exam=${exam.id}`} style={{ fontSize: 14, fontWeight: 800 }}>
              Upload
            </Link>
          </div>
          {exam.files.length ? (
            exam.files.map((f) => (
              <a key={f.id} className="dashed-row" href={fileUrl(f.id)} target="_blank" rel="noreferrer">
                <Clip />
                <span className="grow">{f.title}</span>
                <span className="tag" style={{ background: colorFor(f.kind).bg }}>
                  {f.kind}
                </span>
              </a>
            ))
          ) : (
            <p className="small-note">No files yet. Upload previous papers, cutoff notices and the notification.</p>
          )}
        </section>
        <ExamNotes exam={exam} onSave={(notes) => update({ notes }, 'Notes saved')} />
      </div>
    </>
  );
}

function KeyDates({ exam, ink, today, onSave }) {
  const [editing, setEditing] = useState(null);
  return (
    <section aria-labelledby="kd" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 id="kd" className="sec-title lg">
        Key dates
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8, position: 'relative' }}>
        <div aria-hidden="true" style={{ position: 'absolute', left: '10%', right: '10%', top: 13, height: 2, background: '#1F2A44' }} />
        {STEPS.map(([k, label]) => {
          const v = exam[k];
          const filled = v && (k === 'exam_date' || v <= today);
          return (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center', position: 'relative' }}>
              <span style={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid #1F2A44', background: filled ? ink : '#FFFFFF' }} />
              <span style={{ fontSize: 14, fontWeight: 800 }}>{label}</span>
              {editing === k ? (
                <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <label className="sr-only" htmlFor={'kd-' + k}>
                    {label} date
                  </label>
                  <input
                    id={'kd-' + k}
                    type="date"
                    className="input sm"
                    style={{ width: 150 }}
                    autoFocus
                    defaultValue={v || ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        onSave(k, e.target.value);
                        setEditing(null);
                      }
                    }}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                  />
                  {v && (
                    <button type="button" className="x-btn" style={{ opacity: 1 }} aria-label={`Clear ${label}`} onClick={() => (onSave(k, null), setEditing(null))}>
                      ×
                    </button>
                  )}
                </span>
              ) : (
                <button
                  type="button"
                  className="hand"
                  onClick={() => setEditing(k)}
                  style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 22, fontWeight: 700, color: v ? '#1F2A44' : '#7B859F', padding: 0 }}
                  aria-label={v ? `${label}: ${fmtDate(v)}, change` : `Add ${label} date`}
                >
                  {v ? fmtDate(v) : '+ add date'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SyllabusCard({ exam, ink, onChanged }) {
  const act = useAction();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const p = pct(exam.topics_done, exam.topics_total);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    const fd = new FormData();
    fd.append('file', file);
    const ok = await act(() => api.post(`/exams/${exam.id}/syllabus`, fd), 'Syllabus PDF saved');
    setBusy(false);
    if (ok) onChanged();
  };
  return (
    <section aria-labelledby="sy" className="card" style={{ flex: '1 1 380px', gap: 10 }}>
      <div className="card-head">
        <h2 id="sy" className="sec-title">
          Syllabus · {p}% done
        </h2>
        <Link to={`/syllabus?exam=${exam.id}`} style={{ fontSize: 14, fontWeight: 800 }}>
          Open checklist
        </Link>
      </div>
      <input ref={ref} type="file" accept="application/pdf" className="sr-only" aria-label="Upload syllabus PDF" onChange={(e) => upload(e.target.files[0])} />
      {exam.syllabus_file_id ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: '#FFFEF7', border: '2px dashed #9AA3BA', borderRadius: 10 }}>
          <FileIcon />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 800, overflowWrap: 'anywhere' }}>{exam.syllabus_name}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#56627E' }}>
              PDF · {fileSize(exam.syllabus_size)} · added {fmtDM(fromTimestamp(exam.syllabus_added))}
            </span>
          </span>
          <a href={fileUrl(exam.syllabus_file_id)} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 800 }}>
            View
          </a>
          <button type="button" className="link-btn" onClick={() => ref.current.click()} disabled={busy}>
            {busy ? 'Uploading…' : 'Replace'}
          </button>
        </div>
      ) : (
        <button type="button" className="dropzone" onClick={() => ref.current.click()} disabled={busy}>
          <span className="hand" style={{ fontSize: 24 }}>
            {busy ? 'Uploading…' : 'Upload the syllabus PDF'}
          </span>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#56627E' }}>Stored safely in your database, up to 20 MB</span>
        </button>
      )}
      {exam.subjects.length ? (
        exam.subjects.map((s) => {
          const sp = pct(s.done, s.total);
          return (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ flex: 'none', width: 170, fontSize: 14, fontWeight: 700 }}>{s.name}</span>
              <Bar value={sp} ink={ink} size="md" style={{ flex: 1 }} />
              <span style={{ flex: 'none', width: 40, textAlign: 'right', fontSize: 13, fontWeight: 800 }}>{sp}%</span>
            </div>
          );
        })
      ) : (
        <p className="small-note">
          No topics yet. <Link to={`/syllabus?exam=${exam.id}`}>Open the checklist</Link> and paste the syllabus to start ticking.
        </p>
      )}
    </section>
  );
}

const blankRow = (year) => ({ year, general: '', obc: '', sc_st: '', target: '' });

function CutoffsCard({ exam, onSaved }) {
  const act = useAction();
  const thisYear = new Date().getFullYear();
  const placeholder = [1, 2, 3, 4].map((i) => blankRow(thisYear - i));
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState([]);
  const view = exam.cutoffs.length ? exam.cutoffs : placeholder;

  const start = () => {
    setRows((exam.cutoffs.length ? exam.cutoffs : placeholder).map((r) => ({ ...r })));
    setEditing(true);
  };
  const setCell = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    const keep = rows.filter((r) => r.general || r.obc || r.sc_st || r.target);
    const ok = await act(() => api.put(`/exams/${exam.id}/cutoffs`, { rows: keep }), 'Cutoffs saved');
    if (ok) {
      setEditing(false);
      onSaved();
    }
  };

  const nums = exam.cutoffs
    .map((r) => ({ year: r.year, v: parseFloat(r.general) }))
    .filter((r) => Number.isFinite(r.v))
    .sort((a, b) => a.year - b.year);
  let trend = null;
  if (nums.length >= 2) {
    const first = nums[0];
    const last = nums[nums.length - 1];
    const step = (last.v - first.v) / (nums.length - 1);
    const need = Math.max(last.v, Math.ceil(last.v + step));
    const min = Math.min(...nums.map((n) => n.v));
    const max = Math.max(...nums.map((n) => n.v));
    const pts = nums.map((n, i) => `${10 + (i * 140) / (nums.length - 1)},${max === min ? 20 : 34 - ((n.v - min) / (max - min)) * 28}`).join(' ');
    trend = { first, last, need, pts };
  }

  const cell = (v) => (v ? <span style={{ fontWeight: 700 }}>{v}</span> : <span style={{ color: '#7B859F' }}>add</span>);

  return (
    <section aria-labelledby="co" className="card" style={{ flex: '1 1 380px', gap: 10 }}>
      <div className="card-head">
        <h2 id="co" className="sec-title">
          Previous year cutoffs
        </h2>
        {editing ? (
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="button" className="btn sm primary" onClick={save}>
              Save
            </button>
          </span>
        ) : (
          <button type="button" className="btn sm" onClick={start}>
            Edit
          </button>
        )}
      </div>
      <div className="t-wrap">
        <table className="t" style={{ minWidth: 360 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '20%' }}>Year</th>
              <th scope="col" style={{ width: '20%' }}>General</th>
              <th scope="col" style={{ width: '20%' }}>OBC</th>
              <th scope="col" style={{ width: '20%' }}>SC / ST</th>
              <th scope="col" style={{ width: '20%' }}>Your target</th>
            </tr>
          </thead>
          <tbody>
            {editing
              ? rows.map((r, i) => (
                  <tr key={i}>
                    {['year', 'general', 'obc', 'sc_st', 'target'].map((k) => (
                      <td key={k} style={{ padding: '6px 4px' }}>
                        <input
                          className="input sm"
                          aria-label={`${k === 'sc_st' ? 'SC/ST' : k} ${r.year || ''}`}
                          inputMode={k === 'year' ? 'numeric' : 'decimal'}
                          value={r[k]}
                          onChange={(e) => setCell(i, k, e.target.value)}
                          style={{ padding: '6px 8px', fontWeight: k === 'year' ? 800 : 600 }}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              : view.map((r) => (
                  <tr key={r.year}>
                    <th scope="row" style={{ fontWeight: 800 }}>
                      {r.year}
                    </th>
                    <td>{cell(r.general)}</td>
                    <td>{cell(r.obc)}</td>
                    <td>{cell(r.sc_st)}</td>
                    <td style={{ fontWeight: 800, color: '#B4235A' }}>{r.target || (r === view[0] ? 'add' : <br />)}</td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {editing ? (
        <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setRows((rs) => [blankRow(''), ...rs])}>
          + add a year
        </button>
      ) : trend ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <svg width="160" height="40" viewBox="0 0 160 40" role="img" aria-label={`General cutoff trend from ${trend.first.v} to ${trend.last.v}`}>
            <polyline points={trend.pts} fill="none" stroke="#1F2A44" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <p className="small-note">
            General cutoff went from {trend.first.v} ({trend.first.year}) to {trend.last.v} ({trend.last.year}). Marks needed this year: about{' '}
            <strong style={{ color: '#B4235A' }}>{trend.need}</strong>.
          </p>
        </div>
      ) : (
        <p className="small-note">Type marks from the official notice. Once two years are in, a trend line and "marks needed" appear here.</p>
      )}
    </section>
  );
}

function ExamNotes({ exam, onSave }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(exam.notes);
  useEffect(() => setText(exam.notes), [exam.notes]);
  return (
    <section aria-labelledby="nt" className="sticky" style={{ flex: '1 1 380px', minWidth: 0, background: '#FFF6B8', transform: 'rotate(0.6deg)', padding: '18px 20px', gap: 6 }}>
      <div className="card-head">
        <h2 id="nt" className="sec-title">
          My notes for {shortName(exam.name)}
        </h2>
        {!editing && (
          <button type="button" className="link-btn" style={{ fontSize: 14 }} onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </div>
      {editing ? (
        <>
          <label className="sr-only" htmlFor="exam-notes">
            Notes for {exam.name}
          </label>
          <textarea
            id="exam-notes"
            className="hand"
            autoFocus
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{ width: '100%', fontSize: 24, lineHeight: 1.25, background: 'rgba(255,255,255,0.55)', border: '2px dashed #1F2A44', borderRadius: 8, padding: 8, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn sm primary" onClick={() => (onSave(text), setEditing(false))}>
              Save
            </button>
            <button type="button" className="btn sm" onClick={() => (setText(exam.notes), setEditing(false))}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <p className="hand" style={{ margin: 0, fontSize: 24, lineHeight: 1.25, whiteSpace: 'pre-line', color: exam.notes ? '#1F2A44' : '#56627E' }}>
          {exam.notes || 'Eligibility, pattern, strategy… jot anything you want to remember about this exam.'}
        </p>
      )}
      <Link to="/notes" style={{ fontSize: 14, fontWeight: 800 }}>
        All notes
      </Link>
    </section>
  );
}
