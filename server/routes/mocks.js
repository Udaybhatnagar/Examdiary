import { Router } from 'express';
import { q } from '../db.js';
import { HttpError, str, numOrNull, intOrNull, idParam, requireDate, notFoundIfEmpty } from '../util.js';

const r = Router();

function parseMock(b) {
  const exam_id = intOrNull(b.exam_id);
  if (!exam_id) throw new HttpError(400, 'Pick an exam');
  const score = numOrNull(b.score);
  if (score === null) throw new HttpError(400, 'Score is required');
  const max = numOrNull(b.max_marks) ?? 100;
  if (max <= 0) throw new HttpError(400, 'Out of must be more than 0');
  const accuracy = numOrNull(b.accuracy);
  if (accuracy !== null && (accuracy < 0 || accuracy > 100)) throw new HttpError(400, 'Accuracy is a percentage from 0 to 100');
  const sections = (Array.isArray(b.sections) ? b.sections : [])
    .map((s) => ({ name: str(s.name, 80).trim(), accuracy: numOrNull(s.accuracy) }))
    .filter((s) => s.name && s.accuracy !== null && s.accuracy >= 0 && s.accuracy <= 100);
  return {
    exam_id,
    name: str(b.name, 200).trim(),
    taken_on: requireDate(b.taken_on, 'Date'),
    score,
    max_marks: max,
    accuracy,
    time_minutes: intOrNull(b.time_minutes),
    sections: JSON.stringify(sections)
  };
}

r.get('/mocks', async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.exam_id) {
    params.push(Number(req.query.exam_id));
    where = 'WHERE m.exam_id = $1';
  }
  const { rows } = await q(
    `SELECT m.*, e.name AS exam_name, e.color AS exam_color, e.mock_target
     FROM mocks m JOIN exams e ON e.id = m.exam_id ${where}
     ORDER BY m.taken_on DESC, m.id DESC`,
    params
  );
  res.json(rows);
});

r.post('/mocks', async (req, res) => {
  const m = parseMock(req.body || {});
  const { rows: ex } = await q('SELECT id FROM exams WHERE id = $1', [m.exam_id]);
  notFoundIfEmpty(ex, 'Exam');
  const keys = Object.keys(m);
  const { rows } = await q(
    `INSERT INTO mocks (${keys.join(', ')}) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(', ')}) RETURNING *`,
    keys.map((k) => m[k])
  );
  res.status(201).json(rows[0]);
});

r.put('/mocks/:id', async (req, res) => {
  const id = idParam(req);
  const m = parseMock(req.body || {});
  const keys = Object.keys(m);
  const { rows } = await q(
    `UPDATE mocks SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} WHERE id = $${keys.length + 1} RETURNING *`,
    [...keys.map((k) => m[k]), id]
  );
  res.json(notFoundIfEmpty(rows, 'Mock'));
});

r.delete('/mocks/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM mocks WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Mock not found');
  res.json({ ok: true });
});

export default r;
