# Lumo — Personalized AI Study Assistant

**Your AI study twin.** *Teens in AI Global Challenge 2027 — Education Track Submission*

## Project Overview

Lumo is an intelligent study assistant that adapts to each student's unique learning style. By combining a 12-question cognitive assessment (VARK + thinking preferences) with syllabus document processing, it builds your personal **study twin** — an AI companion that generates adaptive study plans, practice questions, and concept explanations, all tuned to how *you* learn best.

### Key Features

- **Learning Style DNA** — 12-question quiz maps VARK modalities (Visual, Auditory, Reading, Kinesthetic) plus cognitive preferences (examples, analogies, step-by-step vs big-picture, working memory, attention span)
- **Syllabus Intelligence** — Upload PDF/DOCX/TXT/MD syllabi; AI extracts topics, prerequisites, difficulty, and Bloom's taxonomy distribution
- **Adaptive Study Plans** — Week-by-week schedules respecting prerequisites, spaced repetition, and modality-matched resources (summaries, diagrams, videos, interactive exercises)
- **Personalized Practice** — Questions generated in your learning style with modality-matched stems and personalized explanations
- **Concept Explorer** — Ask any question; get explanations adapted to your modality (diagrams for visual, verbal walkthroughs for auditory, structured text for reading, physical analogies for kinesthetic)
- **Exam Simulator** — Timed practice exams with instant personalized review and retake-on-weak-areas
- **Progress Dashboard** — Topic-level mastery, streaks, accuracy heatmaps, and study time tracking

### Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   React + TS    │◄───►│   FastAPI (Py)   │◄───►│  SQLite +       │
│   Frontend      │     │   Backend        │     │  ChromaDB       │
│   (Vite)        │     │   (async)        │     │  (vector store) │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │  OpenAI GPT-4o   │
                        │  + embeddings    │
                        │  (offline fallback)│
                        └──────────────────┘
```

### Tech Stack

**Backend**
- Python 3.12, FastAPI, SQLAlchemy 2.0 (async), aiosqlite
- ChromaDB for vector embeddings
- OpenAI GPT-4o + text-embedding-3-small (with deterministic offline fallbacks)
- PyPDF2, python-docx for document parsing
- JWT auth (demo mode: instant login, no email required)

**Frontend**
- React 18, TypeScript, Vite
- Tailwind CSS, Framer Motion, lucide-react icons
- Axios, Zustand, react-hot-toast, react-router-dom
- Fully responsive, dark mode, accessibility-first

## Quick Start

### Prerequisites
- Python 3.12+
- Node.js 18+ / npm 9+

### Backend Setup
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env  # Add OPENAI_API_KEY for full AI features (optional)
python -m uvicorn app.main:app --reload
```
Server runs at `http://127.0.0.1:8000`; API docs at `http://127.0.0.1:8000/docs`

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
App runs at `http://127.0.0.1:5173` (proxies `/api` to backend)

### Demo Flow (No API Key Needed)
1. Open `http://localhost:5173`
2. Click **"Start Free Demo"** → Takes 12-question Learning Style Quiz
3. Dashboard appears → Click **"Upload Document"** → **"Try the sample Biology 101 syllabus"**
4. Wait for "Topics extracted!" toast → Click **"Generate My Study Plan"**
5. Study Session page opens → Answer adaptive questions with personalized explanations
6. Try **"Practice Exams"** → Generate timed exam → Submit for personalized review
7. Try **"Concept Explorer"** → Type "photosynthesis" → Get modality-adapted explanation

## Project Structure

```
lumo/
├── backend/
│   ├── app/
│   │   ├── api/           # REST endpoints (auth, learning-style, documents, study-plans, questions, explanations, progress)
│   │   ├── core/          # Config, tokenizer
│   │   ├── db/            # SQLAlchemy models, async session
│   │   ├── models/        # Pydantic request/response schemas
│   │   ├── services/      # Business logic (OpenAI client, learning style, document processor, vector store, study plan, question engine)
│   │   └── main.py        # FastAPI app, router mounting, exception handling
│   ├── tests/
│   │   └── smoke_test.py  # End-to-end API test
│   ├── requirements.txt
│   ├── Dockerfile         # For Fly.io / Railway / any Docker host
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/    # UI components (Button, Card, Modal, Progress, Avatar, etc.)
│   │   ├── hooks/         # useAuth (JWT + profile management)
│   │   ├── pages/         # Landing, Quiz, Dashboard, StudySession, Exams, Explain, Progress
│   │   ├── services/      # Axios API client
│   │   └── types/         # TypeScript interfaces
│   ├── package.json
│   ├── Dockerfile         # nginx serving the Vite build, proxying /api
│   ├── vercel.json        # Rewrite /api/* to your backend (fill in URL)
│   └── vite.config.ts
├── samples/
│   └── biology-101-syllabus.md
├── docs/
│   ├── PROJECT_SPEC.md
│   ├── API_DOCS.md
│   └── DEMO_SCRIPT.md
├── DEPLOYMENT.md          # Deploy without Render (Docker, Vercel, PythonAnywhere, etc.)
```

## API Endpoints (All under `/api`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/demo-login` | Instant demo JWT |
| POST | `/learning-style/assess` | Submit 12-question quiz → profile |
| GET | `/learning-style/profile` | Get current profile |
| POST | `/documents/upload` | Upload syllabus (multipart) |
| POST | `/documents/{id}/process` | Extract topics, embed chunks |
| GET | `/documents/{id}/topics` | List extracted topics |
| POST | `/study-plans/generate` | Create adaptive study plan |
| GET | `/study-plans` | List user's plans |
| POST | `/questions/generate` | Adaptive practice questions |
| POST | `/questions/{id}/answer` | Submit answer → mastery update |
| POST | `/questions/exam/generate` | Timed practice exam |
| POST | `/questions/exam/submit` | Grade exam → personalized review |
| POST | `/explain` | Concept explanation (modality-adapted) |
| GET | `/progress` | Dashboard stats + mastery breakdown |

## Offline Mode (No OpenAI Key)

All AI features work without an API key via deterministic fallbacks:
- **Learning Style** → Rule-based scoring from quiz answers
- **Document Topics** → Heuristic extraction from markdown headings
- **Embeddings** → Deterministic hash-based vectors (ChromaDB works offline)
- **Questions** → Cloze-style questions grounded in syllabus sentences
- **Explanations** → Template-based with modality tips from syllabus facts
- **Exams** → Batch generation per topic using same grounded fallbacks

Set `OPENAI_API_KEY` in `.env` to enable GPT-4o for richer content.

## Demo Script (2–3 minutes)

See `docs/DEMO_SCRIPT.md` for the full narrated walkthrough.

### Highlights for Judges
1. **Real AI, not mock** — Actual document processing, vector search, adaptive question generation
2. **Learning science grounded** — VARK + cognitive science + Bloom's taxonomy + spaced repetition
3. **Works offline** — Full demo without API keys; graceful degradation
4. **Production-ready patterns** — Async FastAPI, SQLAlchemy 2.0, JWT auth, typed React, error boundaries
5. **Hackathon scope** — Complete end-to-end flow in <5 min

## License

MIT — Built for Teens in AI Global Challenge 2027.

---

**Team:** AIS — Abdullah Imtiaz Shaikh (solo)  
**Repo:** https://github.com/aitechandtrade/lumo  
**Demo Video:** [Link to 2–5 min video]