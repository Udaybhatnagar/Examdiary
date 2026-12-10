import { Router } from 'express';
import multer from 'multer';
import { q, pool } from '../db.js';
import { HttpError, str, intOrNull, idParam, notFoundIfEmpty, FILE_KINDS } from '../util.js';

const r = Router();

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 10 }
});

const META = `id, exam_id, title, original_name, kind, year, mime, size, created_at`;
const INLINE_OK = /^(application\/pdf|image\/(png|jpe?g|gif|webp)|text\/plain|text\/csv)$/;

function titleFromName(name) {
  return name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Untitled file';
}

function fixName(name) {
  // multer gives latin1-decoded names; re-decode as UTF-8 so Hindi/accents survive.
  try {
    return Buffer.from(name, 'latin1').toString('utf8');
  } catch {
    return name;
  }
}

async function examIdOrNull(v) {
  const id = intOrNull(v);
  if (!id) return null;
  const { rows } = await q('SELECT id FROM exams WHERE id = $1', [id]);
  if (!rows.length) throw new HttpError(400, 'That exam does not exist');
  return id;
}

export async function insertFile(db, file, { exam_id, kind, year, title }) {
  const original = fixName(file.originalname || 'file');
  const { rows } = await db.query(
    `INSERT INTO files (exam_id, title, original_name, kind, year, mime, size, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${META}`,
    [exam_id, str(title, 300).trim() || titleFromName(original), original, kind, year, file.mimetype || 'application/octet-stream', file.size, file.buffer]
  );
  return rows[0];
}

r.get('/files', async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.exam_id) {
    params.push(Number(req.query.exam_id));
    where.push(`f.exam_id = $${params.length}`);
  }
  if (req.query.kind && req.query.kind !== 'All') {
    params.push(String(req.query.kind));
    where.push(`f.kind = $${params.length}`);
  }
  if (req.query.q) {
    params.push('%' + String(req.query.q).toLowerCase() + '%');
    where.push(`(lower(f.title) LIKE $${params.length} OR lower(f.original_name) LIKE $${params.length} OR lower(coalesce(e.name,'')) LIKE $${params.length} OR f.year::text LIKE $${params.length})`);
  }
  const limit = Math.min(Number(req.query.limit) || 500, 500);
  const { rows } = await q(
    `SELECT f.id, f.exam_id, f.title, f.original_name, f.kind, f.year, f.mime, f.size, f.created_at,
            e.name AS exam_name, e.color AS exam_color
     FROM files f LEFT JOIN exams e ON e.id = f.exam_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY f.created_at DESC LIMIT ${limit}`,
    params
  );
  res.json(rows);
});

r.get('/files/usage', async (req, res) => {
  const { rows } = await q(`SELECT coalesce(sum(size), 0)::bigint AS bytes, count(*)::int AS count FROM files`);
  res.json({ ...rows[0], limit_bytes: Number(process.env.STORAGE_LIMIT_MB || 500) * 1024 * 1024 });
});

r.post('/files', upload.array('files', 10), async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw new HttpError(400, 'Choose at least one file');
  const exam_id = await examIdOrNull(req.body.exam_id);
  const kind = FILE_KINDS.includes(req.body.kind) ? req.body.kind : 'PYQ';
  const year = intOrNull(req.body.year);
  const out = [];
  for (const file of files) {
    out.push(await insertFile(pool, file, { exam_id, kind, year, title: files.length === 1 ? req.body.title : '' }));
  }
  res.status(201).json(out);
});

r.patch('/files/:id', async (req, res) => {
  const id = idParam(req);
  const b = req.body || {};
  const sets = [];
  const params = [];
  if ('title' in b) {
    params.push(str(b.title, 300).trim() || 'Untitled file');
    sets.push(`title = $${params.length}`);
  }
  if ('kind' in b) {
    params.push(FILE_KINDS.includes(b.kind) ? b.kind : 'Other');
    sets.push(`kind = $${params.length}`);
  }
  if ('year' in b) {
    params.push(intOrNull(b.year));
    sets.push(`year = $${params.length}`);
  }
  if ('exam_id' in b) {
    params.push(await examIdOrNull(b.exam_id));
    sets.push(`exam_id = $${params.length}`);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update');
  params.push(id);
  const { rows } = await q(`UPDATE files SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING ${META}`, params);
  res.json(notFoundIfEmpty(rows, 'File'));
});

r.get('/files/:id/raw', async (req, res) => {
  const id = idParam(req);
  const { rows } = await q(`SELECT original_name, title, mime, data FROM files WHERE id = $1`, [id]);
  const f = notFoundIfEmpty(rows, 'File');
  const name = f.original_name || f.title;
  const inline = req.query.download !== '1' && INLINE_OK.test(f.mime);
  const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '');
  res.setHeader('Content-Type', f.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(f.data);
});

r.delete('/files/:id', async (req, res) => {
  const id = idParam(req);
  await q(`UPDATE exams SET syllabus_file_id = NULL WHERE syllabus_file_id = $1`, [id]);
  const { rowCount } = await q(`DELETE FROM files WHERE id = $1`, [id]);
  if (!rowCount) throw new HttpError(404, 'File not found');
  res.json({ ok: true });
});

// Upload or replace an exam's syllabus PDF. The old syllabus file is removed.
r.post('/exams/:id/syllabus', upload.single('file'), async (req, res) => {
  const id = idParam(req);
  if (!req.file) throw new HttpError(400, 'Choose a PDF');
  const { rows } = await q(`SELECT id, name, syllabus_file_id FROM exams WHERE id = $1`, [id]);
  const exam = notFoundIfEmpty(rows, 'Exam');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const file = await insertFile(client, req.file, { exam_id: id, kind: 'Syllabus', year: null, title: `${exam.name} syllabus` });
    await client.query(`UPDATE exams SET syllabus_file_id = $1 WHERE id = $2`, [file.id, id]);
    if (exam.syllabus_file_id) await client.query(`DELETE FROM files WHERE id = $1`, [exam.syllabus_file_id]);
    await client.query('COMMIT');
    res.status(201).json(file);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});

export default r;
