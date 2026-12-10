import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAction } from '../context/AppContext.jsx';
import { COLORS, COLOR_KEYS, ROTATIONS, colorFor } from '../lib/colors.js';
import { fmtDM, fromTimestamp, todayStr } from '../lib/dates.js';
import { Loading, Modal } from '../components/ui.jsx';

export default function Notes() {
  const act = useAction();
  const [notes, setNotes] = useState(null);
  const [formulas, setFormulas] = useState([]);
  const [subject, setSubject] = useState('All notes');
  const [selId, setSelId] = useState(null);
  const [search, setSearch] = useState('');
  const [formulaModal, setFormulaModal] = useState(null);

  const load = useCallback(async () => {
    try {
      const [n, f] = await Promise.all([api.get('/notes'), api.get('/formulas')]);
      setNotes(n);
      setFormulas(f);
      setSelId((cur) => cur ?? n[0]?.id ?? null);
    } catch {
      setNotes([]);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const subjects = useMemo(() => {
    const m = new Map();
    for (const n of notes || []) m.set(n.subject, (m.get(n.subject) || 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes]);

  if (!notes) return <Loading />;

  const q = search.trim().toLowerCase();
  const shown = notes.filter((n) => (subject === 'All notes' || n.subject === subject) && (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)));
  const sel = notes.find((n) => n.id === selId) || null;

  const patchLocal = (id, patch) => setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n)));

  const newNote = async () => {
    const note = await act(() => api.post('/notes', { title: 'Untitled note', subject: subject === 'All notes' ? 'General' : subject, body: '' }));
    if (note) {
      setNotes((ns) => [note, ...ns]);
      setSelId(note.id);
      setSearch('');
    }
  };

  const removeNote = async (n) => {
    if (!window.confirm(`Delete the note "${n.title}"?`)) return;
    if (await act(() => api.del(`/notes/${n.id}`), 'Note deleted')) {
      setNotes((ns) => ns.filter((x) => x.id !== n.id));
      setSelId(null);
    }
  };

  const removeFormula = async (f) => {
    if (!window.confirm(`Unpin "${f.name}"?`)) return;
    if (await act(() => api.del(`/formulas/${f.id}`))) setFormulas((fs) => fs.filter((x) => x.id !== f.id));
  };

  return (
    <>
      <div className="title-row">
        <div>
          <h1 className="page-title">Notes &amp; formulas</h1>
          <p className="page-sub">Short notes by subject, and the formulas you want in front of you every day.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <label htmlFor="n-search" className="sr-only">
            Search notes
          </label>
          <input id="n-search" type="search" className="input" style={{ width: 240, borderRadius: 12 }} placeholder="Search notes" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button type="button" className="btn primary big" onClick={newNote}>
            + New note
          </button>
        </div>
      </div>

      <section aria-labelledby="pf" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card-head" style={{ justifyContent: 'flex-start', gap: 16 }}>
          <h2 id="pf" className="sec-title lg">
            Pinned formulas
          </h2>
          <button type="button" className="link-btn" style={{ fontSize: 14 }} onClick={() => setFormulaModal({})}>
            + pin a formula
          </button>
        </div>
        {formulas.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 20 }}>
            {formulas.map((f, i) => (
              <div key={f.id} className="sticky hover-row" style={{ background: (COLORS[f.color] || COLORS.yellow).bg, transform: `rotate(${ROTATIONS[(i + 3) % ROTATIONS.length]})`, padding: '14px 16px', gap: 6 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#3D4866' }}>{f.subject}</span>
                  <span style={{ display: 'flex' }}>
                    <button type="button" className="x-btn" style={{ fontSize: 12, fontWeight: 800 }} onClick={() => setFormulaModal(f)}>
                      edit
                    </button>
                    <button type="button" className="x-btn" aria-label={`Unpin ${f.name}`} onClick={() => removeFormula(f)}>
                      ×
                    </button>
                  </span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 800 }}>{f.name}</span>
                <span style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 13, fontWeight: 600, lineHeight: 1.5, background: 'rgba(255,255,255,0.6)', padding: '6px 8px', borderRadius: 6, overflowWrap: 'anywhere' }}>{f.expr}</span>
                {f.hint && <span style={{ fontSize: 12, fontWeight: 600, color: '#3D4866' }}>{f.hint}</span>}
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">Pin the formulas you keep forgetting. They stay right here at the top.</p>
        )}
      </section>

      <div className="row top">
        <nav aria-label="Subjects" style={{ flex: '1 1 230px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {[['All notes', notes.length], ...subjects].map(([name, count]) => {
            const on = subject === name;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                onClick={() => setSubject(name)}
                style={{
                  textAlign: 'left',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 14,
                  fontWeight: 800,
                  padding: '10px 14px',
                  border: '2px solid #1F2A44',
                  borderRadius: '10px 0 0 10px',
                  cursor: 'pointer',
                  background: on ? '#1F2A44' : name === 'All notes' ? '#FFFFFF' : colorFor(name).bg,
                  color: on ? '#FFFFFF' : '#1F2A44'
                }}
              >
                <span>{name}</span>
                <span>{count}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {shown.length ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
              {shown.map((n) => {
                const on = n.id === selId;
                return (
                  <button
                    key={n.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelId(n.id)}
                    style={{ textAlign: 'left', color: '#1F2A44', background: '#FFFFFF', borderRadius: 12, padding: '14px 16px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, border: on ? '3px solid #D6336C' : '2px solid #1F2A44' }}
                  >
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, fontWeight: 800, width: '100%' }}>
                      <span className="tag" style={{ background: colorFor(n.subject).bg, padding: '2px 8px' }}>
                        {n.subject}
                      </span>
                      <span style={{ color: '#56627E' }}>{fromTimestamp(n.updated_at) === todayStr() ? 'today' : fmtDM(fromTimestamp(n.updated_at))}</span>
                    </span>
                    <span style={{ fontSize: 16, fontWeight: 800 }}>{n.title}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#3D4866', lineHeight: 1.45 }}>{n.body.length > 92 ? n.body.slice(0, 90) + '…' : n.body || 'Empty note'}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="empty">{notes.length ? 'No notes match.' : 'No notes yet. Click + New note to start one.'}</p>
          )}

          {sel && (
            <Editor
              key={sel.id}
              note={sel}
              subjects={subjects.map((s) => s[0])}
              onLocal={(patch) => patchLocal(sel.id, patch)}
              onDelete={() => removeNote(sel)}
              onPin={() => setFormulaModal({ subject: sel.subject, name: sel.title, expr: sel.body.split('\n')[0].slice(0, 200), hint: '' })}
            />
          )}
        </div>
      </div>

      {formulaModal && (
        <FormulaModal
          initial={formulaModal}
          onClose={() => setFormulaModal(null)}
          onSaved={(f) => setFormulas((fs) => (fs.some((x) => x.id === f.id) ? fs.map((x) => (x.id === f.id ? f : x)) : [...fs, f]))}
        />
      )}
    </>
  );
}

function Editor({ note, subjects, onLocal, onDelete, onPin }) {
  const act = useAction();
  const [title, setTitle] = useState(note.title);
  const [subject, setSubject] = useState(note.subject);
  const [body, setBody] = useState(note.body);
  const [status, setStatus] = useState('Saved automatically');
  const timer = useRef(null);
  const latest = useRef({ title, subject, body });
  latest.current = { title, subject, body };

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = null;
    setStatus('Saving…');
    const out = await act(() => api.put(`/notes/${note.id}`, latest.current));
    if (out) {
      onLocal(out);
      setStatus('Saved automatically');
    } else setStatus('Not saved, try again');
  }, [act, note.id, onLocal]);

  const schedule = () => {
    setStatus('Typing…');
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 800);
  };

  // Save pending edits when switching notes or leaving the page.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        api.put(`/notes/${note.id}`, latest.current).catch(() => {});
      }
    },
    [note.id]
  );

  return (
    <section aria-label="Editor" className="card raised" style={{ padding: '16px 18px', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <label htmlFor="n-title" className="sr-only">
          Note title
        </label>
        <input
          id="n-title"
          className="hand"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            schedule();
          }}
          style={{ flex: '1 1 240px', minWidth: 0, fontSize: 34, fontWeight: 700, lineHeight: 1, border: 0, borderBottom: '2px dashed transparent', background: 'transparent', padding: 0 }}
          onFocus={(e) => (e.target.style.borderBottomColor = '#C9D2E3')}
          onBlur={(e) => (e.target.style.borderBottomColor = 'transparent')}
        />
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn sm" onClick={onPin}>
            Pin as formula
          </button>
          <button type="button" className="btn sm" style={{ background: '#FFE97A' }} onClick={save}>
            Save
          </button>
        </div>
      </div>
      <label htmlFor="n-body" className="sr-only">
        Note text
      </label>
      <textarea
        id="n-body"
        className="hand"
        rows={5}
        value={body}
        placeholder="Write it the way you'd explain it to a friend…"
        onChange={(e) => {
          setBody(e.target.value);
          schedule();
        }}
        style={{
          width: '100%',
          border: 0,
          resize: 'vertical',
          fontSize: 24,
          color: '#1F2A44',
          padding: '0 4px',
          lineHeight: '32px',
          backgroundColor: '#FFFFFF',
          backgroundImage: 'linear-gradient(transparent 31px, #E1EAF7 31px)',
          backgroundSize: '100% 32px',
          backgroundAttachment: 'local'
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12, fontWeight: 700, color: '#56627E' }}>
        <span>{status} · linked to</span>
        <label htmlFor="n-subject" className="sr-only">
          Subject
        </label>
        <input
          id="n-subject"
          list="note-subjects"
          className="input sm"
          style={{ width: 200, padding: '5px 8px', fontSize: 13 }}
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            schedule();
          }}
        />
        <datalist id="note-subjects">
          {subjects.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <button type="button" className="link-btn danger" style={{ marginLeft: 'auto', fontSize: 12 }} onClick={onDelete}>
          Delete note
        </button>
      </div>
    </section>
  );
}

