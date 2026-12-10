import { Router } from 'express';
import { q, pool } from '../db.js';
import { HttpError, dateOrNull, str, numOrNull, intOrNull, idParam, notFoundIfEmpty, COLORS } from '../util.js';

const r = Router();

const EXAM_SELECT = `
  SELECT e.*,
    COALESCE(t.total, 0)::int AS topics_total,
    COALESCE(t.done, 0)::int AS topics_done,
    f.original_name AS syllabus_name,
    f.size AS syllabus_size,
    f.created_at AS syllabus_added
  FROM exams e
  LEFT JOIN (
    SELECT s.exam_id, count(t.id) AS total, count(t.id) FILTER (WHERE t.done) AS done
    FROM subjects s JOIN topics t ON t.subject_id = s.id
    GROUP BY s.exam_id
  ) t ON t.exam_id = e.id
  LEFT JOIN files f ON f.id = e.syllabus_file_id
`;

// field -> parser. Only fields present in the body are written.
const FIELDS = {
  name: (v) => {
    const s = str(v, 200).trim();
    if (!s) throw new HttpError(400, 'Exam name is required');
    return s;
  },
  conducted_by: (v) => str(v, 200),
  discipline: (v) => str(v, 200),
  mode: (v) => str(v, 100),
  exam_date: (v) => dateOrNull(v, 'Exam date'),
  notification_date: (v) => dateOrNull(v, 'Notification date'),
  form_last_date: (v) => dateOrNull(v, 'Form last date'),
  admit_card_date: (v) => dateOrNull(v, 'Admit card date'),
  result_date: (v) => dateOrNull(v, 'Result date'),
  website: (v) => {
    const s = str(v, 500).trim();
    if (s && !/^https?:\/\//i.test(s)) return 'https://' + s;
    return s;
  },
  color: (v) => (COLORS.includes(v) ? v : 'yellow'),
  status: (v) => (['applied', 'not_applied', 'done'].includes(v) ? v : 'not_applied'),
  applied_on: (v) => dateOrNull(v, 'Applied on'),
  notes: (v) => str(v, 20000),
  mock_target: (v) => numOrNull(v) ?? 70
};

function pickFields(body, requireName) {
  const out = {};
  for (const [k, parse] of Object.entries(FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(body, k)) out[k] = parse(body[k]);
  }
  if (requireName && !out.name) throw new HttpError(400, 'Exam name is required');
  return out;
}

async function getExam(id) {
  const { rows } = await q(`${EXAM_SELECT} WHERE e.id = $1`, [id]);
  return notFoundIfEmpty(rows, 'Exam');
}

r.get('/exams', async (req, res) => {
  const { rows } = await q(`${EXAM_SELECT} ORDER BY e.exam_date ASC NULLS LAST, e.id ASC`);
  res.json(rows);
});

r.get('/exams/:id', async (req, res) => {
  const id = idParam(req);
  const exam = await getExam(id);
  const [subjects, cutoffs, files] = await Promise.all([
    q(
      `SELECT s.id, s.name, count(t.id)::int AS total, count(t.id) FILTER (WHERE t.done)::int AS done
       FROM subjects s LEFT JOIN topics t ON t.subject_id = s.id
       WHERE s.exam_id = $1 GROUP BY s.id ORDER BY s.position, s.id`,
      [id]
    ),
    q(`SELECT id, year, general, obc, sc_st, target FROM cutoffs WHERE exam_id = $1 ORDER BY year DESC`, [id]),
    q(
      `SELECT id, title, original_name, kind, year, mime, size, created_at FROM files
       WHERE exam_id = $1 ORDER BY created_at DESC`,
      [id]
    )
  ]);
  res.json({ ...exam, subjects: subjects.rows, cutoffs: cutoffs.rows, files: files.rows });
});

r.post('/exams', async (req, res) => {
  const f = pickFields(req.body || {}, true);
  const keys = Object.keys(f);
  const { rows } = await q(
    `INSERT INTO exams (${keys.join(', ')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(', ')}) RETURNING id`,
    keys.map((k) => f[k])
  );
  res.status(201).json(await getExam(rows[0].id));
});

r.put('/exams/:id', async (req, res) => {
  const id = idParam(req);
  const f = pickFields(req.body || {}, false);
  const keys = Object.keys(f);
  if (keys.length) {
    const { rowCount } = await q(
      `UPDATE exams SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} WHERE id = $${keys.length + 1}`,
      [...keys.map((k) => f[k]), id]
    );
    if (!rowCount) throw new HttpError(404, 'Exam not found');
  }
  res.json(await getExam(id));
});

r.delete('/exams/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM exams WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Exam not found');
  res.json({ ok: true });
});

// Replace the whole cutoff table for an exam.
r.put('/exams/:id/cutoffs', async (req, res) => {
  const id = idParam(req);
  await getExam(id);
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const clean = [];
  const seen = new Set();
  for (const row of rows) {
    const year = intOrNull(row.year);
    if (!year || year < 1990 || year > 2100) throw new HttpError(400, 'Each cutoff row needs a year like 2024');
    if (seen.has(year)) throw new HttpError(400, `Year ${year} is listed twice`);
    seen.add(year);
    clean.push([year, str(row.general, 40), str(row.obc, 40), str(row.sc_st, 40), str(row.target, 40)]);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM cutoffs WHERE exam_id = $1', [id]);
    for (const c of clean) {
      await client.query(
        `INSERT INTO cutoffs (exam_id, year, general, obc, sc_st, target) VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, ...c]
      );
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  const { rows: out } = await q(
    `SELECT id, year, general, obc, sc_st, target FROM cutoffs WHERE exam_id = $1 ORDER BY year DESC`,
    [id]
  );
  res.json(out);
});

export default r;
