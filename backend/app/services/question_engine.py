from app.services.openai_client import openai_client
from app.services.vector_store import vector_store
from app.models.schemas import (
    QuestionGenerateRequest, QuestionResponse, QuestionAttemptRequest, QuestionAttemptResponse,
    TopicResponse, LearningStyleProfileResponse, Modality, Difficulty, BloomLevel, QuestionType
)
import json
import logging
import re
from typing import List, Dict, Any, Optional
import uuid
import random

logger = logging.getLogger(__name__)


QUESTION_GENERATION_PROMPT = """You are an expert assessment designer creating personalized practice questions.

Given:
- Topic content (from syllabus/document)
- LearningStyleProfile (how THIS student learns)
- Target difficulty (1-5) and Bloom's level
- Question type preference

Generate a question that:
1. MATCHES MODALITY: Visual→diagram interpretation, Auditory→scenario/listening, Reading→text analysis, Kinesthetic→hands-on application
2. TARGETS RIGHT DIFFICULTY: 1=recall, 2=basic understanding, 3=application, 4=analysis, 5=synthesis/evaluation
3. INCLUDES PERSONALIZED EXPLANATION: Tuned to learning style (analogies for analogy-preferrers, step-by-step for sequential learners, big-picture-first for holistic learners)
4. ADAPTIVE METADATA: Includes hints for next-question adaptation

Return JSON:
{
  "topic_id": "uuid",
  "type": "multiple_choice|short_answer|explain|apply",
  "difficulty": 1-5,
  "bloom_level": "remember|understand|apply|analyze|evaluate|create",
  "stem": "Question text...",
  "options": ["A", "B", "C", "D"],  // Only for multiple_choice
  "correct_answer": "Answer text",
  "explanation": "Personalized explanation for THIS learner",
  "learning_style_adaptation": { /* the profile used */ },
  "time_estimate_seconds": 60,
  "metadata": {
    "hints_for_adaptation": {
      "if_correct": "increase_bloom_level|increase_difficulty|same",
      "if_incorrect": "decrease_bloom_level|decrease_difficulty|add_scaffold|change_modality",
      "key_concept_tested": "concept name",
      "common_misconception": "what students often get wrong"
    }
  }
}"""


EXPLANATION_PROMPT = """You are a master tutor explaining a concept to a specific student.

Student Profile:
- Primary Modality: {modality}
- Explanation Style: {style}
- Prefers Examples: {examples}
- Prefers Analogies: {analogies}
- Prefers Step-by-Step: {step_by_step}
- Prefers Big Picture First: {big_picture}
- Working Memory: {memory}
- Attention Span: {attention} minutes

Concept: {concept}
Context: {context}

RULES:
1. LEAD WITH PRIMARY MODALITY: Visual→diagram description/mental image, Auditory→verbal walkthrough, Reading→structured text, Kinesthetic→physical analogy/interaction
2. IF prefers_analogies: Include 1-2 concrete analogies
3. IF prefers_step_by_step: Number every step
4. IF prefers_big_picture_first: Start with "Why this matters" + mental model
5. WORKING MEMORY: {memory} → chunk into {chunk_size} pieces max
6. MAX 300 WORDS. No fluff. Make it CLICK.
7. Return JSON with: explanation, key_points[], analogy, visual_description"""


