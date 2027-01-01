# Lumo — Status (2027-01-01, after Lumo rename)

Hackathon project for the **Teens in AI Global Challenge 2027** (Education track).
Workflow: complete a task → update this file → next task (so progress survives context limits).

## 🏷️ Brand decision (2027-01-01, user-chosen)
- **Project name: `Lumo`** (user picked from name options; previous name "AI Study Twin")
- **Tagline: "Your AI study twin."** — the twin concept survives as the descriptor
- **Repo: `https://github.com/aitechandtrade/lumo`** — ✅ created by user & pushed (verified live via raw README)
- Rename applied to 19 files (README, index.html title/meta, landing/dashboard/quiz/explain/study pages, sidebar logo, toasts, backend APP_NAME/title/logs, docs headers, Dockerfile comments, favicon→"L", package.json→`lumo-frontend`); verified: `tsc` clean, backend compiles, browser shows `Lumo | Personalized Learning Assistant`, 0 console errors, zero case-insensitive "study twin" leftovers except the README tagline
- **Elevator pitch & thumbnail** (for demo video) — see sections at bottom

---

## ✅ What's DONE

### 1. Backend (FastAPI + SQLite + ChromaDB)
- [x] Routers under `/api`: `auth`, `learning-style`, `documents`, `study-plans`, `questions`, `explanations`, `progress`
- [x] Demo login JWT (`sub`=demo id, `is_demo`); frontend 401 → clear → redirect
- [x] 12-question VARK+cognitive quiz → profile (offline rule-based fallback, no OpenAI key)
- [x] Upload → extract (PDF/DOCX/TXT/MD) → chunk → embed (ChromaDB) → H2–H4 heading topic heuristic offline
- [x] Study plans with mastery targets + planned-topic statuses; adaptive MC questions; content-grounded cloze fallback from syllabus sentences
- [x] Exam simulator: generate → submit → score, weak topics, retake questions
- [x] Concept explainer w/ modality personalization (template fallback offline)
- [x] Progress: stats, per-topic, streak, heatmap
- [x] CORS via `CORS_ORIGINS` env; OpenAI client fails fast offline; `backend/Dockerfile`
- [x] `APP_NAME = "Lumo"` (config.py), FastAPI title "Lumo API"

### 2. Frontend (React 18 + TS + Vite + Tailwind + Framer Motion)
- [x] 7 pages: Landing, Quiz, Dashboard, Study Session, Exams, Concept Explorer, Progress — all branded **Lumo**
- [x] UI kit: Button, Card, Modal (nested scroll-lock), Progress, Badge, Avatar, inputs
- [x] Demo login, base64url JWT persistence, 401 auto-logout
- [x] Dashboard: stats, plan view, doc list, upload modal, sample button, plan banner
- [x] Study Session: resource tabs, adaptive Q flow, feedback, ticking mm:ss timer, topic auto-advance, completion state
- [x] Exams: countdown + auto-submit, real difficulty/Bloom badges, results/review
- [x] Concept Explorer: suggested chips, modality switcher, history
- [x] `frontend/Dockerfile` + `nginx.conf` (`/api` no prefix-strip), `vercel.json`, favicon **"L"**
- [x] `tsc --noEmit` clean; `npm run build` passes (only warning: 504 kB chunk)

### 3. Bug fixes (all applied; verified where noted)
- [x] Upload multipart Content-Type boundary (was 422)
- [x] ExplainPage suggested-click stale closure (verified live: click → explanation renders)
- [x] StudySession complete-state spinner, timer unit bug **(minutes rendered as h:m → fixed to mm:ss, verified 0:47→0:58)**, `?plan=undefined`, dead "topic mastered" block implemented
- [x] ExamsPage timer stale-closure auto-submit; hardcoded badges → real API `difficulty`/`bloom_level` (schema+type+capitalized) (verified: "Question 1 of 9 · Level 3 · Apply · 29:53")
- [x] Dashboard View Topics fetch (verified toast "9 topics found…"); delete → real `documentsApi.delete()` (verified: failed doc removed)
- [x] MainLayout desktop sidebar; Modal nested scroll unlock; useAuth base64url; Landing dead `/login`; bottom imports moved; root height/overflow fixes
- [x] Backend: MC enum grading mismatch (**verified 6/6 via mc_grading_test**), `extra_metadata`, consistent `exam_id`, ExamQuestionResponse `difficulty`/`bloom_level` (**verified via API**), documents selectinload/orphan-deletes/`#`-strip/heading descriptions/sentence facts, failure → `status:"failed"`+`error`, **`except HTTPException: raise` (my own regression, caught & fixed)**

### 4. Tests & docs
- [x] `backend/tests/smoke_test.py` PASSING · `backend/tests/mc_grading_test.py` PASSING
- [x] `README.md`, `docs/API_DOCS.md`, `docs/DEMO_SCRIPT.md`, `docs/PROJECT_SPEC.md`, `DEPLOYMENT.md`, `docker-compose.yml`, Dockerfiles, `vercel.json` — all Lumo-branded
- [x] `STATUS.md` updated after every task

