import { Router } from 'express';
import { q } from '../db.js';
import { HttpError, str, intOrNull, idParam, requireDate, addDays, todayFrom } from '../util.js';

const r = Router();

export async function getSettings() {
  const { rows } = await q(`SELECT key, value FROM settings`);
  const s = Object.fromEntries(rows.map((x) => [x.key, x.value]));
  return {
    daily_goal_minutes: Number(s.daily_goal_minutes || 180),
    streak_min_minutes: Number(s.streak_min_minutes || 30)
  };
}

r.get('/settings', async (req, res) => res.json(await getSettings()));

r.put('/settings', async (req, res) => {
  const b = req.body || {};
  for (const key of ['daily_goal_minutes', 'streak_min_minutes']) {
    if (key in b) {
      const v = intOrNull(b[key]);
      if (!v || v < 1 || v > 1440) throw new HttpError(400, `${key} must be between 1 and 1440 minutes`);
      await q(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, String(v)]);
    }
  }
  res.json(await getSettings());
});

r.get('/sessions', async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const { rows } = await q(
    `SELECT s.*, e.name AS exam_name, e.color AS exam_color
     FROM study_sessions s LEFT JOIN exams e ON e.id = s.exam_id
     ORDER BY s.day DESC, s.created_at DESC LIMIT $1`,
    [limit]
  );
  res.json(rows);
});

r.post('/sessions', async (req, res) => {
  const b = req.body || {};
  const minutes = intOrNull(b.minutes);
  if (!minutes || minutes < 1 || minutes > 1440) throw new HttpError(400, 'Minutes must be between 1 and 1440');
  const day = requireDate(b.day, 'Date');
  let examId = intOrNull(b.exam_id);
  if (examId) {
    const { rows } = await q('SELECT id FROM exams WHERE id = $1', [examId]);
    if (!rows.length) examId = null;
  }
  const { rows } = await q(
    `INSERT INTO study_sessions (exam_id, subject, minutes, day, note, source)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [examId, str(b.subject, 200), minutes, day, str(b.note, 1000), b.source === 'timer' ? 'timer' : 'manual']
  );
  res.status(201).json(rows[0]);
});

r.delete('/sessions/:id', async (req, res) => {
  const id = idParam(req);
  const { rowCount } = await q(`DELETE FROM study_sessions WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'Session not found');
  res.json({ ok: true });
});

// Everything the dashboard, header and study log need in one call.
r.get('/stats', async (req, res) => {
  const today = todayFrom(req);
  const settings = await getSettings();
  const sMin = settings.streak_min_minutes;
  const { rows } = await q(
    `SELECT day, sum(minutes)::int AS minutes, count(*)::int AS sessions FROM study_sessions GROUP BY day ORDER BY day`
  );
  const byDay = new Map(rows.map((x) => [x.day, x]));
  const mins = (d) => byDay.get(d)?.minutes || 0;

  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const day = addDays(today, -i);
    last7.push({ day, minutes: mins(day) });
  }
  let prev7 = 0;
  for (let i = 7; i <= 13; i++) prev7 += mins(addDays(today, -i));

  // Current streak: consecutive days meeting the minimum, ending today
  // (or yesterday, if today's minimum isn't reached yet).
  let streak = 0;
  let d = mins(today) >= sMin ? today : addDays(today, -1);
  while (mins(d) >= sMin) {
    streak++;
    d = addDays(d, -1);
  }
  let best = 0;
  let run = 0;
  let prev = null;
  for (const x of rows) {
    if (x.minutes < sMin || x.day > today) continue;
    run = prev && addDays(prev, 1) === x.day ? run + 1 : 1;
    prev = x.day;
    best = Math.max(best, run);
  }
  best = Math.max(best, streak);

  // 18 weeks of cells, columns start on Monday, the last column holds today.
  const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const start = addDays(today, -dow - 7 * 17);
  const heatmap = [];
  for (let i = 0; i < 126; i++) {
    const day = addDays(start, i);
    heatmap.push({ day, minutes: day > today ? null : mins(day) });
  }

  const month = today.slice(0, 7);
  const monthDays = rows.filter((x) => x.day.startsWith(month)).map((x) => ({ day: x.day, minutes: x.minutes }));

  const total = rows.reduce((a, x) => a + x.minutes, 0);
  res.json({
    today,
    settings,
    today_minutes: mins(today),
    today_sessions: byDay.get(today)?.sessions || 0,
    last7,
    last7_minutes: last7.reduce((a, x) => a + x.minutes, 0),
    prev7_minutes: prev7,
    streak,
    best_streak: best,
    total_minutes: total,
    first_day: rows[0]?.day || null,
    heatmap,
    month_days: monthDays
  });
});

export default r;