async def generate_questions(
    request: QuestionGenerateRequest,
    topic: TopicResponse,
    profile: LearningStyleProfileResponse,
    context_chunks: List[str] = None,
) -> List[QuestionResponse]:
    """Generate adaptive questions for a topic."""
    
    context = "\n\n".join(context_chunks) if context_chunks else topic.description or ""
    
    questions = []
    for i in range(request.num_questions):
        # Vary difficulty and Bloom's level
        difficulty = request.difficulty or Difficulty.THREE
        bloom = request.bloom_level or BloomLevel.UNDERSTAND
        q_type = request.question_types[i % len(request.question_types)]
        
        messages = [
            {"role": "system", "content": QUESTION_GENERATION_PROMPT},
            {"role": "user", "content": json.dumps({
                "topic": {
                    "id": topic.id,
                    "name": topic.name,
                    "description": topic.description,
                    "difficulty": topic.difficulty,
                    "bloom_distribution": topic.bloom_distribution,
                },
                "context": context[:8000],
                "learning_profile": {
                    "primary_modality": profile.primary_modality.value,
                    "explanation_style": profile.explanation_style,
                    "prefers_examples": profile.prefers_examples,
                    "prefers_analogies": profile.prefers_analogies,
                    "prefers_step_by_step": profile.prefers_step_by_step,
                    "prefers_big_picture_first": profile.prefers_big_picture_first,
                    "working_memory_capacity": profile.working_memory_capacity,
                    "attention_span_minutes": profile.attention_span_minutes,
                    "vark_scores": {
                        "visual": profile.visual,
                        "auditory": profile.auditory,
                        "reading": profile.reading_writing,
                        "kinesthetic": profile.kinesthetic,
                    }
                },
                "target": {
                    "difficulty": difficulty,
                    "bloom_level": bloom.value,
                    "type": q_type.value,
                },
                "question_index": i,
            })}
        ]
        
        try:
            result = await openai_client.chat_completion_json(messages, temperature=0.4)
            
            questions.append(QuestionResponse(
                id=str(uuid.uuid4()),
                topic_id=topic.id,
                topic_name=topic.name,
                type=QuestionType(result["type"]),
                difficulty=Difficulty(result["difficulty"]),
                bloom_level=BloomLevel(result["bloom_level"]),
                stem=result["stem"],
                options=result.get("options", []),
                correct_answer=result["correct_answer"],
                explanation=result["explanation"],
                time_estimate_seconds=result.get("time_estimate_seconds", 60),
                metadata=result.get("metadata", {}),
            ))
        except Exception as e:
            logger.error(f"Question generation failed for question {i}: {e}")
            # Content-grounded fallback question
            questions.append(_fallback_question(topic, profile, difficulty, bloom, q_type, context=context))
    
    return questions


STOPWORDS = {
    "this", "that", "with", "from", "into", "their", "which", "through", "where",
    "while", "these", "those", "each", "other", "more", "than", "then", "they",
    "them", "also", "such", "being", "between", "during", "about", "after",
    "before", "because", "students", "should", "explain", "describe", "compare",
    "identify", "understand", "practice", "able", "named", "called", "makes",
    "made", "takes", "place", "focus", "material", "concept", "principles",
    "process", "processes", "following", "first", "second", "three", "four",
}


def _fact_sentences(text: str) -> List[str]:
    """Extract complete factual sentences from raw or chunked syllabus text."""
    import re
    sentences: List[str] = []
    for raw in (text or "").splitlines():
        line = re.sub(r"\s+", " ", re.sub(r"#{1,6}\s*", "", raw)).strip()
        if not (line and line[0].isupper()):
            continue
        for part in re.split(r"(?<=[.!?])\s+", line):
            part = part.strip()
            if (
                40 <= len(part) <= 500
                and len(part.split()) >= 7
                and part.endswith((".", "!", "?"))
            ):
                sentences.append(part)
    return sentences


def _salient_terms(text: str) -> List[str]:
    import re
    words = re.findall(r"\b[A-Za-z][A-Za-z-]{4,}\b", text)
    unique = {w for w in words if w.lower() not in STOPWORDS}
    return sorted(unique, key=lambda w: (w[0].isupper(), len(w)), reverse=True)


