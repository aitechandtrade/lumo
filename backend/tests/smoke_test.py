"""End-to-end smoke test for the AI Study Twin API.

Run with: python tests/smoke_test.py  (server must be running on :8000)
Works without an OpenAI key thanks to built-in offline fallbacks.
"""
import httpx
import sys
import json

BASE = "http://127.0.0.1:8000"


def show(label, data):
    text = json.dumps(data, indent=2, default=str)
    print(f"\n=== {label} ===\n{text[:900]}")


def main():
    c = httpx.Client(base_url=BASE, timeout=120)

    r = c.get("/health")
    assert r.status_code == 200, r.text
    show("health", r.json())

    r = c.post("/api/auth/demo-login", json={})
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    show("demo-login", r.json())

    quiz = {
        "q1_visual_diagrams": 4, "q2_auditory_lectures": 2, "q3_reading_textbooks": 3,
        "q4_kinesthetic_hands_on": 2, "q5_examples": 4, "q6_analogies": 4,
        "q7_step_by_step": 2, "q8_big_picture": 4, "q9_working_memory": 3,
        "q10_attention_span": 3, "q11_practice_problems": 3, "q12_teaching_others": 3,
    }
    r = c.post("/api/learning-style/assess", json=quiz, headers=headers)
    assert r.status_code == 200, r.text
    profile = r.json()
    show("learning-style", profile)
    assert profile["primary_modality"] in ("visual", "auditory", "reading", "kinesthetic")

    syllabus = """# Biology 101 - Photosynthesis and Cellular Respiration

## Introduction to Plant Cells
Plant cells contain chloroplasts, the organelles where photosynthesis takes place.
The cell wall provides structure and the vacuole stores water and nutrients.

## Photosynthesis
Photosynthesis converts light energy into chemical energy stored in glucose.
The process happens in two stages: light-dependent reactions and the Calvin cycle.
Chlorophyll absorbs light energy and splits water molecules to release oxygen.

## Cellular Respiration
Cellular respiration breaks down glucose to produce ATP, the energy currency of the cell.
It includes glycolysis, the Krebs cycle, and the electron transport chain.
Mitochondria are the main site of aerobic respiration.

## Comparing Photosynthesis and Respiration
These processes are complementary: photosynthesis stores energy, respiration releases it.
Both rely on the movement of electrons and the production of ATP.
"""
    r = c.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("biology_notes.md", syllabus.encode(), "text/markdown")},
    )
    assert r.status_code == 200, r.text
    doc_id = r.json()["id"]
    show("upload", r.json())

    r = c.post(f"/api/documents/{doc_id}/process", headers=headers)
    assert r.status_code == 200, r.text
    show("process", r.json())

    r = c.get(f"/api/documents/{doc_id}/topics", headers=headers)
    assert r.status_code == 200, r.text
    topics = r.json()
    show("topics", topics)
    assert len(topics) > 0

    r = c.post("/api/study-plans/generate", headers=headers, json={
        "document_ids": [doc_id], "hours_per_week": 10, "plan_name": "Biology Midterm Plan",
    })
    assert r.status_code == 200, r.text
    plan = r.json()
    show("study-plan", plan)
    plan_id = plan["id"]
    topic_id = plan["planned_topics"][0]["topic_id"]

    r = c.post("/api/questions/generate", headers=headers, json={
        "topic_id": topic_id, "num_questions": 2,
        "question_types": ["multiple_choice"],
    })
    assert r.status_code == 200, r.text
    questions = r.json()
    show("questions", questions)
    q = questions[0]

    r = c.post(f"/api/questions/{q['id']}/answer", headers=headers, json={
        "question_id": q["id"], "user_answer": q["correct_answer"],
        "time_taken_seconds": 30, "confidence_rating": 4,
    })
    assert r.status_code == 200, r.text
    show("answer", r.json())

    r = c.post("/api/explain", headers=headers, json={"concept": "photosynthesis"})
    assert r.status_code == 200, r.text
    show("explain", r.json())

    r = c.get("/api/progress", headers=headers)
    assert r.status_code == 200, r.text
    show("progress", r.json())

    r = c.get("/api/study-plans", headers=headers)
    assert r.status_code == 200, r.text
    show("plans-list", r.json())

    r = c.post("/api/questions/exam/generate", headers=headers, json={
        "study_plan_id": plan_id, "duration_minutes": 15,
        "topic_ids": [t["id"] for t in topics[:3]],
    })
    assert r.status_code == 200, r.text
    exam = r.json()
    show("exam-generate", exam)
    assert len(exam["questions"]) > 0

    r = c.post("/api/questions/exam/submit", headers=headers, json={
        "exam_id": exam["id"],
        "answers": {q["question_id"]: "placeholder" for q in exam["questions"][:1]},
        "time_taken_seconds": {q["question_id"]: 20 for q in exam["questions"][:1]},
    })
    assert r.status_code == 200, r.text
    show("exam-submit", r.json())

    r = c.get("/api/progress")
    assert r.status_code == 401, f"Expected 401 without token, got {r.status_code}"
    print("\n=== unauthorized-check ===\n401 OK")

    print("\n*** SMOKE TEST PASSED ***")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"SMOKE TEST FAILED: {e}")
        sys.exit(1)
