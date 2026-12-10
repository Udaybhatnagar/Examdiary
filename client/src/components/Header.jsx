import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { fmtLong, todayStr } from '../lib/dates.js';
import { Flame } from './ui.jsx';

const TABS = [
  { to: '/', label: 'Dashboard', bg: '#FFE97A', match: (p) => p === '/' },
  { to: '/exams', label: 'My exams', bg: '#FFD6E5', match: (p) => p.startsWith('/exams') },
  { to: '/syllabus', label: 'Syllabus', bg: '#CDEBFF', match: (p) => p.startsWith('/syllabus') },
  { to: '/study', label: 'Study log', bg: '#D3F3CD', match: (p) => p.startsWith('/study') },
  { to: '/library', label: 'PYQs & cutoffs', bg: '#E6DAFF', match: (p) => p.startsWith('/library') },
  { to: '/mocks', label: 'Mock tests', bg: '#FFE3C7', match: (p) => p.startsWith('/mocks') },
  { to: '/notes', label: 'Notes', bg: '#FFFFFF', match: (p) => p.startsWith('/notes') }
];

export default function Header() {
  const { stats } = useApp();
  const { pathname } = useLocation();
  const streak = stats?.streak ?? 0;
  return (
    <header className="hdr">
      <div className="hdr-top">
        <div className="hdr-brand">
          <Link to="/" className="brand">
            Exam Diary
          </Link>
          <span className="hdr-date">{fmtLong(todayStr())}</span>
        </div>
        <div className="hdr-actions">
          <Link to="/study" className="streak-pill" title="Days in a row you studied at least the streak minimum">
            <Flame />
            {stats ? (streak ? `${streak}-day streak` : 'Start a streak today') : '…'}
          </Link>
          <Link to="/exams#add" className="btn primary big">
            + Add exam
          </Link>
        </div>
      </div>
      <nav aria-label="Main" className="tabs">
        {TABS.map((t) => {
          const on = t.match(pathname);
          return (
            <Link key={t.to} to={t.to} className={'tab' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined} style={{ background: t.bg }}>
              {t.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
