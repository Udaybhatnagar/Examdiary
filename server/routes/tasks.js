import { Router } from 'express';
import { q } from '../db.js';
import { HttpError, str, intOrNull, idParam, dateOrNull, notFoundIfEmpty, todayFrom } from '../util.js';

const r = Router();

// today: undone tasks due today/earlier/undated, plus anything ticked off today.
// upcoming: undone tasks with a future due date.
r.get('/tasks', async (req, res) => {
  const today = todayFrom(req);
  const [t, u] = await Promise.all([
    q(
      `SELECT * FROM tasks
       WHERE (due_date IS NULL OR due_date <= $1) AND (done = false OR done_day = $1)
       ORDER BY done ASC, due_date ASC NULLS LAST, id ASC`,
      [today]
    ),
    q(`SELECT * FROM tasks WHERE done = false AND due_date > $1 ORDER BY due_date ASC, id ASC LIMIT 20`, [today])
  ]);
  res.json({ today: t.rows, upcoming: u.rows });
});

r.post('/tasks', async (req, res) => {
  const b = req.body || {};
  const text = str(b.text, 300).trim();
  if (!text) throw new HttpError(400, 'Write what you need to do');
  const { rows } = await q(
    `INSERT INTO tasks (text, due_date, exam_id) VALUES ($1, $2, $3) RETURNING *`,
    [text, dateOrNull(b.due_date, 'Due date'), intOrNull(b.exam_id)]
  );
  res.status(201).json(rows[0]);
});

r.patch('/tasks/:id', async (req, res) => {
  const id = idParam(req);
  const b = req.body || {};
  const sets = [];
  const params = [];
  if ('done' in b) {
    params.push(!!b.done);
    sets.push(`done = $${params.length}`);
    params.push(b.done ? dateOrNull(b.day, 'day') || todayFrom(req) : null);
    sets.push(`done_day = $${params.length}`);
  }
  if ('text' in b) {
    const text = str(b.text, 300).trim();
    if (!text) throw new HttpError(400, 'Task text is required');
    params.push(text);
    sets.push(`text = $${params.length}`);
  }
  if ('due_date' in b) {
    params.push(dateOrNull(b.due_date, 'Due date'));
    sets.push(`due_date = $${params.length}`);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  params.push(id);
  const { rows } = await q(`UPDATE tasks SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  res.json(notFoundIfEmpty(rows, 'Task'));
});

r.delete('/tasks/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM tasks WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Task not found');
  res.json({ ok: true });
});

export default r;
