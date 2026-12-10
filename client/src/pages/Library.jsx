import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, fileMeta, fileSize, fileUrl } from '../api.js';
import { useAction, useApp } from '../context/AppContext.jsx';
import { color, shortName } from '../lib/colors.js';
import { ExamChips, Loading, Modal, UploadIcon, useDebounced } from '../components/ui.jsx';

const KINDS = ['PYQ', 'Cutoff', 'Answer key', 'Syllabus', 'Notice', 'Notes', 'Other'];

export default function Library() {
  const { exams, refreshExams } = useApp();
  const act = useAction();
  const [params] = useSearchParams();
  const [exam, setExam] = useState(params.get('exam') || 'all');
  const [kind, setKind] = useState('All');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [files, setFiles] = useState(null);
  const [usage, setUsage] = useState(null);
  const [pending, setPending] = useState(null);
  const [over, setOver] = useState(false);
  const inputRef = useRef(null);
  const debounced = useDebounced(setQuery, 300);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (exam !== 'all') qs.set('exam_id', exam);
    if (kind !== 'All') qs.set('kind', kind);
    if (query) qs.set('q', query);
    try {
      const [f, u] = await Promise.all([api.get('/files?' + qs), api.get('/files/usage')]);
      setFiles(f);
      setUsage(u);
    } catch {
      setFiles([]);
    }
  }, [exam, kind, query]);

  useEffect(() => {
    load();
  }, [load]);

  if (!exams) return <Loading />;

  const pick = (list) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    const big = arr.find((f) => f.size > 20 * 1024 * 1024);
    if (big) return act(async () => { throw new Error(`${big.name} is larger than 20 MB`); });
    if (arr.length > 10) return act(async () => { throw new Error('Upload up to 10 files at a time'); });
    setPending(arr);
  };

  const remove = async (f) => {
    if (!window.confirm(`Delete "${f.title}"? This can't be undone.`)) return;
    if (await act(() => api.del(`/files/${f.id}`), 'File deleted')) {
      load();
      if (f.kind === 'Syllabus') refreshExams();
    }
  };

  const used = usage ? Number(usage.bytes) : 0;
  const limit = usage ? usage.limit_bytes : 1;
  const filtered = exam !== 'all' || kind !== 'All' || query;

  return (
    <>
      <div className="title-row">
        <div>
          <h1 className="page-title">PYQs &amp; cutoffs</h1>
          <p className="page-sub">Previous papers, answer keys, cutoff notices and syllabi for every exam, in one folder.</p>
        </div>
        <div style={{ minWidth: 260, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
            <span>Storage used</span>
            <span style={{ color: '#56627E' }}>
              {fileSize(used)} of {fileSize(limit)}
            </span>
          </div>
          <div className="bar sm">
            <span style={{ width: `${Math.min(100, Math.max(used ? 1 : 0, (used / limit) * 100))}%`, background: '#9775FA' }} />
          </div>
        </div>
      </div>

      <div className="row stretch">
        <div style={{ flex: '3 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label htmlFor="lib-search" className="sr-only">
            Search files
          </label>
          <input
            id="lib-search"
            type="search"
            className="input"
            placeholder="Search: e.g. GATE 2025, cutoff, DBMS"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              debounced(e.target.value.trim());
            }}
            style={{ fontSize: 15, padding: '12px 14px', borderRadius: 12 }}
          />
          <div className="pills">
            <span style={{ fontSize: 13, fontWeight: 800, color: '#56627E', width: 52 }}>Exam</span>
            <ExamChips exams={exams} value={exam} onChange={(v) => setExam(String(v))} allLabel="All" label="Filter by exam" />
          </div>
          <div role="group" aria-label="Filter by type" className="pills">
            <span style={{ fontSize: 13, fontWeight: 800, color: '#56627E', width: 52 }}>Type</span>
            {['All', ...KINDS.slice(0, 5)].map((k) => (
              <button key={k} type="button" className={'pill sm' + (kind === k ? ' on' : '')} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k}
              </button>
            ))}
          </div>
        </div>
        <label
          htmlFor="lib-upload"
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            pick(e.dataTransfer.files);
          }}
          style={{ flex: '1 1 300px', minWidth: 0, border: '2px dashed #1F2A44', borderRadius: 14, background: over ? '#FFF6B8' : '#FFFFFF', padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, textAlign: 'center', cursor: 'pointer' }}
        >
          <UploadIcon />
          <span className="hand" style={{ fontSize: 30, fontWeight: 700, lineHeight: 1 }}>
            Drop PDFs or sheets here
          </span>
          <span className="small-note">Then pick the exam, type and year. Up to 20 MB each.</span>
          <span className="btn sm primary" style={{ fontSize: 14, padding: '8px 14px', marginTop: 4 }}>
            Browse files
          </span>
        </label>
        <input
          id="lib-upload"
          ref={inputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.webp,.docx,.txt"
          className="sr-only"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <div style={{ fontSize: 14, fontWeight: 700, color: '#56627E' }}>
        {files === null ? 'Loading…' : `${files.length} ${files.length === 1 ? 'file' : 'files'} ${filtered ? 'match your filters' : 'in your library'}`}
      </div>

      {files && files.length > 0 && (
        <section aria-label="Files" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 20 }}>
          {files.map((f) => (
            <article key={f.id} style={{ background: '#FFFFFF', border: '2px solid #1F2A44', borderRadius: 12, padding: '16px 16px 12px', display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
              <svg width="22" height="40" viewBox="0 0 22 40" fill="none" stroke="#7B859F" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ position: 'absolute', top: -14, right: 18 }}>
                <path d="M7 30V8a4 4 0 0 1 8 0v24a6 6 0 0 1-12 0V12" />
              </svg>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {f.exam_name && (
                  <span className="tag" style={{ background: color(f.exam_color).bg, padding: '2px 8px' }}>
                    {shortName(f.exam_name)}
                  </span>
                )}
                <span className="tag outline">{f.kind}</span>
              </div>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{f.title}</h2>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#56627E' }}>{fileMeta(f)}</div>
              <div style={{ display: 'flex', gap: 14, borderTop: '1px dashed #C9D2E3', paddingTop: 8, fontSize: 13, marginTop: 'auto' }}>
                <a href={fileUrl(f.id)} target="_blank" rel="noreferrer" style={{ fontWeight: 800 }}>
                  View
                </a>
                <a href={fileUrl(f.id, true)} style={{ fontWeight: 800 }}>
                  Download
                </a>
                <button type="button" className="link-btn danger" style={{ marginLeft: 'auto', fontSize: 13 }} onClick={() => remove(f)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </section>
      )}
      {files && !files.length && (
        <p className="empty">{filtered ? 'Nothing matches. Try another filter.' : 'Your library is empty. Drop the first previous-year paper above.'}</p>
      )}

      {pending && (
        <UploadModal
          files={pending}
          exams={exams}
          defaultExam={exam !== 'all' ? exam : ''}
          defaultKind={kind !== 'All' ? kind : 'PYQ'}
          onClose={() => setPending(null)}
          onDone={() => {
            load();
            refreshExams();
          }}
        />
      )}
    </>
  );
}

function UploadModal({ files, exams, defaultExam, defaultKind, onClose, onDone }) {
  const act = useAction();
  const guessYear = () => {
    const m = files[0].name.match(/(19|20)\d\d/);
    return m ? m[0] : '';
  };
  const [examId, setExamId] = useState(defaultExam);
  const [kind, setKind] = useState(defaultKind);
  const [year, setYear] = useState(guessYear);
  const [title, setTitle] = useState(files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '').replace(/_/g, ' ') : '');
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    if (examId) fd.append('exam_id', examId);
    fd.append('kind', kind);
    if (year) fd.append('year', year);
    if (files.length === 1) fd.append('title', title);
    const ok = await act(() => api.post('/files', fd), `${files.length} file${files.length === 1 ? '' : 's'} uploaded`);
    setBusy(false);
    if (ok) {
      onDone();
      onClose();
    }
  };

  return (
    <Modal title={`Upload ${files.length} file${files.length === 1 ? '' : 's'}`} onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, fontWeight: 600 }}>
          {files.map((f) => (
            <li key={f.name + f.size}>
              {f.name} <span className="muted">({fileSize(f.size)})</span>
            </li>
          ))}
        </ul>
        {files.length === 1 && (
          <div className="field">
            <label htmlFor="up-title">Title</label>
            <input id="up-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
        )}
        <div className="grid2">
          <div className="field">
            <label htmlFor="up-exam">Exam</label>
            <select id="up-exam" className="input" value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">No exam</option>
              {exams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="up-kind">Type</label>
            <select id="up-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="up-year">Year</label>
            <input id="up-year" className="input" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2025" />
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
