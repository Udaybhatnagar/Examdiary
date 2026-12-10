// All dates are 'YYYY-MM-DD' strings in the user's local calendar.
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n) => String(n).padStart(2, '0');

export function toStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr() {
  return toStr(new Date());
}

function parts(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

function utc(s) {
  const { y, m, d } = parts(s);
  return Date.UTC(y, m - 1, d);
}

function dow(s) {
  return new Date(utc(s)).getUTCDay();
}

// b - a in whole days
export function diffDays(a, b) {
  return Math.round((utc(b) - utc(a)) / 86400000);
}

export function daysLeft(date) {
  if (!date) return null;
  return diffDays(todayStr(), date);
}

export function addDays(s, n) {
  const d = new Date(utc(s));
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 18 Jan 2027
export function fmtDate(s) {
  if (!s) return '';
  const { y, m, d } = parts(s);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

// Mon, 18 Jan 2027
export function fmtDateDay(s) {
  if (!s) return '';
  return `${DAYS[dow(s)].slice(0, 3)}, ${fmtDate(s)}`;
}

// Thu 10 Dec
export function fmtDayMonth(s) {
  if (!s) return '';
  const { m, d } = parts(s);
  return `${DAYS[dow(s)].slice(0, 3)} ${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// Sat 12
export function fmtDayNum(s) {
  return `${DAYS[dow(s)].slice(0, 3)} ${parts(s).d}`;
}

// 21 Nov
export function fmtDM(s) {
  if (!s) return '';
  const { m, d } = parts(s);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// Thursday, 10 December 2026
export function fmtLong(s) {
  const { y, m, d } = parts(s);
  return `${DAYS[dow(s)]}, ${d} ${MONTHS[m - 1]} ${y}`;
}

export function monthName(s) {
  return MONTHS[parts(s).m - 1];
}

// The month grid (Monday first) with leading blanks.
export function monthGrid(s) {
  const { y, m } = parts(s);
  const first = `${y}-${pad(m)}-01`;
  const lead = (dow(first) + 6) % 7;
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= count; d++) cells.push(`${y}-${pad(m)}-${pad(d)}`);
  return cells;
}

export function fromTimestamp(ts) {
  return ts ? toStr(new Date(ts)) : '';
}

export function hours(min) {
  if (!min) return '0 h';
  if (min < 60) return `${min} min`;
  const h = Math.round((min / 60) * 10) / 10;
  return `${h} h`;
}

export function hm(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${pad(m)} m` : `${m} m`;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function weeksDays(n) {
  if (n === null || n < 0) return '';
  const w = Math.floor(n / 7);
  const d = n % 7;
  const ws = w ? `${w} week${w === 1 ? '' : 's'}` : '';
  const ds = d ? `${d} day${d === 1 ? '' : 's'}` : '';
  return [ws, ds].filter(Boolean).join(' ') || 'today';
}
