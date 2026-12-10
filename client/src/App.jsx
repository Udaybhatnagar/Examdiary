import { useEffect } from 'react';
import { Route, Routes, useLocation, Link } from 'react-router-dom';
import Header from './components/Header.jsx';
import { useApp } from './context/AppContext.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Exams from './pages/Exams.jsx';
import ExamDetail from './pages/ExamDetail.jsx';
import Syllabus from './pages/Syllabus.jsx';
import StudyLog from './pages/StudyLog.jsx';
import Library from './pages/Library.jsx';
import Mocks from './pages/Mocks.jsx';
import Notes from './pages/Notes.jsx';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      return () => clearTimeout(t);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const { bootError, exams } = useApp();
  return (
    <div className="paper">
      <ScrollManager />
      <Header />
      {bootError && !exams ? (
        <div className="card" style={{ maxWidth: 640 }}>
          <h1 className="sec-title lg">Can't open the diary</h1>
          <p className="small-note">{bootError}</p>
          <p className="small-note">Start the server with <code>npm run dev</code> and check DATABASE_URL in your .env file.</p>
        </div>
      ) : (
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/exams" element={<Exams />} />
          <Route path="/exams/:id" element={<ExamDetail />} />
          <Route path="/syllabus" element={<Syllabus />} />
          <Route path="/study" element={<StudyLog />} />
          <Route path="/library" element={<Library />} />
          <Route path="/mocks" element={<Mocks />} />
          <Route path="/notes" element={<Notes />} />
          <Route
            path="*"
            element={
              <div>
                <h1 className="page-title">Page not found</h1>
                <p className="page-sub">
                  <Link to="/">Back to the dashboard</Link>
                </p>
              </div>
            }
          />
        </Routes>
      )}
    </div>
  );
}
