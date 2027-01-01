# AI Study Twin — Status (2027-01-01, after browser spot-checks)

Hackathon project for the **Teens in AI Global Challenge 2027** (Education track).
Workflow: complete a task → update this file → next task (so progress survives context limits).

---

## ✅ What's DONE

### 1. Backend (FastAPI + SQLite + ChromaDB) — complete
- [x] All API routers under `/api`: `auth`, `learning-style`, `documents`, `study-plans`, `questions`, `explanations`, `progress`
- [x] Demo login JWT (`sub`=demo id, `is_demo`); frontend 401 → clear token → redirect
- [x] 12-question VARK+cognitive quiz → profile (rule-based offline fallback, no OpenAI key needed)
- [x] Upload → extract (PDF/DOCX/TXT/MD) → chunk → embed (ChromaDB) → topic extraction (H2–H4 heuristic offline)
- [x] Study plan generation with mastery targets + planned-topic statuses
- [x] Adaptive MC questions; content-grounded cloze fallback from syllabus sentences
- [x] Exam simulator: generate → submit → score, weak topics, retake questions
- [x] Concept explainer with modality personalization (template fallback offline)
- [x] Progress: dashboard stats, per-topic, streak, heatmap
- [x] CORS configurable via `CORS_ORIGINS` env var; OpenAI client fails fast offline
- [x] `backend/Dockerfile`

### 2. Frontend (React 18 + TS + Vite + Tailwind + Framer Motion) — complete
- [x] 7 pages: Landing, Quiz, Dashboard, Study Session, Exams, Concept Explorer, Progress
- [x] UI kit: Button, Card, Modal (nested scroll-lock counter), Progress, Badge, Avatar, inputs
- [x] Demo login, base64url-safe JWT persistence, 401 auto-logout
- [x] Dashboard: stats, plan view, document list, upload modal, sample button, plan banner
- [x] Study Session: resource tabs, adaptive Q flow, feedback, ticking session timer, topic auto-advance, completion state
- [x] Exams: countdown + auto-submit, navigation, real difficulty/Bloom badges, results/review
- [x] Concept Explorer: suggested chips, modality switcher, history
- [x] `frontend/Dockerfile` + `nginx.conf` (`/api` proxied without prefix-stripping), `vercel.json`, `favicon.svg`
- [x] `tsc --noEmit` clean; `npm run build` passes (only warning: 504 kB chunk)

### 3. Bug fixes (all applied & verified where noted)
Frontend:
- [x] `api.ts` upload removed manual multipart Content-Type (was 422-ing every upload)
- [x] `ExplainPage` suggested-click stale-closure no-op → passes concept directly; `onKeyPress`→`onKeyDown`; root `min-h-screen` overflow
- [x] `StudySession` all-topics-complete state (was infinite spinner); `/exams?plan=` no `plan=undefined`; dead "topic mastered" block implemented (complete → advance → completion modal)
- [x] **`StudySession` timer unit bug (found 2027-01-01 in spot-check)**: value was in *minutes* but rendered `hours:minutes` so it never visibly ticked → now seconds → `mm:ss`. **Verified: 0:47 → 0:58**
- [x] `ExamsPage` timer stale-closure auto-submit → separate effects; hardcoded "Level 3/Apply" → real `difficulty`/`bloom_level` from API (schema + both construction sites + frontend type); bloom label capitalized. **Verified in browser: "Question 1 of 9 · Level 3 · Apply · 29:53 countdown"**
- [x] `Dashboard` View Topics → fetches topics. **Verified: toast "9 topics found for biology-101-syllabus.md"**; trash → real `documentsApi.delete()`. **Verified: failed duplicate doc actually deleted (confirm dialog accepted), list updated, 0 console errors**
- [x] `MainLayout` desktop sidebar always visible; `Modal` nested-safe scroll unlock; `useAuth` base64url decode; `LandingPage` dead `/login` link removed; stray bottom imports (`Clock`,`X`) moved to top; `ExplainPage`/`StudySession`/`ExamsPage` root height/overflow fixes
Backend:
- [x] MC grading enum mismatch (DB enum vs schema enum → always False) → canonical compare. **Verified: `mc_grading_test.py` 6/6 exact answers correct**
- [x] `metadata=question.metadata` (SQLAlchemy MetaData → 500) → `extra_metadata or {}`; single consistent `exam_id`
- [x] `ExamQuestionResponse` + `difficulty`/`bloom_level` fields. **Verified via API: `q1 difficulty=3 bloom=apply`**
- [x] `documents.py`: selectinload async fixes, explicit orphan deletes, `#` stripping, heading-based descriptions, sentence-only facts
- [x] `documents.py` failure → `status:"failed"` + `error` (was bare 500); **`except HTTPException: raise` added — regression I introduced (duplicate-400 was swallowed), caught in browser verification, fixed**
- [x] `auth.py` imports to top

