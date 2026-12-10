import { Router } from 'express';
import { q, pool } from '../db.js';
import { HttpError, str, idParam, notFoundIfEmpty, dateOrNull } from '../util.js';

const r = Router();

async function subjectsWithTopics(examId) {
  const { rows: subjects } = await q(
    `SELECT id, exam_id, name, position FROM subjects WHERE exam_id = $1 ORDER BY position, id`,
    [examId]
  );
  if (!subjects.length) return [];
  const { rows: topics } = await q(
    `SELECT id, subject_id, name, done, done_day, position FROM topics
     WHERE subject_id = ANY($1::int[]) ORDER BY position, id`,
    [subjects.map((s) => s.id)]
  );
  const by = new Map(subjects.map((s) => [s.id, { ...s, topics: [] }]));
  for (const t of topics) by.get(t.subject_id).topics.push(t);
  return [...by.values()];
}

async function examExists(id) {
  const { rows } = await q('SELECT id FROM exams WHERE id = $1', [id]);
  notFoundIfEmpty(rows, 'Exam');
}

r.get('/exams/:id/subjects', async (req, res) => {
  const id = idParam(req);
  await examExists(id);
  res.json(await subjectsWithTopics(id));
});

r.post('/exams/:id/subjects', async (req, res) => {
  const id = idParam(req);
  await examExists(id);
  const name = str(req.body?.name, 200).trim();
  if (!name) throw new HttpError(400, 'Subject name is required');
  await q(
    `INSERT INTO subjects (exam_id, name, position)
     VALUES ($1, $2, coalesce((SELECT max(position) + 1 FROM subjects WHERE exam_id = $1), 0))`,
    [id, name]
  );
  res.status(201).json(await subjectsWithTopics(id));
});

// Paste a whole syllabus at once. Supported lines:
//   "Operating systems: Processes, Scheduling; Deadlock"  -> subject with 3 topics
//   "Databases"  then  "- ER model" / "• SQL" / "1. Normalisation"  -> subject + topics
r.post('/exams/:id/subjects/paste', async (req, res) => {
  const id = idParam(req);
  await examExists(id);
  const text = str(req.body?.text, 100000);
  const groups = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^(?:[-*•▪◦]|\d+[.)])\s*(.+)$/);
    if (bullet && current) {
      current.topics.push(bullet[1].trim());
      continue;
    }
    const colon = line.indexOf(':');
    if (colon > 0) {
      current = { name: line.slice(0, colon).trim(), topics: [] };
      const rest = line.slice(colon + 1).trim();
      if (rest) current.topics.push(...rest.split(/[,;]/).map((s) => s.trim()).filter(Boolean));
      groups.push(current);
      continue;
    }
    current = { name: bullet ? bullet[1].trim() : line, topics: [] };
    groups.push(current);
  }
  if (!groups.length) throw new HttpError(400, 'Nothing to add. Put one subject per line, e.g. "Databases: SQL, Normalisation"');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const g of groups) {
      const name = g.name.slice(0, 200);
      let { rows } = await client.query(`SELECT id FROM subjects WHERE exam_id = $1 AND lower(name) = lower($2)`, [id, name]);
      let subjectId = rows[0]?.id;
      if (!subjectId) {
        ({ rows } = await client.query(
          `INSERT INTO subjects (exam_id, name, position)
           VALUES ($1, $2, coalesce((SELECT max(position) + 1 FROM subjects WHERE exam_id = $1), 0)) RETURNING id`,
          [id, name]
        ));
        subjectId = rows[0].id;
      }
      for (const t of g.topics) {
        await client.query(
          `INSERT INTO topics (subject_id, name, position)
           VALUES ($1, $2, coalesce((SELECT max(position) + 1 FROM topics WHERE subject_id = $1), 0))`,
          [subjectId, t.slice(0, 300)]
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.status(201).json(await subjectsWithTopics(id));
});

r.put('/subjects/:id', async (req, res) => {
  const id = idParam(req);
  const name = str(req.body?.name, 200).trim();
  if (!name) throw new HttpError(400, 'Subject name is required');
  const { rows } = await q(`UPDATE subjects SET name = $1 WHERE id = $2 RETURNING *`, [name, id]);
  res.json(notFoundIfEmpty(rows, 'Subject'));
});

r.delete('/subjects/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM subjects WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Subject not found');
  res.json({ ok: true });
});

r.post('/subjects/:id/topics', async (req, res) => {
  const id = idParam(req);
  const names = (Array.isArray(req.body?.names) ? req.body.names : [req.body?.name])
    .map((n) => str(n, 300).trim())
    .filter(Boolean);
  if (!names.length) throw new HttpError(400, 'Topic name is required');
  const { rows } = await q('SELECT id FROM subjects WHERE id = $1', [id]);
  notFoundIfEmpty(rows, 'Subject');
  const out = [];
  for (const name of names) {
    const { rows: t } = await q(
      `INSERT INTO topics (subject_id, name, position)
       VALUES ($1, $2, coalesce((SELECT max(position) + 1 FROM topics WHERE subject_id = $1), 0)) RETURNING *`,
      [id, name]
    );
    out.push(t[0]);
  }
  res.status(201).json(out);
});

r.patch('/topics/:id', async (req, res) => {
  const id = idParam(req);
  const b = req.body || {};
  const sets = [];
  const params = [];
  if ('done' in b) {
    params.push(!!b.done);
    sets.push(`done = $${params.length}`);
    params.push(b.done ? dateOrNull(b.day, 'day') || new Date().toISOString().slice(0, 10) : null);
    sets.push(`done_day = $${params.length}`);
  }
  if ('name' in b) {
    const name = str(b.name, 300).trim();
    if (!name) throw new HttpError(400, 'Topic name is required');
    params.push(name);
    sets.push(`name = $${params.length}`);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  params.push(id);
  const { rows } = await q(`UPDATE topics SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  res.json(notFoundIfEmpty(rows, 'Topic'));
});

r.delete('/topics/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM topics WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Topic not found');
  res.json({ ok: true });
});

export default r;
