export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// '' / undefined / null -> null, otherwise must be YYYY-MM-DD
export function dateOrNull(v, field = 'date') {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || !DATE_RE.test(v)) throw new HttpError(400, `${field} must be YYYY-MM-DD`);
  return v;
}

export function requireDate(v, field = 'date') {
  const d = dateOrNull(v, field);
  if (!d) throw new HttpError(400, `${field} is required`);
  return d;
}

export function str(v, max = 5000) {
  if (v === undefined || v === null) return '';
  return String(v).slice(0, max);
}

export function numOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new HttpError(400, `"${v}" is not a number`);
  return n;
}

export function intOrNull(v) {
  const n = numOrNull(v);
  return n === null ? null : Math.round(n);
}

export function idParam(req, name = 'id') {
  const n = Number(req.params[name]);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Bad id');
  return n;
}

export function notFoundIfEmpty(rows, what = 'Item') {
  if (!rows.length) throw new HttpError(404, `${what} not found`);
  return rows[0];
}

// Plain UTC date math on YYYY-MM-DD strings, so the server's timezone never matters.
export function addDays(day, n) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function todayFrom(req) {
  const t = req.query.today;
  if (typeof t === 'string' && DATE_RE.test(t)) return t;
  return new Date().toISOString().slice(0, 10);
}

export const COLORS = ['yellow', 'pink', 'blue', 'green', 'purple', 'peach'];
export const FILE_KINDS = ['PYQ', 'Cutoff', 'Answer key', 'Syllabus', 'Notice', 'Notes', 'Other'];