def _fallback_question(
    topic: TopicResponse,
    profile: LearningStyleProfileResponse,
    difficulty: Difficulty,
    bloom: BloomLevel,
    q_type: QuestionType,
    context: str = "",
) -> QuestionResponse:
    """Content-grounded offline fallback: builds a cloze / fact question from the syllabus."""
    modality = profile.primary_modality
    source = context or topic.description or f"{topic.name} is a key topic in this course."
    facts = _fact_sentences(source)
    if not facts:
        facts = [f"{topic.name} covers the essential concepts and mechanisms introduced in this unit."]

    # Prefer a sentence from this topic's description when available
    seed = facts[0]
    if topic.description:
        topic_facts = _fact_sentences(topic.description)
        if topic_facts:
            seed = topic_facts[random.randrange(len(topic_facts))]

    terms = _salient_terms(seed)
    pool = [t for t in _salient_terms(" ".join(facts)) if t.lower() not in {x.lower() for x in terms}]

    modality_lead = {
        Modality.VISUAL: f"Picture the concept map for {topic.name}. Which term completes this statement?",
        Modality.AUDITORY: f"Listen to this recapped explanation of {topic.name}. Which term completes it?",
        Modality.READING: f"From your reading on {topic.name}, which term best completes this statement?",
        Modality.KINESTHETIC: f"While working through a hands-on example of {topic.name}, which term fits?",
    }.get(modality, f"Which term best completes this statement about {topic.name}?")

    if terms:
        correct = terms[0]
        blanked = re.sub(r"\b" + re.escape(correct) + r"\b", "______", seed, count=1, flags=re.IGNORECASE)
        stem = f"{modality_lead}\n\n\"{blanked}\""
        distractor_pool = pool + [t for t in terms[1:] if t.lower() != correct.lower()]
    else:
        correct = topic.name
        blanked = seed
        stem = f"{modality_lead}\n\n\"{blanked}\""
        distractor_pool = pool

    seen = {correct.lower()}
    distractors = []
    for candidate in distractor_pool:
        if candidate.lower() not in seen and len(candidate) >= 5:
            distractors.append(candidate)
            seen.add(candidate.lower())
        if len(distractors) == 3:
            break
    while len(distractors) < 3:
        filler = f"Unrelated {['structure', 'pathway', 'mechanism', 'factor'][len(distractors)]}"
        if filler.lower() not in seen:
            distractors.append(filler)
            seen.add(filler.lower())

    options = [correct] + distractors
    if q_type == QuestionType.MULTIPLE_CHOICE:
        random.shuffle(options)

    style_tip = {
        Modality.VISUAL: "Sketch a quick diagram labeling the parts mentioned in this sentence.",
        Modality.AUDITORY: "Say the sentence aloud in your own words to lock it in.",
        Modality.READING: "Underline the key definition in your notes and re-read it once.",
        Modality.KINESTHETIC: "Act out or model the process described here step by step.",
    }.get(modality, "Review the key definition in your notes.")

    if profile.prefers_analogies:
        style_tip += " Try connecting it to a real-world analogy before your next question."
    explanation = (
        f"From your syllabus: \"{seed}\"\n\n{style_tip}"
    )

    return QuestionResponse(
        id=str(uuid.uuid4()),
        topic_id=topic.id,
        topic_name=topic.name,
        type=q_type,
        difficulty=difficulty,
        bloom_level=bloom,
        stem=stem,
        options=options if q_type == QuestionType.MULTIPLE_CHOICE else [],
        correct_answer=correct,
        explanation=explanation,
        time_estimate_seconds=60,
        metadata={
            "hints_for_adaptation": {
                "if_correct": "increase_difficulty",
                "if_incorrect": "add_scaffold",
                "key_concept_tested": correct,
                "common_misconception": f"Confusing {correct} with similar terms from this unit",
            }
        },
    )


