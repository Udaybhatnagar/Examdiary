import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { migrate } from './db.js';
import examsRouter from './routes/exams.js';
import filesRouter from './routes/files.js';
import syllabusRouter from './routes/syllabus.js';
import studyRouter from './routes/study.js';
import mocksRouter from './routes/mocks.js';
import notesRouter from './routes/notes.js';
import tasksRouter from './routes/tasks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5000);

const app = express();
app.disable('x-powered-by');

// No accounts in this app. If you put it online, set APP_PASSWORD in .env and the
// browser will ask for it (any username) before showing anything.
if (process.env.APP_PASSWORD) {
  app.use((req, res, next) => {
    const [type, encoded] = (req.headers.authorization || '').split(' ');
    if (type === 'Basic' && encoded) {
      const pass = Buffer.from(encoded, 'base64').toString('utf8').split(':').slice(1).join(':');
      if (pass === process.env.APP_PASSWORD) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="Exam Diary", charset="UTF-8"');
    res.status(401).send('Password required');
  });
}

app.use(express.json({ limit: '2mb' }));

const api = express.Router();
api.get('/health', (req, res) => res.json({ ok: true }));
api.use(examsRouter);
api.use(filesRouter);
api.use(syllabusRouter);
api.use(studyRouter);
api.use(mocksRouter);
api.use(notesRouter);
api.use(tasksRouter);
api.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use('/api', api);

// In production the built React app is served from client/dist.
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

// One error handler for the whole API (Express 5 forwards async errors here).
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 20 MB' : err.message;
    return res.status(400).json({ error: msg });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server' : err.message });
});

migrate()
  .then(() => {
    app.listen(PORT, () => console.log(`Exam Diary API running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('\nCould not connect to the database. Check DATABASE_URL in .env.');
    console.error(err.message);
    process.exit(1);
  });
