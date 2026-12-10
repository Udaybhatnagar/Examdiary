import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, fileSize, fileUrl } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { BAR_INKS, color, pct } from '../lib/colors.js';
import { addDays, daysLeft, fmtDM, fromTimestamp, todayStr } from '../lib/dates.js';
import { Bar, ExamChips, FileIcon, InlineAdd, Loading, Modal } from '../components/ui.jsx';

const EXAMPLE = `Operating systems: Processes, CPU scheduling, Deadlock
Databases
- ER model
- SQL
- Normalisation`;

export default function Syllabus() {
  const { exams, refreshExams } = useApp();
  const act = useAction();
  const [params, setParams] = useSearchParams();
  const [subjects, setSubjects] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [modal, setModal] = useState(null);
  const pdfRef = useRef(null);

  const examId = useMemo(() => {
    if (!exams?.length) return null;
    const fromUrl = params.get('exam');
    if (fromUrl && exams.some((e) => String(e.id) === fromUrl)) return Number(fromUrl);
    const next = exams.find((e) => e.exam_date && daysLeft(e.exam_date) >= 0) || exams[0];
    return next.id;
  }, [exams, params]);
  const exam = exams?.find((e) => e.id === examId);

  const load = useCallback(async () => {
    if (!examId) return;
    try {
      setSubjects(await api.get(`/exams/${examId}/subjects`));
    } catch {
      setSubjects([]);
    }
  }, [examId]);

  useEffect(() => {
    setSubjects(null);
    setShowAll(false);
    load();
  }, [load]);

  if (!exams) return <Loading />;
  if (!exams.length)
    return (
      <div>
        <h1 className="page-title">Syllabus checklist</h1>
        <p className="page-sub">
          Add an exam first, then paste its syllabus here. <Link to="/exams#add">Add an exam</Link>
        </p>
      </div>
    );

  const today = todayStr();
  const all = (subjects || []).flatMap((s) => s.topics);
  const total = all.length;
  const done = all.filter((t) => t.done).length;
  const overall = pct(done, total);
  const since = addDays(today, -13);
  const recent = all.filter((t) => t.done && t.done_day && t.done_day >= since).length;
  let pace;
  if (!total) pace = 'Paste the syllabus to start ticking topics off.';
  else if (done === total) pace = 'Every topic ticked. Time for revision rounds!';
  else if (!recent) pace = 'Tick topics as you finish them and your pace shows up here.';
  else {
    const need = Math.ceil((total - done) / (recent / 14));
    const dl = daysLeft(exam?.exam_date);
    if (dl === null) pace = `At this pace you finish in about ${need} days.`;
    else if (dl - need >= 0) pace = `At this pace you finish ${dl - need} day${dl - need === 1 ? '' : 's'} before the exam.`;
    else pace = `At this pace you need ${need - dl} more days than you have. Pick it up a little!`;
  }

  const setTopic = (topicId, patch) =>
    setSubjects((ss) => ss.map((s) => ({ ...s, topics: s.topics.map((t) => (t.id === topicId ? { ...t, ...patch } : t)) })));

  const toggle = async (t) => {
    setTopic(t.id, { done: !t.done, done_day: !t.done ? today : null });
    const ok = await act(() => api.patch(`/topics/${t.id}`, { done: !t.done, day: today }));
    if (!ok) setTopic(t.id, { done: t.done, done_day: t.done_day });
    refreshExams();
  };
  const addTopics = async (subjectId, text) => {
    const names = text.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
    const ok = await act(() => api.post(`/subjects/${subjectId}/topics`, { names }));
    if (ok) {
      await load();
      refreshExams();
    }
    return !!ok;
  };
  const delTopic = async (t) => {
    const ok = await act(() => api.del(`/topics/${t.id}`));
    if (ok) {
      await load();
      refreshExams();
    }
  };
  const renameSubject = async (s) => {
    const name = window.prompt('Rename subject', s.name);
    if (!name || name === s.name) return;
    if (await act(() => api.put(`/subjects/${s.id}`, { name }))) load();
  };
  const delSubject = async (s) => {
    if (!window.confirm(`Delete "${s.name}" and its ${s.topics.length} topics?`)) return;
    if (await act(() => api.del(`/subjects/${s.id}`), 'Subject deleted')) {
      await load();
      refreshExams();
    }
  };
  const uploadPdf = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    if (await act(() => api.post(`/exams/${examId}/syllabus`, fd), 'Syllabus PDF saved')) refreshExams();
  };

  const visible = showAll ? subjects || [] : (subjects || []).slice(0, 6);
  const hidden = showAll ? [] : (subjects || []).slice(6);
  const ink = color(exam?.color).ink;

  return (
    <>
      <div className="title-row">
        <div>
          <h1 className="page-title">Syllabus checklist</h1>
          <p className="page-sub">Tick topics as you finish them. Each exam keeps its own list and its own PDF.</p>
        </div>
        <ExamChips exams={exams} value={examId} onChange={(id) => setParams({ exam: id })} />
      </div>

      <div className="row stretch">
        <div className="card" style={{ flex: '2 1 420px', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20, padding: '18px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span className="hand" style={{ fontSize: 76, fontWeight: 700, lineHeight: 0.85 }}>
              {overall}%
            </span>
            <span className="hand" style={{ fontSize: 28, fontWeight: 700 }}>
              done
            </span>
          </div>
          <div style={{ flex: '1 1 220px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 15, fontWeight: 800 }}>
              {exam?.name} · {done} of {total} topics ticked
            </div>
            <Bar value={overall} ink={ink} size="lg" />
            <div className="small-note">{pace}</div>
          </div>
        </div>
        <div style={{ flex: '1 1 300px', minWidth: 0, background: '#FFFEF7', border: '2px dashed #9AA3BA', borderRadius: 14, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input ref={pdfRef} type="file" accept="application/pdf" className="sr-only" aria-label="Upload syllabus PDF" onChange={(e) => uploadPdf(e.target.files[0])} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <FileIcon size={24} />
            {exam?.syllabus_file_id ? (
              <>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 800, overflowWrap: 'anywhere' }}>{exam.syllabus_name}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#56627E' }}>
                    PDF · {fileSize(exam.syllabus_size)} · added {fmtDM(fromTimestamp(exam.syllabus_added))}
                  </span>
                </span>
                <a href={fileUrl(exam.syllabus_file_id)} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 800 }}>
                  View
                </a>
              </>
            ) : (
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 800 }}>No syllabus PDF yet</span>
                <button type="button" className="link-btn" onClick={() => pdfRef.current.click()}>
                  Upload the official PDF
                </button>
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn sm" onClick={() => setModal('paste')}>
              Paste topics list
            </button>
            <button type="button" className="btn sm" style={{ background: '#FFE97A' }} onClick={() => setModal('subject')}>
              + Add subject
            </button>
            {exam?.syllabus_file_id && (
              <button type="button" className="link-btn" onClick={() => pdfRef.current.click()}>
                Replace PDF
              </button>
            )}
          </div>
        </div>
      </div>

      {subjects === null ? (
        <Loading text="Loading topics…" />
      ) : !subjects.length ? (
        <div className="card" style={{ maxWidth: 620 }}>
          <h2 className="sec-title">No topics yet for {exam?.name}</h2>
          <p className="small-note">Copy the subjects and topics from the syllabus PDF and paste them in one go. Each subject gets its own card with checkboxes.</p>
          <button type="button" className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => setModal('paste')}>
            Paste topics list
          </button>
        </div>
      ) : (
        <section aria-label="Subjects" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 22 }}>
          {visible.map((s, i) => {
            const n = s.topics.filter((t) => t.done).length;
            return (
              <div key={s.id} className="card hover-row" style={{ padding: '16px 18px', gap: 6 }}>
                <div className="card-head">
                  <h2 className="hand" style={{ margin: 0, fontSize: 30, fontWeight: 700, lineHeight: 1 }}>
                    {s.name}
                  </h2>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#56627E' }}>
                    {n} / {s.topics.length}
                  </span>
                </div>
                <Bar value={pct(n, s.topics.length)} ink={BAR_INKS[i % BAR_INKS.length]} size="sm" style={{ marginBottom: 4 }} />
                {s.topics.map((t) => (
                  <div key={t.id} className="hover-row" style={{ display: 'flex', alignItems: 'center' }}>
                    <label className={'check sm' + (t.done ? ' done' : '')} style={{ flex: 1 }}>
                      <input type="checkbox" checked={t.done} onChange={() => toggle(t)} />
                      <span className="txt">{t.name}</span>
                    </label>
                    <button type="button" className="x-btn" aria-label={`Delete topic ${t.name}`} onClick={() => delTopic(t)}>
                      ×
                    </button>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <InlineAdd label="+ add topic" placeholder="Topic (commas add several)" onAdd={(text) => addTopics(s.id, text)} />
                  <span style={{ display: 'flex', gap: 2, paddingTop: 2 }}>
                    <button type="button" className="x-btn" style={{ fontSize: 12, fontWeight: 800 }} onClick={() => renameSubject(s)}>
                      rename
                    </button>
                    <button type="button" className="x-btn" style={{ fontSize: 12, fontWeight: 800 }} onClick={() => delSubject(s)}>
                      delete
                    </button>
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {hidden.length > 0 && (
        <section aria-label="More subjects" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <span className="hand" style={{ fontSize: 28, fontWeight: 700, marginRight: 6 }}>
            {hidden.length} more subject{hidden.length === 1 ? '' : 's'}
          </span>
          {hidden.map((s) => (
            <button key={s.id} type="button" className="btn" style={{ fontSize: 14, padding: '8px 14px', borderRadius: 10 }} onClick={() => setShowAll(true)}>
              {s.name} {s.topics.filter((t) => t.done).length} / {s.topics.length}
            </button>
          ))}
        </section>
      )}

      {modal === 'paste' && <PasteModal examId={examId} examName={exam?.name} onClose={() => setModal(null)} onDone={() => (load(), refreshExams())} />}
      {modal === 'subject' && <SubjectModal examId={examId} onClose={() => setModal(null)} onDone={() => (load(), refreshExams())} />}
    </>
  );
}

function PasteModal({ examId, examName, onClose, onDone }) {
  const act = useAction();
  const [text, setText] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (await act(() => api.post(`/exams/${examId}/subjects/paste`, { text }), 'Syllabus added')) {
      onDone();
      onClose();
    }
  };
  return (
    <Modal title={`Paste the ${examName} syllabus`} onClose={onClose} width={640}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="small-note">
          One subject per line with its topics after a colon, or put topics under a subject as "- topic" lines. Subjects that already exist get the new topics added.
        </p>
        <label className="sr-only" htmlFor="paste-text">
          Syllabus text
        </label>
        <textarea id="paste-text" className="input" rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} required style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 13 }} />
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">Add to checklist</button>
        </div>
      </form>
    </Modal>
  );
}

function SubjectModal({ examId, onClose, onDone }) {
  const act = useAction();
  const [name, setName] = useState('');
  const [topics, setTopics] = useState('');
  const save = async (e) => {
    e.preventDefault();
    const text = `${name.replace(/:/g, ' ')}: ${topics.split(/\n/).map((s) => s.trim()).filter(Boolean).join(', ')}`;
    if (await act(() => api.post(`/exams/${examId}/subjects/paste`, { text }), 'Subject added')) {
      onDone();
      onClose();
    }
  };
  return (
    <Modal title="Add a subject" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="field">
          <label htmlFor="sub-name">Subject</label>
          <input id="sub-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Computer networks" required />
        </div>
        <div className="field">
          <label htmlFor="sub-topics">Topics (one per line or separated by commas)</label>
          <textarea id="sub-topics" className="input" rows={6} value={topics} onChange={(e) => setTopics(e.target.value)} placeholder={'Layering, data link, MAC\nIP addressing and routing\nTCP, UDP, congestion control'} />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">Add subject</button>
        </div>
      </form>
    </Modal>
  );
}