async def generate_personalized_explanation(
    concept: str,
    profile: LearningStyleProfileResponse,
    context: str = "",
) -> Dict[str, Any]:
    """Generate a personalized explanation for a concept."""
    
    modality = profile.primary_modality
    chunk_size = 3 if profile.working_memory_capacity == "low" else (5 if profile.working_memory_capacity == "medium" else 7)
    
    messages = [
        {"role": "system", "content": EXPLANATION_PROMPT.format(
            modality=modality.value,
            style=profile.explanation_style,
            examples=profile.prefers_examples,
            analogies=profile.prefers_analogies,
            step_by_step=profile.prefers_step_by_step,
            big_picture=profile.prefers_big_picture_first,
            memory=profile.working_memory_capacity,
            attention=profile.attention_span_minutes,
            chunk_size=chunk_size,
            concept=concept,
            context=context[:3000],
        )},
        {"role": "user", "content": f"Explain: {concept}"}
    ]
    
    try:
        result = await openai_client.chat_completion_json(messages, temperature=0.5)
        return result
    except Exception as e:
        facts = _fact_sentences(context)[:4]
        key_points = facts or [f"Core idea of {concept}", "Key mechanism", "How it applies"]
        modality_tip = {
            Modality.VISUAL: "visualize it as a labeled diagram",
            Modality.AUDITORY: "talk through it aloud step by step",
            Modality.READING: "write a short structured summary",
            Modality.KINESTHETIC: "model or act out the process",
        }.get(modality, "review the core definition")
        explanation = (
            (f"Why it matters: {facts[0]}\n\n" if facts else "")
            + (("\n".join(f"• {f}" for f in facts) + "\n\n") if facts else "")
            + f"As a {modality.value} learner, try to {modality_tip} to make {concept} click."
        )
        return {
            "explanation": explanation,
            "key_points": key_points,
            "analogy": f"Think of {concept} like a {'map' if modality == Modality.VISUAL else 'recipe' if modality == Modality.READING else 'conversation' if modality == Modality.AUDITORY else 'LEGO set'} - its parts work together to produce one result.",
            "visual_description": f"A diagram showing {concept} with labeled components and arrows indicating relationships." if modality == Modality.VISUAL else None,
        }


async def evaluate_answer(
    question: QuestionResponse,
    user_answer: str,
    profile: LearningStyleProfileResponse,
) -> QuestionAttemptResponse:
    """Evaluate user's answer and provide personalized feedback."""
    
    # Simple evaluation for multiple choice
    if question.type == QuestionType.MULTIPLE_CHOICE:
        is_correct = user_answer.strip().upper() == question.correct_answer.strip().upper()
    else:
        # For open-ended, use AI to evaluate
        is_correct = await _ai_evaluate_answer(question, user_answer, profile)
    
    # Generate personalized feedback
    if is_correct:
        feedback = f"Correct! {question.explanation}"
        mastery_change = 0.1
        adaptation = None
    else:
        feedback = f"Not quite. {question.explanation}\n\nLet me explain differently: "
        feedback += await _generate_remedial_explanation(question, profile)
        mastery_change = -0.05
        adaptation = question.metadata.get("hints_for_adaptation", {}).get("if_incorrect")
    
    return QuestionAttemptResponse(
        is_correct=is_correct,
        correct_answer=question.correct_answer,
        personalized_explanation=feedback,
        mastery_change=mastery_change,
        next_question=None,  # Set by caller
        adaptation_suggestion=adaptation,
    )


async def _ai_evaluate_answer(
    question: QuestionResponse,
    user_answer: str,
    profile: LearningStyleProfileResponse,
) -> bool:
    """Use AI to evaluate open-ended answers."""
    messages = [
        {"role": "system", "content": "You are an expert evaluator. Determine if the student's answer demonstrates understanding of the concept. Be generous but accurate. Return JSON: {'correct': boolean, 'reasoning': '...'}"},
        {"role": "user", "content": json.dumps({
            "question": question.stem,
            "correct_answer": question.correct_answer,
            "user_answer": user_answer,
            "bloom_level": question.bloom_level.value,
        })}
    ]
    
    try:
        result = await openai_client.chat_completion_json(messages, temperature=0.1)
        return result.get("correct", False)
    except Exception:
        # Fallback: simple keyword matching
        keywords = question.correct_answer.lower().split()
        user_words = user_answer.lower().split()
        matches = sum(1 for k in keywords if k in user_words)
        return matches >= len(keywords) * 0.5


