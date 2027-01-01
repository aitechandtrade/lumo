# AI Study Twin — Status (2027-01-01, updated after backend restart)

Hackathon project for the **Teens in AI Global Challenge 2027** (Education track).
Track: complete a task → update this file → next task (so progress survives context limits).

---

## ✅ What's DONE

### 1. Backend (FastAPI + SQLite + ChromaDB) — complete
- [x] All API routers mounted under `/api`: `auth`, `learning-style`, `documents`, `study-plans`, `questions`, `explanations`, `progress`
- [x] Demo login issues JWT (`sub` = demo id, `is_demo` flag); 401 handling on frontend clears token and redirects
- [x] Learning-style assessment: 12-question VARK + cognitive quiz → profile (rule-based offline fallback when no OpenAI key)
- [x] Document upload → extract (PDF/DOCX/TXT/MD) → chunk → embed (ChromaDB) → topic extraction (H2–H4 heading heuristic offline)
- [x] Study plan generation from syllabus topics with mastery targets and planned-topic statuses
- [x] Question engine: adaptive MC questions, content-grounded cloze fallback built from syllabus sentences
- [x] Exam simulator: generate (with difficulty mix) → submit → score, weak-topic breakdown, retake questions
- [x] Concept explainer with learning-style-modality personalization (template fallback offline)
- [x] Progress: dashboard stats, per-topic progress, streak, GitHub-style heatmap
- [x] `backend/Dockerfile` (Python 3.12-slim, uvicorn on :8000)
- [x] CORS origins configurable via `CORS_ORIGINS` env var (split-host deployment)
- [x] `OpenAIClient` enabled flag + short timeout so offline mode fails fast instead of hanging

### 2. Frontend (React 18 + TS + Vite + Tailwind + Framer Motion) — complete
- [x] 7 pages: Landing, Learning-Style Quiz, Dashboard, Study Session, Practice Exams, Concept Explorer, Progress
- [x] Full UI kit: Button, Card, Modal (+ nested scroll-lock counter), Progress, Badge, Avatar, Input/Textarea/Select
- [x] Demo login flow, JWT persistence (base64url-safe decode), 401 auto-logout
- [x] Dashboard: stats, study plan view, document list, upload modal, sample-syllabus button, "Generate My Study Plan" banner
- [x] Study Session: resource tabs, adaptive question flow, personalized feedback, session timer (ticks each second), topic-complete auto-advance, session-complete state
- [x] Practice Exams: timer with auto-submit at zero, question navigation, per-question difficulty + Bloom badges (real values from API), results + review
- [x] Concept Explorer: suggested-concept chips, modality switcher, explanation history
- [x] `frontend/Dockerfile` + `nginx.conf` (SPA fallback, `/api` proxied **without** stripping the prefix), `vercel.json`, `favicon.svg`
- [x] `npx tsc --noEmit` clean; `npm run build` passes (only warning: 504 kB chunk > 500 kB)

### 3. Bug fixes & audit (all applied)
Frontend:
- [x] `api.ts` upload: removed manual `Content-Type: multipart/form-data` (broke boundary → 422s)
- [x] `ExplainPage`: suggested-concept click now passes concept into `handleExplain()` (was a stale-closure no-op); `onKeyPress` → `onKeyDown`
- [x] `StudySession`: all-topics-complete state reachable (was stuck on spinner); session timer ticks (`now` state + 1s interval); `/exams?plan=` no longer emits `plan=undefined`
- [x] `ExamsPage`: timer no longer calls submit inside a state updater (stale closure) → countdown + auto-submit effects; hardcoded "Level 3 / Apply" badges replaced with real `difficulty`/`bloom_level` (bloom label capitalized)
- [x] `Dashboard`: "View Topics" fetches topics (toast with count); trash button actually calls `documentsApi.delete()`
- [x] `MainLayout`: closed sidebar state fixed so desktop always shows the sidebar
- [x] `Modal`: body scroll unlock only when the last modal closes (nested-modal safe)
- [x] `useAuth`: proper base64url JWT decode (session no longer lost on reload)
- [x] `LandingPage`: dead `/login` link removed; stray bottom-of-file imports (`Clock`, `X`) moved to top
- [x] `StudySession`: dead "topic mastered" no-op implemented → completes topic, advances, or shows session-complete modal
- [x] `ExplainPage` root no longer `min-h-screen` inside padded layout; `StudySession`/`ExamsPage` roots no longer `h-screen` + inner scroll (page offset/overflow)

