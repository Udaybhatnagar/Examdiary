import { Router } from 'express';
import { q } from '../db.js';
import { HttpError, str, intOrNull, idParam, notFoundIfEmpty, COLORS } from '../util.js';

const r = Router();

// ---- notes ----
r.get('/notes', async (req, res) => {
  const { rows } = await q(
    `SELECT n.*, e.name AS exam_name FROM notes n LEFT JOIN exams e ON e.id = n.exam_id ORDER BY n.updated_at DESC`
  );
  res.json(rows);
});

r.post('/notes', async (req, res) => {
  const b = req.body || {};
  const { rows } = await q(
    `INSERT INTO notes (title, subject, exam_id, body) VALUES ($1, $2, $3, $4) RETURNING *`,
    [str(b.title, 300).trim() || 'Untitled note', str(b.subject, 120).trim() || 'General', intOrNull(b.exam_id), str(b.body, 100000)]
  );
  res.status(201).json(rows[0]);
});

r.put('/notes/:id', async (req, res) => {
  const id = idParam(req);
  const b = req.body || {};
  const sets = [];
  const params = [];
  if ('title' in b) {
    params.push(str(b.title, 300).trim() || 'Untitled note');
    sets.push(`title = $${params.length}`);
  }
  if ('subject' in b) {
    params.push(str(b.subject, 120).trim() || 'General');
    sets.push(`subject = $${params.length}`);
  }
  if ('body' in b) {
    params.push(str(b.body, 100000));
    sets.push(`body = $${params.length}`);
  }
  if ('exam_id' in b) {
    params.push(intOrNull(b.exam_id));
    sets.push(`exam_id = $${params.length}`);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  params.push(id);
  const { rows } = await q(
    `UPDATE notes SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
    params
  );
  res.json(notFoundIfEmpty(rows, 'Note'));
});

r.delete('/notes/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM notes WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Note not found');
  res.json({ ok: true });
});

// ---- pinned formulas ----
r.get('/formulas', async (req, res) => {
  const { rows } = await q(`SELECT * FROM formulas ORDER BY created_at ASC, id ASC`);
  res.json(rows);
});

function parseFormula(b) {
  const name = str(b.name, 200).trim();
  const expr = str(b.expr, 1000).trim();
  if (!name || !expr) throw new HttpError(400, 'A formula needs a name and the formula itself');
  return [str(b.subject, 120).trim(), name, expr, str(b.hint, 300).trim(), COLORS.includes(b.color) ? b.color : 'yellow'];
}

r.post('/formulas', async (req, res) => {
  const { rows } = await q(
    `INSERT INTO formulas (subject, name, expr, hint, color) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    parseFormula(req.body || {})
  );
  res.status(201).json(rows[0]);
});

r.put('/formulas/:id', async (req, res) => {
  const id = idParam(req);
  const { rows } = await q(
    `UPDATE formulas SET subject = $1, name = $2, expr = $3, hint = $4, color = $5 WHERE id = $6 RETURNING *`,
    [...parseFormula(req.body || {}), id]
  );
  res.json(notFoundIfEmpty(rows, 'Formula'));
});

r.delete('/formulas/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM formulas WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Formula not found');
  res.json({ ok: true });
});

export default r;
