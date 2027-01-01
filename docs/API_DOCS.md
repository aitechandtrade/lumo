# API Documentation — AI Study Twin

Base URL: `http://localhost:8000/api`  
All endpoints require `Authorization: Bearer <token>` except `/auth/demo-login`.

---

## Authentication

### POST `/auth/demo-login`
Instant demo login. Returns JWT valid for 2 hours.

**Request:**
```json
{}
```

**Response (200):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer",
  "expires_in": 7200,
  "user_id": "demo_abc123",
  "is_demo": true
}
```

---

## Learning Style

### POST `/learning-style/assess`
Submit 12-question quiz, receive personalized profile.

**Request:**
```json
{
  "q1_visual_diagrams": 4,
  "q2_auditory_lectures": 2,
  "q3_reading_textbooks": 3,
  "q4_kinesthetic_hands_on": 2,
  "q5_examples": 4,
  "q6_analogies": 4,
  "q7_step_by_step": 2,
  "q8_big_picture": 4,
  "q9_working_memory": 3,
  "q10_attention_span": 3,
  "q11_practice_problems": 3,
  "q12_teaching_others": 3
}
```
Values: 1–4 (1=Not at all, 4=Very much)

**Response (200):**
```json
{
  "id": "uuid",
  "user_id": "demo_abc123",
  "visual": 1.0,
  "auditory": 0.33,
  "reading_writing": 0.66,
  "kinesthetic": 0.33,
  "prefers_examples": true,
  "prefers_analogies": true,
  "prefers_step_by_step": false,
  "prefers_big_picture_first": true,
  "working_memory_capacity": "medium",
  "attention_span_minutes": 30,
  "primary_modality": "visual",
  "explanation_style": "analogy",
  "created_at": "2027-01-01T00:00:00Z"
}
```

### GET `/learning-style/profile`
Get current user's learning style profile.

**Response (200):** Same as above.

---

## Documents

### POST `/documents/upload`
Upload syllabus/document (multipart/form-data).

**Request:** `file` (PDF, DOCX, TXT, MD ≤ 10MB)

**Response (200):**
```json
{
  "id": "uuid",
  "filename": "syllabus.md",
  "status": "pending",
  "message": "Document uploaded. Processing started."
}
```

### POST `/documents/{id}/process`
Process uploaded document: extract text, chunk, embed, analyze topics.

**Response (200):**
```json
{
  "id": "uuid",
  "filename": "syllabus.md",
  "status": "completed",
  "num_pages": 0,
  "num_chunks": 5,
  "topics_extracted": 8,
  "error": null,
  "uploaded_at": "2027-01-01T00:00:00Z",
  "processed_at": "2027-01-01T00:00:05Z"
}
```

### GET `/documents/{id}/topics`
Get extracted topics for a processed document.

**Response (200):**
```json
[
  {
    "id": "uuid",
    "name": "Photosynthesis and Cellular Respiration",
    "description": "Photosynthesis converts light energy...",
    "difficulty": 3,
    "prerequisites": ["Cell Structure and Function"],
    "estimated_hours": 2.0,
    "bloom_distribution": {"remember": 0.2, "understand": 0.3, "apply": 0.3, "analyze": 0.1, "evaluate": 0.1, "create": 0.0},
    "importance_weight": 1.2,
    "order_index": 1
  }
]
```

### GET `/documents`
List all documents for current user.

### DELETE `/documents/{id}`
Delete document and all associated data.

---

## Study Plans

### POST `/study-plans/generate`
Generate personalized study plan from uploaded documents.

**Request:**
```json
{
  "document_ids": ["uuid1", "uuid2"],
  "hours_per_week": 10,
  "plan_name": "Biology Midterm Plan",
  "target_date": "2027-03-15T00:00:00Z"
}
```

**Response (200):**
```json
{
  "id": "uuid",
  "name": "Biology Midterm Plan",
  "target_date": "2027-03-15T00:00:00Z",
  "hours_per_week": 10.0,
  "status": "active",
  "generated_at": "2027-01-01T00:00:00Z",
  "planned_topics": [
    {
      "id": "uuid",
      "topic_id": "uuid",
      "topic_name": "Photosynthesis and Cellular Respiration",
      "order": 0,
      "scheduled_date": null,
      "estimated_minutes": 120,
      "mastery_target": 0.8,
      "current_mastery": 0.0,
      "status": "pending",
      "resources": [
        {
          "type": "summary",
          "title": "Photosynthesis - Key Concepts Summary",
          "content": "Why it matters: ...\n\n• Fact 1\n• Fact 2\n\nStudy tip (visual learner): Turn these points into a labeled diagram.",
          "modality": "visual",
          "duration_minutes": 20
        }
      ],
      "practice_question_ids": []
    }
  ],
  "total_estimated_hours": 16.0
}
```

### GET `/study-plans`
List user's study plans.

### GET `/study-plans/{id}`
Get single plan with full details.

### PATCH `/study-plans/{plan_id}/topics/{topic_id}`
Update planned topic status/mastery.

**Request:**
```json
{
  "status": "completed",
  "current_mastery": 0.85,
  "scheduled_date": "2027-01-15T00:00:00Z"
}
```

### POST `/study-plans/{id}/adapt`
Record a plan adaptation (e.g., "increased difficulty", "rescheduled").

---

## Questions (Adaptive Practice)

### POST `/questions/generate`
Generate adaptive practice questions for a topic.

**Request:**
```json
{
  "topic_id": "uuid",
  "num_questions": 3,
  "difficulty": 3,
  "bloom_level": "apply",
  "question_types": ["multiple_choice", "short_answer"]
}
```

**Response (200):** Array of `QuestionResponse`

### POST `/questions/{id}/answer`
Submit answer, get personalized feedback and mastery update.

**Request:**
```json
{
  "question_id": "uuid",
  "user_answer": "chloroplast",
  "time_taken_seconds": 45,
  "confidence_rating": 4
}
```

**Response (200):**
```json
{
  "is_correct": true,
  "correct_answer": "chloroplast",
  "personalized_explanation": "Correct! From your syllabus: 'Photosynthesis takes place in the chloroplast...' As a visual learner, sketch the chloroplast diagram to lock it in.",
  "mastery_change": 0.1,
  "next_question": null,
  "adaptation_suggestion": "increase_difficulty"
}
```

### GET `/questions/topic/{topic_id}`
Get previously generated questions for a topic.

---

## Exams (Practice Exam Simulator)

### POST `/questions/exam/generate`
Generate a full timed practice exam.

**Request:**
```json
{
  "study_plan_id": "uuid",
  "duration_minutes": 30,
  "topic_ids": ["uuid1", "uuid2"],
  "difficulty_mix": {"1": 0.1, "2": 0.2, "3": 0.4, "4": 0.2, "5": 0.1}
}
```

**Response (200):**
```json
{
  "id": "exam-uuid",
  "questions": [
    {
      "id": "exam-q-uuid",
      "question_id": "stored-q-uuid",
      "order": 0,
      "stem": "Which term completes: '______ converts light energy...'",
      "options": ["Photosynthesis", "Respiration", "Transcription", "Translation"],
      "type": "multiple_choice",
      "topic_name": "Photosynthesis",
      "time_estimate_seconds": 90
    }
  ],
  "total_duration_minutes": 30,
  "started_at": "2027-01-01T00:00:00Z",
  "expires_at": "2027-01-01T00:40:00Z"
}
```

### POST `/questions/exam/submit`
Submit exam answers, get detailed results.

**Request:**
```json
{
  "exam_id": "exam-uuid",
  "answers": {"q-uuid-1": "Photosynthesis", "q-uuid-2": "chloroplast"},
  "time_taken_seconds": {"q-uuid-1": 30, "q-uuid-2": 45}
}
```

**Response (200):**
```json
{
  "score": 0.75,
  "total_questions": 10,
  "correct": 7,
  "incorrect": 3,
  "time_taken_seconds": 420,
  "topic_breakdown": {
    "Photosynthesis": {"score": 0.8, "questions": 5, "correct": 4, "mastery_change": 0.05}
  },
  "personalized_review": [
    {
      "question_id": "q-uuid",
      "question": "Stem...",
      "your_answer": "Respiration",
      "correct_answer": "Photosynthesis",
      "explanation": "From your syllabus: 'Photosynthesis converts light energy...' As a visual learner, sketch...",
      "topic": "Photosynthesis"
    }
  ],
  "weak_topics": ["Cellular Respiration"],
  "retake_questions": [...]
}
```

---

## Explanations (Concept Explorer)

### POST `/explain`
Get personalized explanation for any concept.

**Request:**
```json
{
  "concept": "photosynthesis",
  "target_modality": "visual",
  "context": "optional additional context"
}
```

**Response (200):**
```json
{
  "concept": "photosynthesis",
  "standard_explanation": "Photosynthesis converts light energy into chemical energy...",
  "personalized_explanation": "Why it matters: Photosynthesis converts light energy...\n\n• Photosynthesis converts light energy...\n• It takes place in the chloroplast...\n\nAs a visual learner, try to visualize it as a labeled diagram to make photosynthesis click.",
  "modality_used": "visual",
  "key_points": ["Photosynthesis converts light energy...", "It takes place in the chloroplast..."],
  "analogy": "Think of photosynthesis like a map - its parts work together to produce one result.",
  "visual_description": "A diagram showing photosynthesis with labeled components and arrows indicating relationships."
}
```

### GET `/explain/concepts/suggested`
Get suggested concepts from user's study plan (ordered by low mastery).

---

## Progress

### GET `/progress`
Get comprehensive progress dashboard.

**Response (200):**
```json
{
  "user_id": "demo_abc123",
  "overall_mastery": 0.42,
  "topics_studied": 5,
  "total_questions_attempted": 47,
  "correct_rate": 0.72,
  "total_study_hours": 3.5,
  "current_streak_days": 3,
  "topic_mastery": {
    "topic-uuid-1": 0.85,
    "topic-uuid-2": 0.30
  },
  "recent_activity": [
    {
      "type": "question_attempt",
      "question_id": "uuid",
      "topic_name": "Photosynthesis",
      "is_correct": true,
      "time_taken_seconds": 30,
      "confidence_rating": 4,
      "created_at": "2027-01-01T10:00:00Z"
    }
  ],
  "upcoming_sessions": [
    {"topic_id": "uuid", "topic_name": "Cellular Respiration", "scheduled_for": "2027-01-02T19:00:00Z"}
  ]
}
```

---

## Error Responses

All errors follow this format:
```json
{
  "detail": "Human-readable error message"
}
```

Common status codes:
- `400` — Validation error / bad request
- `401` — Invalid/expired token
- `404` — Not found
- `500` — Server error (logged)

---

## Demo Notes

- Call `/auth/demo-login` first to get a token
- Token expires in 2 hours (configurable via `DEMO_TOKEN_EXPIRE_HOURS`)
- Demo users are isolated; data auto-expires
- Works fully without `OPENAI_API_KEY` (offline fallbacks enabled by default)