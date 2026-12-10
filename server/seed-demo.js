// Optional: fills an EMPTY database with sample data so you can see every screen working.
// Run: npm run seed:demo        (refuses if you already have exams)
// Remove it later by deleting the sample exams on the My exams page.
import 'dotenv/config';
import { pool, migrate } from './db.js';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date();
const day = (n) => {
  const d = new Date(today);
  d.setDate(d.getDate() + n);
  return iso(d);
};

async function main() {
  await migrate();
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM exams');
  if (rows[0].n > 0 && !process.argv.includes('--force')) {
    console.log('You already have exams, so the demo data was not added. (Use --force to add it anyway.)');
    return;
  }

  const exams = [
    ['BITS HD 2027', 'BITS Pilani', 'M.E. Computer Science', 'CBT', 39, 'yellow', 'applied', -20],
    ['GATE CS 2027', 'IIT (organising institute)', 'CS & IT', 'CBT', 59, 'pink', 'applied', -70],
    ['BARC OCES 2027', 'BARC Training Schools', 'Computer Science', 'CBT', 95, 'blue', 'not_applied', null],
    ['ISRO Scientist SC', 'ISRO ICRB', 'Computer Science', 'Written test', 139, 'green', 'not_applied', null],
    ['UGC NET June', 'NTA', 'Computer Science & Applications', 'CBT', 190, 'purple', 'not_applied', null]
  ];
  const ids = [];
  for (const [name, by, disc, mode, d, col, status, applied] of exams) {
    const r = await pool.query(
      `INSERT INTO exams (name, conducted_by, discipline, mode, exam_date, color, status, applied_on, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [name, by, disc, mode, day(d), col, status, applied === null ? null : day(applied), 'Sample exam. Edit the date and details from the official notification.']
    );
    ids.push(r.rows[0].id);
  }

  const syllabus = [
    ['Operating systems', ['Processes and threads', 'CPU scheduling', 'Synchronisation and deadlock', 'Memory management, virtual memory', 'File systems'], [0, 1, 2, 4]],
    ['Databases', ['ER model', 'Relational algebra and SQL', 'Normalisation', 'Indexing: B and B+ trees', 'Transactions and concurrency'], [0, 1, 2]],
    ['Algorithms', ['Asymptotic analysis', 'Searching and sorting', 'Greedy, divide and conquer', 'Dynamic programming', 'Graph traversals, shortest paths'], [0, 1, 3]],
    ['Programming + DS', ['C, recursion, pointers', 'Arrays, stacks, queues', 'Linked lists', 'Trees and BSTs', 'Heaps and graphs'], [0, 1, 2, 3]],
    ['Computer networks', ['Layering, data link, MAC', 'IP addressing and routing', 'TCP, UDP, congestion control', 'Application layer: DNS, HTTP'], [0, 1]],
    ['Engineering maths', ['Discrete maths and logic', 'Graphs and combinatorics', 'Linear algebra', 'Calculus', 'Probability and statistics'], [0, 2]],
    ['Digital logic', ['Boolean algebra', 'Combinational circuits', 'Sequential circuits', 'Number representation'], []],
    ['Theory of computation', ['Regular languages, finite automata', 'CFGs and PDAs', 'Turing machines, undecidability'], [0]]
  ];
  let k = 0;
  for (const examId of ids.slice(0, 3)) {
    for (const [i, [subj, topics, done]] of syllabus.entries()) {
      if (examId !== ids[1] && i > 5) continue;
      const s = await pool.query('INSERT INTO subjects (exam_id, name, position) VALUES ($1,$2,$3) RETURNING id', [examId, subj, i]);
      for (const [j, t] of topics.entries()) {
        const isDone = examId === ids[1] ? done.includes(j) : (k++ % 3 === 0);
        await pool.query('INSERT INTO topics (subject_id, name, done, done_day, position) VALUES ($1,$2,$3,$4,$5)', [s.rows[0].id, t, isDone, isDone ? day(-((j * 3) % 12)) : null, j]);
      }
    }
  }

  // ~18 weeks of study sessions with a current 12-day streak.
  const subjects = ['Databases', 'Operating systems', 'Algorithms', 'Computer networks', 'Previous paper'];
  for (let i = 125; i >= 0; i--) {
    if (i === 12) continue; // breaks the older streak
    const lvl = (i * 7 + Math.floor(i / 3) * 5 + (i % 4)) % 5;
    if (lvl === 0 && i > 12) continue;
    const minutes = i <= 11 ? 60 + ((i * 37) % 4) * 30 : lvl * 40;
    await pool.query(
      `INSERT INTO study_sessions (exam_id, subject, minutes, day, note, source) VALUES ($1,$2,$3,$4,$5,'manual')`,
      [ids[i % 5], subjects[i % 5], minutes, day(-i), i < 3 ? ['30 PYQs, 24 right', 'Scheduling numericals', 'TCP congestion control, finally clicked'][i] : '']
    );
  }

  const mocks = [
    [1, 'Full mock #1', -60, 52, 66], [1, 'Full mock #2', -52, 58, 70], [1, 'Full mock #3', -45, 55, 68], [1, 'Full mock #4', -38, 63, 72],
    [1, 'Full mock #5', -30, 60, 71], [1, 'Full mock #6', -22, 67, 74], [1, 'Full mock #7', -15, 69, 76], [1, 'Full mock #8', -6, 71, 78],
    [2, 'Mock #4', -20, 61, 70], [2, 'Mock #5', -8, 66, 72], [0, 'Mock #3', -16, 70, 80]
  ];
  for (const [e, name, d, score, acc] of mocks) {
    const sections = e === 1
      ? JSON.stringify([
          { name: 'Algorithms', accuracy: 60 + (score % 15) },
          { name: 'OS', accuracy: 55 + (score % 12) },
          { name: 'Databases', accuracy: 75 + (score % 8) },
          { name: 'Networks', accuracy: 40 + (score % 12) },
          { name: 'Maths', accuracy: 52 + (score % 10) }
        ])
      : '[]';
    await pool.query(
      `INSERT INTO mocks (exam_id, name, taken_on, score, max_marks, accuracy, time_minutes, sections) VALUES ($1,$2,$3,$4,100,$5,$6,$7)`,
      [ids[e], name, day(d), score, acc, e === 1 ? 170 + (score % 10) : 115, sections]
    );
  }

  const notes = [
    ['TCP congestion control', 'Computer networks', 'Slow start doubles cwnd every RTT until ssthresh, then congestion avoidance adds 1 MSS per RTT. Timeout: ssthresh = cwnd/2, cwnd = 1 MSS. 3 duplicate ACKs: fast retransmit.'],
    ['Deadlock: four conditions', 'Operating systems', "Mutual exclusion, hold and wait, no preemption, circular wait. Break any one to prevent it. Banker's algorithm is for avoidance."],
    ['Normal forms cheat sheet', 'Databases', '2NF: no partial dependency on a key. 3NF: for X → A, X is a superkey or A is prime. BCNF: X must be a superkey.'],
    ['DP patterns that keep showing up', 'Algorithms', 'LCS, LIS, 0/1 knapsack, matrix chain, edit distance. Write the recurrence first, then the table fill order.']
  ];
  for (const [t, s, b] of notes) await pool.query('INSERT INTO notes (title, subject, body) VALUES ($1,$2,$3)', [t, s, b]);

  const formulas = [
    ['Operating systems', 'Effective access time (TLB)', 'EAT = h(t+m) + (1-h)(t+2m)', 'h hit ratio, t TLB time, m memory time', 'blue'],
    ['Computer networks', 'Sliding window throughput', 'max throughput = W / RTT', 'W window size in bits', 'purple'],
    ['COA', 'Ideal pipeline speedup', 'S = n·k / (k + n - 1)', 'k stages, n instructions', 'green'],
    ['Maths', "Bayes' theorem", 'P(A|B) = P(B|A)·P(A) / P(B)', 'flip conditionals', 'yellow']
  ];
  for (const f of formulas) await pool.query('INSERT INTO formulas (subject, name, expr, hint, color) VALUES ($1,$2,$3,$4,$5)', f);

  const tasks = [
    ['Revise OS: CPU scheduling', day(0), true],
    ['Solve 30 GATE PYQs: DBMS', day(0), true],
    ['BARC mock test #6 (2 h)', day(0), false],
    ['Upload ISRO syllabus PDF', day(0), false],
    ['GATE CS full mock #9 (3 h)', day(2), false],
    ['Finish Computer Networks unit', day(5), false]
  ];
  for (const [t, d, done] of tasks) await pool.query('INSERT INTO tasks (text, due_date, done, done_day) VALUES ($1,$2,$3,$4)', [t, d, done, done ? d : null]);

  console.log('Demo data added: 5 sample exams with topics, sessions, mocks, notes and formulas.');
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
