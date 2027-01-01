"""Verify multiple-choice exam grading uses exact-match (enum fix check)."""
import requests

BASE = "http://127.0.0.1:8000/api"

# 1. Login
r = requests.post(f"{BASE}/auth/demo-login", json={})
r.raise_for_status()
token = r.json()["access_token"]
H = {"Authorization": f"Bearer {token}"}
print("login OK")

# 1b. Take the learning-style quiz (required for plan generation)
quiz = {
    "q1_visual_diagrams": 4, "q2_auditory_lectures": 2, "q3_reading_textbooks": 3,
    "q4_kinesthetic_hands_on": 2, "q5_examples": 4, "q6_analogies": 4,
    "q7_step_by_step": 2, "q8_big_picture": 4, "q9_working_memory": 3,
    "q10_attention_span": 3, "q11_practice_problems": 3, "q12_teaching_others": 3,
}
r = requests.post(f"{BASE}/learning-style/assess", json=quiz, headers=H)
r.raise_for_status()
print("quiz OK")

# 2. Upload + process sample syllabus
with open(r"C:\Abdul-Home-ChatArtifacts\ai-study-twin\frontend\public\samples\biology-101-syllabus.md", "rb") as f:
    r = requests.post(f"{BASE}/documents/upload", files={"file": ("biology.md", f)}, headers=H)
r.raise_for_status()
doc_id = r.json()["id"]
r = requests.post(f"{BASE}/documents/{doc_id}/process", headers=H)
r.raise_for_status()
assert r.json()["status"] == "completed", r.json()
print("document processed OK")

# 3. Generate plan
r = requests.post(f"{BASE}/study-plans/generate", json={
    "document_ids": [doc_id], "hours_per_week": 10, "plan_name": "MC Grade Test"
}, headers=H)
r.raise_for_status()
plan = r.json()
topic_ids = [t["topic_id"] for t in plan["planned_topics"]]
print(f"plan OK ({len(topic_ids)} topics)")

# 4. Generate exam
r = requests.post(f"{BASE}/questions/exam/generate", json={
    "study_plan_id": plan["id"],
    "topic_ids": topic_ids, "duration_minutes": 20, "difficulty_mix": {"2": 0.3, "3": 0.5, "4": 0.2}
}, headers=H)
r.raise_for_status()
exam = r.json()
q = exam["questions"][0]
print(f"exam OK: {len(exam['questions'])} questions")
print(f"  q1 difficulty={q.get('difficulty')} bloom={q.get('bloom_level')} type={q['type']}")
assert "difficulty" in q and "bloom_level" in q, "exam question missing new fields"

# 5. Submit the EXACT correct answer for every MC question -> all must be correct
correct_answers = {}
# We need correct answers; fetch them from the DB via the exam result path instead:
# Submit with a known-wrong answer first is useless. Instead read answers via questions endpoint?
# Simpler: submit exact answer by asking the API for question detail is not available;
# so pull correct answers directly from the DB.
import sqlite3, glob, os
db_path = os.path.join(os.path.dirname(__file__), "..", "study_twin.db")
conn = sqlite3.connect(db_path)
cur = conn.cursor()
cur.execute("SELECT id, correct_answer, type FROM questions WHERE json_extract(metadata, '$.exam_id') IS NOT NULL ORDER BY created_at DESC LIMIT 20")
rows = cur.fetchall()
conn.close()
qmap = {r[0]: (r[1], r[2]) for r in rows}
print(f"db: {len(rows)} exam questions found")

answers = {}
for item in exam["questions"]:
    qid = item["question_id"]
    if qid in qmap:
        answers[qid] = qmap[qid][0]  # exact correct answer

r = requests.post(f"{BASE}/questions/exam/submit", json={
    "exam_id": exam["id"], "answers": answers, "time_taken_seconds": {"x": 5}
}, headers=H)
r.raise_for_status()
result = r.json()
print(f"submit OK: score={result['score']:.0%} correct={result['correct']}/{result['total_questions']}")

if result["correct"] == result["total_questions"]:
    print("PASS: multiple-choice exact answers graded correct")
else:
    print("FAIL: expected all correct, got", result)
    raise SystemExit(1)
