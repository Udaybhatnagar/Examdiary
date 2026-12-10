import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, fileUrl } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { COLOR_KEYS, color, pct } from '../lib/colors.js';
import { daysLeft, fmtDM, fmtDate } from '../lib/dates.js';
import { Bar, Loading } from '../components/ui.jsx';

const STATUS_LABEL = { applied: 'Applied', not_applied: 'Not applied', done: 'Done' };

export default function Exams() {
  const { exams } = useApp();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const editId = params.get('edit');

  const counts = useMemo(() => {
    const c = { all: 0, applied: 0, not_applied: 0, done: 0 };
    for (const e of exams || []) {
      c.all++;
      c[e.status]++;
    }
    return c;
  }, [exams]);

  if (!exams) return <Loading />;
  const shown = exams.filter((e) => filter === 'all' || e.status === filter);
  const chips = [
    ['all', `All ${counts.all}`],
    ['applied', `Applied ${counts.applied}`],
    ['not_applied', `Not applied ${counts.not_applied}`],
    ...(counts.done ? [['done', `Done ${counts.done}`]] : [])
  ];
  const editing = editId ? exams.find((e) => String(e.id) === editId) : null;

  return (
    <>
      <div className="title-row">
        <div>
          <h1 className="page-title">My exams</h1>
          <p className="page-sub">Every exam you're preparing for, closest first. Days left update by themselves each morning.</p>
        </div>
        <div role="group" aria-label="Filter exams" className="pills">
          {chips.map(([id, label]) => (
            <button key={id} type="button" className={'pill' + (filter === id ? ' on' : '')} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="row top">
        <section aria-label="Exam cards" style={{ flex: '999 1 560px', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 22, alignContent: 'start' }}>
          {shown.map((e) => (
            <ExamCard key={e.id} exam={e} />
          ))}
          {!shown.length && (
            <p className="empty">{exams.length ? 'No exams match this filter.' : 'No exams yet. Add your first one with the form →'}</p>
          )}
        </section>
        <ExamForm key={editing ? 'edit-' + editing.id : 'new'} exam={editing} />
      </div>
    </>
  );
}

function ExamCard({ exam: e }) {
  const c = color(e.color);
  const d = daysLeft(e.exam_date);
  const p = pct(e.topics_done, e.topics_total);
  const meta = [e.conducted_by, e.mode, e.discipline].filter(Boolean).join(' · ');
  const k1 = e.status === 'applied' ? (e.applied_on ? `Applied on ${fmtDM(e.applied_on)}` : 'Applied') : `Form closes: ${e.form_last_date ? fmtDM(e.form_last_date) : '+ add date'}`;
  const k2 = `Admit card: ${e.admit_card_date ? fmtDM(e.admit_card_date) : '+ add date'}`;
  return (
    <article style={{ background: '#FFFFFF', border: '2px solid #1F2A44', borderRadius: 14, overflow: 'hidden', boxShadow: '4px 4px 0 rgba(31,42,68,0.18)' }}>
      <div style={{ height: 12, background: c.bg, borderBottom: '2px solid #1F2A44' }} />
      <div style={{ padding: '14px 18px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, borderBottom: '2px solid #F2A0A0', paddingBottom: 6 }}>
          <h2 className="hand" style={{ margin: 0, fontSize: 32, fontWeight: 700, lineHeight: 1 }}>
            <Link to={`/exams/${e.id}`} style={{ color: '#1F2A44', textDecoration: 'none' }}>
              {e.name}
            </Link>
          </h2>
          <span className={'status ' + e.status}>{STATUS_LABEL[e.status]}</span>
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#56627E' }}>{meta || 'Add who conducts it, the paper and the mode'}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span className="hand" style={{ fontSize: 52, fontWeight: 700, lineHeight: 0.85 }}>
              {d === null ? '?' : Math.abs(d)}
            </span>
            <span className="hand" style={{ fontSize: 22, fontWeight: 700 }}>
              {d === null ? 'date not set' : d < 0 ? 'days ago' : d === 1 ? 'day left' : 'days left'}
            </span>
          </span>
          <span style={{ fontSize: 14, fontWeight: 800 }}>{fmtDate(e.exam_date)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 13, fontWeight: 600 }}>
          <span>{k1}</span>
          <span style={{ color: '#56627E' }}>{k2}</span>
        </div>
        <Bar value={p} ink={c.ink} size="md" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 700, color: '#56627E' }}>
          <span>Syllabus {p}% done</span>
          <span style={{ display: 'flex', gap: 14 }}>
            {e.syllabus_file_id ? (
              <a href={fileUrl(e.syllabus_file_id)} target="_blank" rel="noreferrer" style={{ fontWeight: 800 }}>
                Syllabus PDF
              </a>
            ) : (
              <Link to={`/syllabus?exam=${e.id}`} style={{ fontWeight: 800 }}>
                Syllabus
              </Link>
            )}
            <Link to={`/exams/${e.id}`} style={{ fontWeight: 800 }}>
              Open
            </Link>
          </span>
        </div>
      </div>
    </article>
  );
}

const EMPTY = {
  name: '',
  conducted_by: '',
  discipline: '',
  mode: '',
  exam_date: '',
  form_last_date: '',
  admit_card_date: '',
  result_date: '',
  website: '',
  color: 'blue',
  notes: ''
};

function ExamForm({ exam }) {
  const { refreshExams, notify } = useApp();
  const act = useAction();
  const navigate = useNavigate();
  const [f, setF] = useState(() => (exam ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, exam[k] ?? ''])) : { ...EMPTY }));
  const [pdf, setPdf] = useState(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (exam) document.getElementById('add')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [exam]);

  const pickPdf = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return notify('The syllabus must be a PDF', 'error');
    if (file.size > 20 * 1024 * 1024) return notify('PDF is larger than 20 MB', 'error');
    setPdf(file);
  };

  const save = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    const saved = await act(async () => {
      const out = exam ? await api.put(`/exams/${exam.id}`, f) : await api.post('/exams', f);
      if (pdf) {
        const fd = new FormData();
        fd.append('file', pdf);
        await api.post(`/exams/${out.id}/syllabus`, fd);
      }
      await refreshExams();
      return out;
    }, exam ? 'Exam updated' : 'Exam added. The countdown has started!');
    setBusy(false);
    if (!saved) return;
    if (exam) navigate(`/exams/${exam.id}`);
    else {
      setF({ ...EMPTY });
      setPdf(null);
    }
  };

  const cancel = () => {
    if (exam) navigate('/exams');
    else {
      setF({ ...EMPTY });
      setPdf(null);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${exam.name}? Its syllabus checklist, cutoffs and mocks are deleted too. Files stay in the library.`)) return;
    const ok = await act(() => api.del(`/exams/${exam.id}`), 'Exam deleted');
    if (ok) {
      await refreshExams();
      navigate('/exams');
    }
  };

  return (
    <section id="add" aria-labelledby="add-title" className="card raised" style={{ flex: '1 1 340px', padding: 20, gap: 14, scrollMarginTop: 20 }}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 id="add-title" className="hand" style={{ margin: 0, fontSize: 36, fontWeight: 700, lineHeight: 1 }}>
          {exam ? `Edit ${exam.name}` : 'Add a new exam'}
        </h2>
        <div className="field">
          <label htmlFor="x-name">Exam name</label>
          <input id="x-name" className="input" required value={f.name} onChange={set('name')} placeholder="e.g. GATE CS 2027" />
        </div>
        <div className="field">
          <label htmlFor="x-body">Conducted by</label>
          <input id="x-body" className="input" value={f.conducted_by} onChange={set('conducted_by')} placeholder="e.g. IIT Roorkee, NTA, BARC" />
        </div>
        <div className="grid2">
          <div className="field">
            <label htmlFor="x-disc">Paper / branch</label>
            <input id="x-disc" className="input" value={f.discipline} onChange={set('discipline')} placeholder="Computer Science" />
          </div>
          <div className="field">
            <label htmlFor="x-mode">Mode</label>
            <input id="x-mode" className="input" value={f.mode} onChange={set('mode')} placeholder="CBT" list="modes" />
            <datalist id="modes">
              <option value="CBT" />
              <option value="Written test" />
              <option value="Online + interview" />
            </datalist>
          </div>
        </div>
        <div className="grid2">
          <div className="field">
            <label htmlFor="x-date">Exam date</label>
            <input id="x-date" className="input" type="date" value={f.exam_date} onChange={set('exam_date')} />
          </div>
          <div className="field">
            <label htmlFor="x-last">Form last date</label>
            <input id="x-last" className="input" type="date" value={f.form_last_date} onChange={set('form_last_date')} />
          </div>
          <div className="field">
            <label htmlFor="x-admit">Admit card</label>
            <input id="x-admit" className="input" type="date" value={f.admit_card_date} onChange={set('admit_card_date')} />
          </div>
          <div className="field">
            <label htmlFor="x-result">Result</label>
            <input id="x-result" className="input" type="date" value={f.result_date} onChange={set('result_date')} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="x-site">Official website</label>
          <input id="x-site" className="input" type="url" value={f.website} onChange={set('website')} placeholder="https://" />
        </div>
        <div className="field">
          <span className="lbl">Syllabus PDF</span>
          <label
            htmlFor="x-pdf"
            className={'dropzone' + (over ? ' over' : '')}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              pickPdf(e.dataTransfer.files[0]);
            }}
          >
            <span className="hand" style={{ fontSize: 24 }}>
              {pdf ? pdf.name : exam?.syllabus_name ? 'Drop a new PDF to replace it' : 'Drop the PDF here'}
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#56627E' }}>
              {pdf ? 'Uploads when you save' : exam?.syllabus_name ? `Current: ${exam.syllabus_name}` : 'or click to browse, up to 20 MB'}
            </span>
          </label>
          <input id="x-pdf" ref={fileRef} type="file" accept="application/pdf" className="sr-only" onChange={(e) => pickPdf(e.target.files[0])} />
        </div>
        <div>
          <span className="lbl">Sticky note colour</span>
          <div role="group" aria-label="Sticky note colour" style={{ display: 'flex', gap: 10 }}>
            {COLOR_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={color(k).label}
                aria-pressed={f.color === k}
                onClick={() => setF((p) => ({ ...p, color: k }))}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  cursor: 'pointer',
                  background: color(k).bg,
                  border: f.color === k ? '3px solid #1F2A44' : '2px solid #9AA3BA',
                  boxShadow: f.color === k ? 'inset 0 0 0 3px #FFFFFF' : 'none'
                }}
              />
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="x-notes">Notes</label>
          <textarea id="x-notes" className="input" rows={3} value={f.notes} onChange={set('notes')} placeholder="Eligibility, exam pattern, anything to remember" />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn primary big" style={{ flex: 1 }} disabled={busy}>
            {busy ? 'Saving…' : 'Save exam'}
          </button>
          <button type="button" className="btn big" onClick={cancel}>
            Cancel
          </button>
        </div>
        {exam && (
          <button type="button" className="link-btn danger" style={{ alignSelf: 'flex-start' }} onClick={remove}>
            Delete this exam
          </button>
        )}
      </form>
    </section>
  );
}