Backend:
- [x] `questions.py`: MC grading compared a DB enum against a *different* schema enum (always False → heuristic grading) → canonical-value comparison; **verified: `tests/mc_grading_test.py` → 6/6 exact answers grade correct**
- [x] `questions.py`: `metadata=question.metadata` (SQLAlchemy MetaData object → 500) → `extra_metadata or {}`; consistent `exam_id` generated before saving questions
- [x] `ExamQuestionResponse` now includes `difficulty` + `bloom_level` (schema + both construction sites), frontend type updated
- [x] `documents.py`: async lazy-load fixes (`selectinload`), explicit orphan-row deletes, markdown `#` stripped from chunks, heading-based topic descriptions, complete-sentence-only fact extraction
- [x] `documents.py`: processing failure returns `status: "failed"` + `error` (client contract) instead of bare 500
- [x] **`documents.py`: `except HTTPException: raise` added before generic handler** — regression I introduced (duplicate-doc 400 was being swallowed into a 200-failed); caught during browser verification and fixed
- [x] `auth.py`: imports moved to top

### 4. Tests & docs — complete
- [x] `backend/tests/smoke_test.py` — full E2E: **PASSING**
- [x] `backend/tests/mc_grading_test.py` — MC exact-answer grading regression: **PASSING**
- [x] `README.md`, `docs/API_DOCS.md`, `docs/DEMO_SCRIPT.md`, `docs/PROJECT_SPEC.md` (all verified to exist)
- [x] `DEPLOYMENT.md` — deploy **without Render**: Docker Compose / Fly / Railway / Heroku / Cloud Run / PythonAnywhere, env-var table
- [x] `docker-compose.yml` (root), both Dockerfiles, `frontend/vercel.json`

### 5. Verification (browser, this session)
- [x] `/explain` loads with **zero console errors**
- [x] Suggested-concept chips render after plan exists (created plan `77bc2353…` for the demo user via API)
- [x] **Suggested-concept click fix verified end-to-end**: clicked "Unit 2: Photosynthesis" → input populated → explanation rendered with syllabus-grounded content ("Photosynthesis converts light energy into chemical energy stored in glucose…") → 0 console errors
- [x] Backend health check green after every restart

### 6. Environment / tooling
- [x] Backend now runs **detached** via `Start-Process` (current PID 24152) — survives shell-session errors (see incident log)
- [x] Health-check + start/stop helper scripts in `C:\Users\abdul\AppData\Local\Temp\opencode\` (`health_check.ps1`, `start_backend.ps1`, `stop_backend.ps1`)
- [x] git available: `C:\Program Files\Git\cmd\git.exe`

---

## 🚧 What's IN PROGRESS

- [ ] **git init + initial commit** (next task — `git` exists; `gh` CLI NOT installed, so repo creation/push will need credentials or manual steps)
- [ ] Remaining browser spot-checks (StudySession timer, exam badges, Dashboard View Topics/delete) — nice-to-have; explain page verified

---

## ❌ What's NOT done (needed for submission)

1. **GitHub repository** — not a git repo yet. Plan: `git init` → commit → remote add/push (no `gh` CLI; check `git config`/credential manager for auth)
2. **Demo video (2–5 min)** — not recorded. Script ready in `docs/DEMO_SCRIPT.md`; needs a screen recorder (browser tool can't record video)
3. **Team name** — not chosen (submission field)
4. **Live deployment** — assets ready (Dockerfiles, compose, vercel.json, DEPLOYMENT.md); needs a hosting account
5. **Submission checklist** — team name + GitHub URL + video URL all blank

## ⚠️ Known minor / intentionally deferred

- Vite chunk 504 kB (over 500 kB warning) — could `React.lazy` code-split; not required
- `useEffect` dep arrays in Dashboard/ProgressPage/ExplainPage/ExamsPage capture stale functions but triggers are stable — low risk, unchanged
- `docker-compose.yml` mounts `study_twin.db` as a file (named volume better for real hosting)
- Backend ChromaDB telemetry warnings in logs (`Failed to send telemetry event…`) — harmless, offline Chroma

## 🐛 Incident log

1. **Shell.NotFoundError killed background uvicorn** (2027-01-01 ~12:00) → backend down despite log showing healthy startup. Fix: restart via detached `Start-Process` (`start_backend.ps1`), verified `HEALTH OK` at 12:05:59.
2. **HTTPException swallowed** by my failed-status fix in `documents.py` → duplicate upload returned 200-failed instead of 400. Fixed with `except HTTPException: raise`.
3. **User accidentally stopped the backend** (~12:07) → restarted detached via `start_backend.ps1`, new PID 24152, `HEALTH OK` at 12:07:07.

---

## Quick verification commands

```powershell
# Backend (from backend/) — or use start_backend.ps1 for detached
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
.\.venv\Scripts\python.exe tests\smoke_test.py
.\.venv\Scripts\python.exe tests\mc_grading_test.py

# Frontend (from frontend/)
npx tsc --noEmit
npm run build
npm run dev
```