### 5. Browser verification (all 0 console errors)
- [x] `/explain` chips + click end-to-end · Study timer · Exams badges/countdown · Dashboard View Topics + delete · Landing renders "Lumo"

### 6. Git — local repo complete, **PUSHED TO GITHUB**
- [x] `git init` (identity `aitechandtrade <aitechandtrade@gmail.com>`); commits: `35b6468` initial (76 files), `8fb0eb7` timer fix, `d08d367` status, `98e6cdf` Lumo rebrand, + README footer fix
- [x] **Pushed**: `origin/master` = local `master`, tracking set, verified live at https://github.com/aitechandtrade/lumo
- [x] Creds: no token env vars, no stored GitHub creds, GCM present (`credential.helper=manager`) → push triggers browser login

### 7. Environment
- [x] Backend detached via `Start-Process` — current **PID 17440**, `HEALTH OK` 12:25:16 (scripts: `C:\Users\abdul\AppData\Local\Temp\opencode\{start,stop}_backend.ps1`, `health_check.ps1`)
- [x] Frontend dev `localhost:5173` → proxy 8000; prod build in `frontend/dist`

---

## 🚧 IN PROGRESS — WAITING ON YOU

- [x] **GitHub push — DONE (2027-01-01)**: repo `https://github.com/aitechandtrade/lumo` created by user, pushed via GCM (no prompt needed, creds cached). Verified live: raw README served from `raw.githubusercontent.com/.../master/README.md`. Branch `master` tracks `origin/master`, tree clean. Commits: `35b6468` → `8fb0eb7` → `d08d367` → `98e6cdf` (Lumo rebrand) → README footer fix
- [x] **Team name — CHOSEN (2027-01-01): `AIS`** (Abdullah Imtiaz Shaikh, solo participant). Written into README footer: "AIS — Abdullah Imtiaz Shaikh (solo)"

## ❌ NOT done (submission requirements)
1. ~~GitHub push~~ ✅ DONE — https://github.com/aitechandtrade/lumo
2. **Demo video (2–5 min)** — not recorded; script at `docs/DEMO_SCRIPT.md` (Lumo-branded); needs screen recorder
3. ~~Team name~~ ✅ DONE — **AIS** (use this in the submission form)
4. **Live deployment** — assets ready (`DEPLOYMENT.md`); needs hosting account
5. **Submission checklist** — filled so far: team name = **AIS**, repo = https://github.com/aitechandtrade/lumo; still blank: video URL

## ⚠️ Deferred (minor)
- 504 kB bundle (>500 kB warning) — could `React.lazy`
- `useEffect` dep arrays (stable triggers, low risk)
- compose mounts `study_twin.db` as file (named volume better for hosting)
- ChromaDB telemetry warnings in logs (harmless offline)

## 🐛 Incident log
1. `Shell.NotFoundError` killed background uvicorn → detached `Start-Process` fix
2. My documents.py fix swallowed `HTTPException` → `except HTTPException: raise`
3. User stopped backend (~12:07) → restarted
4. StudySession timer unit bug → seconds/mm:ss, verified
5. **Rename to Lumo** → 19 files, verified tsc/compile/browser

---

## 📣 Pitch & thumbnail (Lumo)

**Elevator pitch (30s):** "Every classroom teaches one way — but no two students learn the same way. **Lumo** is your AI study twin: it figures out *your* learning style in 12 questions, then rebuilds studying around it. Upload your syllabus and Lumo builds a study plan, asks you questions in the format your brain absorbs best, explains concepts the way you'd explain them to yourself, and tracks mastery topic by topic. It's a tutor that studied your brain first."

**One-liner:** "Lumo — the study app that learns how *you* learn, then teaches you that way."

**Repo description:** `🧠 Lumo — your AI study twin. Personalized study plans, adaptive questions & exams from your syllabus. Teens in AI Global Challenge 2027`

**Thumbnail (generate, then add text in post):**
```
Split-screen 16:9. LEFT: stressed teenage student, head in hands, cluttered
desk, flying papers, muted grey-blue, chaos. RIGHT: same student calm and
confident, a translucent glowing humanoid "twin" avatar made of light
particles mirroring their posture, floating checklist cards, progress bars,
upward graph, cyan #0ea5e9 and fuchsia #d946ef neon on dark navy #0f172a.
Glowing vertical split line with subtle brain/neural pattern bridging.
Flat-3D hybrid illustration, dramatic rim lighting, high contrast, YouTube
thumbnail aesthetic. Negative: garbled text, extra fingers, watermark,
blurry --ar 16:9
```
Text overlay in post (never in AI image): headline **`STUDY THE WAY YOUR BRAIN LEARNS`**, logo pill **`LUMO`** (cyan→fuchsia gradient), tag `Teens in AI 2027`.

---

## Quick verification commands
```powershell
# Backend (from backend/) — or start_backend.ps1
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
.\.venv\Scripts\python.exe tests\smoke_test.py
.\.venv\Scripts\python.exe tests\mc_grading_test.py
# Frontend (from frontend/)
npx tsc --noEmit ; npm run build ; npm run dev
# Git
git log --oneline ; git status   # tree should be clean
```