function FormulaModal({ initial, onClose, onSaved }) {
  const act = useAction();
  const [f, setF] = useState({ subject: initial.subject || '', name: initial.name || '', expr: initial.expr || '', hint: initial.hint || '', color: initial.color || 'yellow' });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    const out = await act(() => (initial.id ? api.put(`/formulas/${initial.id}`, f) : api.post('/formulas', f)), initial.id ? 'Formula updated' : 'Formula pinned');
    if (out) {
      onSaved(out);
      onClose();
    }
  };
  return (
    <Modal title={initial.id ? 'Edit formula' : 'Pin a formula'} onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="grid2">
          <div className="field">
            <label htmlFor="f-name">Name</label>
            <input id="f-name" className="input" value={f.name} onChange={set('name')} placeholder="Ideal pipeline speedup" required />
          </div>
          <div className="field">
            <label htmlFor="f-sub">Subject</label>
            <input id="f-sub" className="input" value={f.subject} onChange={set('subject')} placeholder="COA" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="f-expr">Formula</label>
          <input id="f-expr" className="input" value={f.expr} onChange={set('expr')} placeholder="S = n·k / (k + n - 1)" required style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }} />
        </div>
        <div className="field">
          <label htmlFor="f-hint">Hint (optional)</label>
          <input id="f-hint" className="input" value={f.hint} onChange={set('hint')} placeholder="k stages, n instructions" />
        </div>
        <div>
          <span className="lbl">Colour</span>
          <div role="group" aria-label="Colour" style={{ display: 'flex', gap: 10 }}>
            {COLOR_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={COLORS[k].label}
                aria-pressed={f.color === k}
                onClick={() => setF((p) => ({ ...p, color: k }))}
                style={{ width: 40, height: 40, borderRadius: 10, cursor: 'pointer', background: COLORS[k].bg, border: f.color === k ? '3px solid #1F2A44' : '2px solid #9AA3BA' }}
              />
            ))}
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">{initial.id ? 'Save' : 'Pin it'}</button>
        </div>
      </form>
    </Modal>
  );
}
