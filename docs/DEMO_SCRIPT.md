# Demo Script — Lumo (2–3 minutes)

## Goal
Show the complete user journey from "I don't know how I learn" to "I have a personalized AI tutor that helps me master my course material."

---

## Setup (Pre-recorded, 10 seconds)
- Open `http://localhost:5173` (or deployed URL)
- No account, no email, no credit card — just click **Start Free Demo**

---

## 1. Learning Style Discovery (45 seconds)

**Narrator:** "First, Lumo discovers how YOU learn. This isn't a personality test — it's a cognitive assessment based on VARK modalities and learning science research."

**Actions:**
1. Click **Start Free Demo** → lands on quiz
2. Answer 12 questions (show 3-4 quickly: "I learn best from diagrams", "Analogies help me", "I need the big picture first")
3. Click **Get My Lumo**
4. **Result reveals:** "Meet your 👁️ Visual Twin" / "👂 Auditory Twin" / "📖 Reading Twin" / "🤲 Kinesthetic Twin"
   - Shows primary modality, explanation style, working memory, attention span
   - "Your personalized AI tutor that adapts to how YOU learn"

**Key line:** "This profile drives every question, every explanation, every study plan from now on."

---

## 2. Syllabus → Intelligence (30 seconds)

**Narrator:** "Now feed it your actual course material."

**Actions:**
1. Dashboard appears → **Upload Document** → **Try the sample Biology 101 syllabus**
2. Toast: "Syllabus uploaded! Your Lumo is reading it..." → "Topics extracted! 9 topics mapped 📚"
3. Click **Documents** tab → shows processed syllabus with 9 topics extracted
4. Click **Generate My Study Plan** (10 hrs/week)

**Key line:** "It read your syllabus, found the topics, mapped prerequisites, estimated difficulty, and distributed Bloom's taxonomy — in seconds."

---

## 3. Personalized Study Plan (30 seconds)

**Narrator:** "Here's your week-by-week plan, tuned to YOUR learning style."

**Actions:**
1. Study Plan tab opens → shows 9 topics in dependency order
2. Each topic has 3 modality-matched resources:
   - **Visual:** "Key Concepts Summary" with diagram prompts, "Visual Guide" with concept maps
   - **Auditory:** "Verbal Walkthrough", "Podcast-style Explanation"
   - **Reading:** "Structured Notes", "Annotated Outline"
   - **Kinesthetic:** "Hands-on Exercise", "Model-building Activity"
3. Click **Start Session** on first topic

**Key line:** "Not generic resources — every summary, every exercise is written for YOUR modality using YOUR syllabus content."

---

## 4. Adaptive Study Session (45 seconds)

**Narrator:** "Now the magic — questions that adapt to how you think."

**Actions:**
1. Study Session page → shows topic progress bar, resource tabs
2. Question appears: *"Listen to this recapped explanation of Photosynthesis. Which term completes it? '______ converts light energy...'"*
   - **Note the stem:** "Listen to this..." (auditory), "Picture the diagram..." (visual), "Read this passage..." (reading)
3. Select answer → **Submit Answer**
4. **Instant personalized feedback:**
   - Correct: "Great job! From your syllabus: 'Photosynthesis converts light energy...' As an auditory learner, say it aloud to lock it in."
   - Mastery bar updates: 0% → 10%
5. Click **Next Question** → difficulty adapts (harder if correct, scaffolded if wrong)

**Key line:** "Every question stem, every explanation, every adaptation — matched to your cognitive profile."

---

## 5. Practice Exam Simulator (30 seconds)

**Narrator:** "Test day coming up? Generate a timed exam from your plan."

**Actions:**
1. Navigate to **Practice Exams** → **Start Exam** (30 min, mixed difficulty)
2. Shows 9 questions across all topics, timer counting down
3. Answer a few → **Submit Exam**
4. Results: Score 72%, topic breakdown, **Personalized Review** for wrong answers
   - Each wrong answer gets a fresh explanation in your modality
   - **Retake Weak Areas** button generates new questions only for topics you missed

**Key line:** "Not just a score — a study guide for what you actually need to review."

---

## 6. Concept Explorer (20 seconds)

**Narrator:** "Stuck on a concept at 11 PM? Ask your Lumo anything."

**Actions:**
1. Navigate to **Concept Explorer**
2. Type: "How does the Calvin cycle work?" → **Explain**
3. Shows:
   - **Standard textbook explanation** (for comparison)
   - **Your personalized version:** "Why it matters: The Calvin cycle fixes CO2... As a visual learner, visualize the carbon atoms moving through the cycle like a conveyor belt."
   - Key points, analogy, visual description
4. Toggle modality buttons (👁️ 👂 📖 🤲) → explanation restructures instantly

**Key line:** "Same concept, four different cognitive doors. Your Twin knows which one opens for you."

---

## 7. Progress Dashboard (15 seconds)

**Narrator:** "Track mastery, not just time spent."

**Actions:**
1. Navigate to **Progress**
2. Shows: Overall mastery 68%, 6 topics studied, 74% accuracy, 4-day streak
3. Topic mastery bars (green → yellow → red)
4. Recent activity feed, streak milestones
5. Learning profile card with VARK radar chart

**Key line:** "Data that tells you WHERE to study next, not just THAT you studied."

---

## Closing (15 seconds)

**Narrator:** "Lumo — your curriculum, your cognitive style, your results. Built for the Teens in AI Global Challenge 2027 Education Track. Works completely offline, production-ready patterns, real learning science."

**Show on screen:**
- GitHub repo URL
- Demo video link
- Team name: **AIS** (Abdullah Imtiaz Shaikh — solo)

---

## Technical Highlights for Judges (if asked)

| Area | What to Emphasize |
|------|-------------------|
| **AI/ML** | Real document processing → vector embeddings → adaptive generation; offline fallbacks use deterministic hashing embeddings + syllabus-grounded cloze questions |
| **Learning Science** | VARK + cognitive preferences + Bloom's taxonomy + spaced repetition + mastery-based progression |
| **Architecture** | Async FastAPI, SQLAlchemy 2.0, ChromaDB, JWT auth, typed React, error boundaries, responsive Tailwind |
| **Scope** | Complete end-to-end: quiz → upload → plan → adaptive Q&A → exams → explanations → progress |
| **No API Key Needed** | Full demo works offline; add `OPENAI_API_KEY` for GPT-4o enrichment |

---

## Troubleshooting During Live Demo

| Issue | Fix |
|-------|-----|
| Backend not responding | `cd backend && python -m uvicorn app.main:app --reload` |
| Frontend blank | `cd frontend && npm run dev` |
| "Profile not found" | Re-take quiz (demo DB resets on server restart) |
| Document upload fails | Use "Try the sample Biology 101 syllabus" button |
| Port 8000/5173 in use | Kill existing processes: `lsof -ti:8000 | xargs kill` |

---

## Recording Tips

- **Resolution:** 1920x1080 minimum
- **Audio:** Clear narration, no background noise
- **Pacing:** Don't rush — let animations complete
- **Cursor:** Make clicks visible (enable cursor highlight in screen recorder)
- **Length:** Target 2:30–3:00 (max 5:00 per rules)
- **Format:** MP4, H.264, <100MB

---

## Submission Checklist

- [ ] Public GitHub repo with README, docs, .gitignore
- [ ] Working demo (local or deployed)
- [ ] 2–5 minute demo video (MP4)
- [ ] Devpost/Challenge submission form complete
- [x] Team name registered — **AIS**
- [ ] All required fields: Project title, description, tech stack, repo URL, video URL