async def _generate_remedial_explanation(
    question: QuestionResponse,
    profile: LearningStyleProfileResponse,
) -> str:
    """Generate a different-modality explanation for incorrect answers."""
    # Switch modality for remediation
    modality_map = {
        Modality.VISUAL: Modality.READING,
        Modality.AUDITORY: Modality.VISUAL,
        Modality.READING: Modality.KINESTHETIC,
        Modality.KINESTHETIC: Modality.AUDITORY,
    }
    
    alt_modality = modality_map.get(profile.primary_modality, Modality.READING)
    
    messages = [
        {"role": "system", "content": f"Explain this concept for a {alt_modality.value} learner in 2-3 sentences. Be concrete and different from the original explanation."},
        {"role": "user", "content": f"Concept: {question.stem}\nCorrect answer: {question.correct_answer}"}
    ]
    
    try:
        return await openai_client.chat_completion(messages, temperature=0.5, max_tokens=200)
    except Exception:
        return f"Think of it this way: {question.correct_answer}"


async def generate_exam_questions(
    topics: List[TopicResponse],
    profile: LearningStyleProfileResponse,
    duration_minutes: int,
    difficulty_mix: Dict[Difficulty, float],
    num_questions: int = None,
) -> List[QuestionResponse]:
    """Generate a full practice exam with ONE AI call per topic (fast, demo-friendly)."""
    if num_questions is None:
        num_questions = max(5, duration_minutes // 3)  # ~3 min per question

    total_weight = sum(t.importance_weight for t in topics) or 1.0
    questions: List[QuestionResponse] = []

    for topic in topics:
        topic_q_count = max(1, round(num_questions * (topic.importance_weight / total_weight)))
        context = topic.description or ""

        messages = [
            {"role": "system", "content": EXAM_BATCH_PROMPT},
            {"role": "user", "content": json.dumps({
                "topic": {"id": topic.id, "name": topic.name, "description": topic.description,
                          "difficulty": int(topic.difficulty), "bloom_distribution": topic.bloom_distribution},
                "context": context[:6000],
                "num_questions": topic_q_count,
                "difficulty_mix": {str(int(k)): v for k, v in difficulty_mix.items()},
                "learning_profile": {
                    "primary_modality": profile.primary_modality.value,
                    "explanation_style": profile.explanation_style,
                    "prefers_analogies": profile.prefers_analogies,
                    "prefers_step_by_step": profile.prefers_step_by_step,
                },
            })}
        ]

        try:
            result = await openai_client.chat_completion_json(messages, temperature=0.4)
            for item in result.get("questions", []):
                questions.append(QuestionResponse(
                    id=str(uuid.uuid4()),
                    topic_id=topic.id,
                    topic_name=topic.name,
                    type=QuestionType.MULTIPLE_CHOICE,
                    difficulty=Difficulty(int(item.get("difficulty", 3))),
                    bloom_level=BloomLevel(item.get("bloom_level", "understand")),
                    stem=item["stem"],
                    options=item.get("options", []),
                    correct_answer=item["correct_answer"],
                    explanation=item["explanation"],
                    time_estimate_seconds=item.get("time_estimate_seconds", 90),
                    metadata={"key_concept_tested": item.get("key_concept_tested", topic.name)},
                ))
        except Exception as e:
            logger.error(f"Exam batch generation failed for {topic.name}: {e}")
            for _ in range(topic_q_count):
                questions.append(_fallback_question(topic, profile, Difficulty.THREE, BloomLevel.APPLY, QuestionType.MULTIPLE_CHOICE, context=context))

    random.shuffle(questions)
    return questions[:num_questions]


EXAM_BATCH_PROMPT = """You are an expert exam designer. Generate multiple-choice exam questions for ONE topic.

Return JSON:
{
  "questions": [
    {
      "stem": "Question text...",
      "options": ["A", "B", "C", "D"],
      "correct_answer": "exact text of the correct option",
      "difficulty": 1-5,
      "bloom_level": "remember|understand|apply|analyze|evaluate",
      "explanation": "Personalized explanation tuned to the student's learning style",
      "time_estimate_seconds": 90,
      "key_concept_tested": "concept"
    }
  ]
}

RULES:
- Generate EXACTLY num_questions questions
- 4 options each, exactly one correct, correct_answer must match one option verbatim
- Mix difficulty per difficulty_mix
- Explanations must match the learning profile (modality + explanation style)
- Every question must be answerable from the topic/context"""