### 4. Tests & docs — complete
- [x] `backend/tests/smoke_test.py` E2E: **PASSING** · `backend/tests/mc_grading_test.py`: **PASSING**
- [x] `README.md`, `docs/API_DOCS.md`, `docs/DEMO_SCRIPT.md`, `docs/PROJECT_SPEC.md` (all exist), `DEPLOYMENT.md` (no-Render options), `docker-compose.yml`, both Dockerfiles, `vercel.json`
- [x] `STATUS.md` (this file) — updated after every task

### 5. Browser verification round (2027-01-01, all with 0 console errors)
- [x] `/explain` loads clean; suggested chips render (created plan `77bc2353-83d4-4cce-af5e-0c9b6b83e302` for demo user via API)
- [x] Suggested-click fix end-to-end: click "Unit 2: Photosynthesis" → input set → explanation rendered (grounded content)
- [x] Study Session loads topic "Unit 1: Cell Structure and Function", timer ticks (see fixes)
- [x] Exams: start → 9 questions, real badges, countdown
- [x] Dashboard: View Topics toast + real delete both work

### 6. Git — local repo COMPLETE
- [x] `git init` at `C:\Abdul-Home-ChatArtifacts\ai-study-twin`; identity `aitechandtrade <aitechandtrade@gmail.com>` (global config)
- [x] **Initial commit `35b6468`**: 76 files, 16,657 insertions, clean tree, no secrets/DB/node_modules staged (.gitignore verified)
- [x] **Follow-up commit `8fb0eb7`**: session timer fix (mm:ss) + spot-check verification results; tree clean after
- [x] Remote `origin` = `https://github.com/aitechandtrade/ai-study-twin.git` configured; username verified to exist (24 repos)
- [x] Credentials probe: NO token env vars, NO stored GitHub creds (`cmdkey /list:github.com` → NONE), GCM present (`credential.helper=manager`) → push will trigger browser login

### 7. Environment
- [x] Backend runs **detached** via `Start-Process` — current **PID 24152**, `HEALTH OK` 12:07:07 (restarts survive shell errors; scripts in `C:\Users\abdul\AppData\Local\Temp\opencode\`: `start_backend.ps1`, `stop_backend.ps1`, `health_check.ps1`, plus git helpers)
- [x] Frontend dev server `localhost:5173` (proxy → 8000); prod build in `frontend/dist`

---

## 🚧 What's IN PROGRESS — WAITING ON YOU

- [ ] **GitHub push — needs you to create the repo**: `github.com/aitechandtrade/ai-study-twin` returns 404 (doesn't exist). I opened a pre-filled `github.com/new?name=ai-study-twin` page in the app browser, but the app browser is **not signed into GitHub** (showing login page). Either:
  - sign in in that tab and click "Create repository", **or**
  - create an empty public repo named `ai-study-twin` in your own browser (no README/.gitignore needed)
  - then tell me → I run `git push -u origin master` → GCM opens a browser auth prompt → approve → done

## ❌ What's NOT done (submission requirements)

1. **GitHub push** — blocked on repo creation above
2. **Demo video (2–5 min)** — not recorded; script ready at `docs/DEMO_SCRIPT.md`; needs screen recorder (browser tool can't record)
3. **Team name** — not chosen (submission field)
4. **Live deployment** — assets ready (Dockerfiles/compose/vercel.json/DEPLOYMENT.md); needs hosting account
5. **Submission checklist** — team name + GitHub URL + video URL all blank

## ⚠️ Known minor / deferred

- Vite chunk 504 kB (>500 kB warning) — could `React.lazy`; not required
- `useEffect` dep arrays in Dashboard/ProgressPage/ExplainPage/ExamsPage — stable triggers, low risk, unchanged
- `docker-compose.yml` mounts `study_twin.db` as file (named volume better for real hosting)
- ChromaDB telemetry warnings in backend logs — harmless/offline

## 🐛 Incident log

1. `Shell.NotFoundError` killed background uvicorn → backend down. Fix: detached `Start-Process` (`start_backend.ps1`).
2. My `documents.py` failed-status fix swallowed `HTTPException` (duplicate-400 → 200-failed). Fixed: `except HTTPException: raise`.
3. User accidentally stopped backend (~12:07) → restarted PID 24152, `HEALTH OK`.
4. StudySession timer unit bug (minutes rendered as h:m, never ticked) → fixed to seconds/mm:ss, verified.

---

## Quick verification commands

```powershell
# Backend (from backend/) — or detached via start_backend.ps1
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
.\.venv\Scripts\python.exe tests\smoke_test.py
.\.venv\Scripts\python.exe tests\mc_grading_test.py

# Frontend (from frontend/)
npx tsc --noEmit
npm run build
npm run dev

# Git
git log --oneline   # expect 35b6468 on master
git status          # clean
```
