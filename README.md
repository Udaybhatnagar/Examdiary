# Exam Diary

Your personal exam tracker in a bright "campus notebook" style: ruled paper, sticky-note countdowns and handwritten headings.
Built with **React (Vite) + Node/Express + Neon Postgres**. No login or signup.

## What it does

| Page | What you can do |
|---|---|
| **Dashboard** | Sticky-note countdown for every upcoming exam (days left update each day), syllabus progress per exam, this month's study calendar, today's to-do, coming-up plan (your tasks plus exam dates in the next 60 days), latest files, mock trend |
| **My exams** | Add / edit / delete exams: name, conducted by, paper, mode, exam date, form last date, admit card, result, website, colour, notes, syllabus PDF. Filter by Applied / Not applied |
| **Exam detail** | Big countdown, key-dates timeline (click any "+ add date"), mark as applied, syllabus PDF + subject progress, **previous-year cutoffs table** (General / OBC / SC-ST / your target) with a trend line and "marks needed" once 2+ years are in, files for that exam, exam notes |
| **Syllabus** | Paste the whole syllabus at once, tick topics off, per-subject and overall %, and your pace ("you finish N days before the exam") |
| **Study log** | 25/5/15 focus timer that keeps running across tabs and logs itself when done, manual logging, today / last 7 days / streak / total, 18-week heatmap, last-7-days bars, session history, daily goal + streak minimum settings |
| **PYQs & cutoffs** | Upload PDFs, sheets or images (drag and drop, up to 20 MB each), tag by exam, type and year, search and filter, view, download, delete, storage meter |
| **Mock tests** | Log mocks (score, out of, accuracy, time, optional section-wise accuracy), trend chart against your target, best / average / last, weakest section |
| **Notes** | Notes by subject with autosave, search, and pinned formula sticky notes |

**Streak:** a day counts when you study at least 30 minutes (change it on the Study log page). The header always shows your current streak.

**Files are stored inside your Neon database**, so the app works the same wherever you run it. Neon's free plan gives 0.5 GB.

## Run it on your computer

You need **Node.js 20 or newer** (`node -v` to check).

```bash
cd exam-diary
npm install        # installs the server and the React app
npm run dev        # starts the API (port 5000) and the website (port 5173)
```

Open **http://localhost:5173**.

The first time the server connects, it creates all the tables in your Neon database by itself. Your connection string is already in `.env`.

### Want to see it full of sample data first?

```bash
npm run seed:demo
```

This only works on an empty database. It adds 5 sample exams (BITS HD, GATE CS, BARC OCES, ISRO SC, UGC NET) with **made-up dates**, plus topics, study sessions, mocks, notes and formulas. When you're ready for real data, delete the sample exams on the My exams page. The sample sessions, notes, formulas and tasks can be deleted from their own pages.

## Run it like a real website

```bash
npm run build      # builds the React app into client/dist
npm start          # one server on http://localhost:5000 serves the site and the API
```

### Put it online (optional)

Any Node host works (Render, Railway, Fly.io, a VPS):

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment variables: `DATABASE_URL` (your Neon string) and **`APP_PASSWORD`**

There are no accounts, so **always set `APP_PASSWORD` when it's online**. Otherwise anyone with the link can see and edit your diary. With it set, the browser asks for the password (any username).

## Settings (`.env`)

| Name | What it is |
|---|---|
| `DATABASE_URL` | Neon connection string (Neon dashboard → Connect → pooled connection) |
| `PORT` | API port, default 5000 |
| `STORAGE_LIMIT_MB` | Size of the storage bar on the library page, default 500 |
| `APP_PASSWORD` | Optional password for the whole site |

`.env` is in `.gitignore`, so your password never goes to GitHub. Commit `.env.example` instead.

## Project layout

```
exam-diary/
├─ server/
│  ├─ index.js          Express app, serves client/dist in production
│  ├─ db.js             Neon/Postgres pool + table creation
│  ├─ seed-demo.js      optional sample data
│  └─ routes/           exams, files, syllabus, study, mocks, notes, tasks
└─ client/              React + Vite
   └─ src/
      ├─ pages/         Dashboard, Exams, ExamDetail, Syllabus, StudyLog, Library, Mocks, Notes
      ├─ components/    Header (tabs), shared UI
      ├─ context/       app data + focus timer
      └─ styles.css     the Campus Notebook theme
```

## API (all under `/api`)

`GET/POST /exams`, `GET/PUT/DELETE /exams/:id`, `PUT /exams/:id/cutoffs`, `POST /exams/:id/syllabus`,
`GET/POST /exams/:id/subjects`, `POST /exams/:id/subjects/paste`, `PUT/DELETE /subjects/:id`, `POST /subjects/:id/topics`, `PATCH/DELETE /topics/:id`,
`GET/POST /files`, `GET /files/usage`, `GET /files/:id/raw`, `PATCH/DELETE /files/:id`,
`GET/POST /sessions`, `DELETE /sessions/:id`, `GET /stats?today=YYYY-MM-DD`, `GET/PUT /settings`,
`GET/POST /mocks`, `PUT/DELETE /mocks/:id`, `GET/POST /notes`, `PUT/DELETE /notes/:id`,
`GET/POST /formulas`, `PUT/DELETE /formulas/:id`, `GET/POST /tasks`, `PATCH/DELETE /tasks/:id`.

## Troubleshooting

- **"Could not connect to the database"**: check `DATABASE_URL` in `.env`. Neon may take a few seconds to wake up the first time.
- **Port already in use**: change `PORT` in `.env`, and the port in `client/vite.config.js` (`proxy`) to match.
- **Upload fails**: files must be 20 MB or smaller, up to 10 at a time.
