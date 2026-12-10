import pg from 'pg';

// Return DATE columns as plain 'YYYY-MM-DD' strings (no timezone shifts),
// NUMERIC as numbers and COUNT(*) (bigint) as numbers.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

function buildConfig() {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error('DATABASE_URL is missing. Copy .env.example to .env and paste your Neon connection string.');
  }
  const url = new URL(raw);
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  // TLS is configured below, so these URL flags are not needed by node-postgres.
  url.searchParams.delete('sslmode');
  url.searchParams.delete('channel_binding');
  const sslOff = isLocal || process.env.DB_SSL === 'false';
  return {
    connectionString: url.toString(),
    ssl: sslOff ? false : { rejectUnauthorized: true },
    max: Number(process.env.DB_POOL_MAX || 5),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
  };
}

export const pool = new pg.Pool(buildConfig());
pool.on('error', (err) => console.error('Postgres pool error:', err.message));

export const q = (text, params) => pool.query(text, params);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS exams (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  conducted_by TEXT NOT NULL DEFAULT '',
  discipline TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT '',
  exam_date DATE,
  notification_date DATE,
  form_last_date DATE,
  admit_card_date DATE,
  result_date DATE,
  website TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'yellow',
  status TEXT NOT NULL DEFAULT 'not_applied',
  applied_on DATE,
  notes TEXT NOT NULL DEFAULT '',
  mock_target NUMERIC NOT NULL DEFAULT 70,
  syllabus_file_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS files (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'PYQ',
  year INTEGER,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  size INTEGER NOT NULL DEFAULT 0,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS files_exam_idx ON files(exam_id);

CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subjects_exam_idx ON subjects(exam_id);

CREATE TABLE IF NOT EXISTS topics (
  id SERIAL PRIMARY KEY,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false,
  done_day DATE,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS topics_subject_idx ON topics(subject_id);

CREATE TABLE IF NOT EXISTS cutoffs (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  general TEXT NOT NULL DEFAULT '',
  obc TEXT NOT NULL DEFAULT '',
  sc_st TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  UNIQUE (exam_id, year)
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL,
  subject TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL CHECK (minutes > 0),
  day DATE NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_day_idx ON study_sessions(day);

CREATE TABLE IF NOT EXISTS mocks (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  taken_on DATE NOT NULL,
  score NUMERIC NOT NULL,
  max_marks NUMERIC NOT NULL DEFAULT 100,
  accuracy NUMERIC,
  time_minutes INTEGER,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mocks_exam_idx ON mocks(exam_id);

CREATE TABLE IF NOT EXISTS notes (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Untitled note',
  subject TEXT NOT NULL DEFAULT 'General',
  exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL,
  body TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS formulas (
  id SERIAL PRIMARY KEY,
  subject TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  expr TEXT NOT NULL,
  hint TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'yellow',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  text TEXT NOT NULL,
  due_date DATE,
  done BOOLEAN NOT NULL DEFAULT false,
  done_day DATE,
  exam_id INTEGER REFERENCES exams(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES
  ('daily_goal_minutes', '180'),
  ('streak_min_minutes', '30')
ON CONFLICT (key) DO NOTHING;
`;

export async function migrate() {
  await pool.query(SCHEMA);
}
