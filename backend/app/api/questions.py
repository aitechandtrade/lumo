from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
import uuid
from datetime import datetime

from app.db.session import get_db
from app.db.models import (
    User, Topic, Question, QuestionAttempt, PlannedTopic, StudyPlan,
    LearningStyleProfile, QuestionTypeEnum
)
from app.models.schemas import (
    QuestionGenerateRequest, QuestionResponse, QuestionAttemptRequest,
    QuestionAttemptResponse, ExamGenerateRequest, ExamResponse,
    ExamQuestionResponse, ExamSubmitRequest, ExamResultResponse,
    TopicResponse, Difficulty, BloomLevel, QuestionType, Modality,
    LearningStyleProfileResponse
)
from app.services.question_engine import (
    generate_questions, evaluate_answer, generate_personalized_explanation,
    generate_exam_questions
)
from app.services.vector_store import vector_store
from app.api.deps import get_current_user_id

router = APIRouter(prefix="/questions", tags=["questions"])


async def get_user_profile(db: AsyncSession, user_id: str) -> LearningStyleProfileResponse:
    """Get user's learning style profile as response model."""
    from app.db.models import LearningStyleProfile
    result = await db.execute(
        select(LearningStyleProfile).where(LearningStyleProfile.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    
    if not profile:
        raise HTTPException(status_code=400, detail="Learning style profile not found")
    
    return LearningStyleProfileResponse(
        id=profile.id,
        user_id=profile.user_id,
        visual=profile.visual,
        auditory=profile.auditory,
        reading_writing=profile.reading_writing,
        kinesthetic=profile.kinesthetic,
        prefers_examples=profile.prefers_examples,
        prefers_analogies=profile.prefers_analogies,
        prefers_step_by_step=profile.prefers_step_by_step,
        prefers_big_picture_first=profile.prefers_big_picture_first,
        working_memory_capacity=profile.working_memory_capacity,
        attention_span_minutes=profile.attention_span_minutes,
        primary_modality=profile.primary_modality,
        explanation_style=profile.explanation_style,
        created_at=profile.created_at,
    )


@router.post("/generate", response_model=List[QuestionResponse])
async def generate_questions_endpoint(
    request: QuestionGenerateRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Generate adaptive practice questions for a topic."""
    
    # Get topic
    topic_result = await db.execute(
        select(Topic).where(Topic.id == request.topic_id)
    )
    topic = topic_result.scalar_one_or_none()
    
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    
    # Get user profile
    profile = await get_user_profile(db, user_id)
    
    # Get relevant context chunks from vector store
    context_chunks = await vector_store.search(
        query=topic.name,
        user_id=user_id,
        n_results=3,
    )
    context_texts = [c["content"] for c in context_chunks]
    
    # Convert topic to response model
    from app.models.schemas import TopicResponse
    topic_response = TopicResponse(
        id=topic.id,
        name=topic.name,
        description=topic.description,
        difficulty=topic.difficulty,
        prerequisites=topic.prerequisites,
        estimated_hours=topic.estimated_hours,
        bloom_distribution=topic.bloom_distribution,
        importance_weight=topic.importance_weight,
        order_index=topic.order_index,
    )
    
    # Generate questions
    questions = await generate_questions(request, topic_response, profile, context_texts)
    
    # Save questions to database
    for q in questions:
        db_question = Question(
            id=q.id,
            topic_id=q.topic_id,
            type=q.type,
            difficulty=q.difficulty,
            bloom_level=q.bloom_level,
            stem=q.stem,
            options=q.options,
            correct_answer=q.correct_answer,
            explanation=q.explanation,
            learning_style_adaptation={
                "primary_modality": profile.primary_modality.value,
                "explanation_style": profile.explanation_style,
            },
            time_estimate_seconds=q.time_estimate_seconds,
            extra_metadata=q.metadata,
        )
        db.add(db_question)
    
    await db.commit()
    
    return questions


@router.post("/{question_id}/answer", response_model=QuestionAttemptResponse)
async def answer_question(
    question_id: str,
    request: QuestionAttemptRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Submit an answer and get personalized feedback."""
    
    # Get question
    question_result = await db.execute(
        select(Question).where(Question.id == question_id)
    )
    question = question_result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    
    # Get user profile
    profile = await get_user_profile(db, user_id)
    
    # Convert to response model
    from app.models.schemas import QuestionResponse
    question_response = QuestionResponse(
        id=question.id,
        topic_id=question.topic_id,
        topic_name="",  # Would load topic
        type=question.type,
        difficulty=question.difficulty,
        bloom_level=question.bloom_level,
        stem=question.stem,
        options=question.options,
        correct_answer=question.correct_answer,
        explanation=question.explanation,
        time_estimate_seconds=question.time_estimate_seconds,
        metadata=question.extra_metadata or {},
    )
    
    # Evaluate answer
    attempt_response = await evaluate_answer(question_response, request.user_answer, profile)
    
    # Record attempt
    attempt = QuestionAttempt(
        id=str(uuid.uuid4()),
        user_id=user_id,
        question_id=question_id,
        user_answer=request.user_answer,
        is_correct=attempt_response.is_correct,
        time_taken_seconds=request.time_taken_seconds,
        confidence_rating=request.confidence_rating,
    )
    db.add(attempt)
    
    # Update user progress for this topic
    from app.db.models import UserProgress
    progress_result = await db.execute(
        select(UserProgress).where(
            UserProgress.user_id == user_id,
            UserProgress.topic_id == question.topic_id
        )
    )
    progress = progress_result.scalar_one_or_none()
    
    if not progress:
        progress = UserProgress(
            id=str(uuid.uuid4()),
            user_id=user_id,
            topic_id=question.topic_id,
            mastery_level=0.0,
            total_questions_attempted=0,
            correct_answers=0,
            total_time_seconds=0,
        )
        db.add(progress)
    
    progress.total_questions_attempted += 1
    if attempt_response.is_correct:
        progress.correct_answers += 1
    progress.total_time_seconds += request.time_taken_seconds
    progress.mastery_level = max(0, min(1, progress.mastery_level + attempt_response.mastery_change))
    progress.last_studied_at = datetime.utcnow()
    
    # Update streak
    if progress.last_streak_date:
        days_diff = (datetime.utcnow().date() - progress.last_streak_date.date()).days
        if days_diff == 1:
            progress.streak_days += 1
        elif days_diff > 1:
            progress.streak_days = 1
    else:
        progress.streak_days = 1
    progress.last_streak_date = datetime.utcnow()

    # Sync mastery into any active study plan's planned topic
    pt_result = await db.execute(
        select(PlannedTopic)
        .join(StudyPlan, PlannedTopic.study_plan_id == StudyPlan.id)
        .where(
            StudyPlan.user_id == user_id,
            PlannedTopic.topic_id == question.topic_id,
            PlannedTopic.status.in_(["pending", "in_progress"]),
        )
    )
    for pt in pt_result.scalars().all():
        pt.current_mastery = progress.mastery_level
        if progress.mastery_level >= pt.mastery_target:
            pt.status = "completed"
            pt.completed_at = datetime.utcnow()
    
    await db.commit()
    
    return attempt_response


@router.get("/topic/{topic_id}", response_model=List[QuestionResponse])
async def get_topic_questions(
    topic_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get all generated questions for a topic."""
    
    result = await db.execute(
        select(Question).where(Question.topic_id == topic_id)
        .order_by(Question.created_at.desc())
    )
    questions = result.scalars().all()
    
    return [
        QuestionResponse(
            id=q.id,
            topic_id=q.topic_id,
            topic_name="",
            type=q.type,
            difficulty=q.difficulty,
            bloom_level=q.bloom_level,
            stem=q.stem,
            options=q.options,
            correct_answer=q.correct_answer,
            explanation=q.explanation,
            time_estimate_seconds=q.time_estimate_seconds,
            metadata=q.extra_metadata or {},
        )
        for q in questions
    ]


# ==================== Exam Simulator ====================

@router.post("/exam/generate", response_model=ExamResponse)
async def generate_exam(
    request: ExamGenerateRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Generate a full practice exam."""
    
    # Get study plan
    plan_result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == request.study_plan_id,
            StudyPlan.user_id == user_id
        ).options(selectinload(StudyPlan.planned_topics))
    )
    plan = plan_result.scalar_one_or_none()
    
    if not plan:
        raise HTTPException(status_code=404, detail="Study plan not found")
    
    # Get topics
    if request.topic_ids:
        topic_result = await db.execute(
            select(Topic).where(Topic.id.in_(request.topic_ids))
        )
        topics = topic_result.scalars().all()
    else:
        # Use all topics from plan
        topic_ids = [pt.topic_id for pt in plan.planned_topics]
        topic_result = await db.execute(
            select(Topic).where(Topic.id.in_(topic_ids))
        )
        topics = topic_result.scalars().all()
    
    if not topics:
        raise HTTPException(status_code=400, detail="No topics found for exam")
    
    # Get user profile
    profile = await get_user_profile(db, user_id)
    
    # Convert topics
    from app.models.schemas import TopicResponse
    topic_responses = [
        TopicResponse(
            id=t.id,
            name=t.name,
            description=t.description,
            difficulty=t.difficulty,
            prerequisites=t.prerequisites,
            estimated_hours=t.estimated_hours,
            bloom_distribution=t.bloom_distribution,
            importance_weight=t.importance_weight,
            order_index=t.order_index,
        )
        for t in topics
    ]
    
    # Generate exam questions (convert string keys back to Difficulty enum)
    difficulty_mix = {Difficulty(int(k)): v for k, v in request.difficulty_mix.items()}
    questions = await generate_exam_questions(
        topic_responses,
        profile,
        request.duration_minutes,
        difficulty_mix,
    )
    
    # Save exam questions
    exam_id = str(uuid.uuid4())
    for q in questions:
        db_question = Question(
            id=q.id,
            topic_id=q.topic_id,
            type=q.type,
            difficulty=q.difficulty,
            bloom_level=q.bloom_level,
            stem=q.stem,
            options=q.options,
            correct_answer=q.correct_answer,
            explanation=q.explanation,
            learning_style_adaptation={
                "primary_modality": profile.primary_modality.value,
                "explanation_style": profile.explanation_style,
            },
            time_estimate_seconds=q.time_estimate_seconds,
            extra_metadata={**q.metadata, "exam_id": exam_id},
        )
        db.add(db_question)
    
    await db.commit()
    
    # Create exam response
    started_at = datetime.utcnow()
    expires_at = started_at + timedelta(minutes=request.duration_minutes + 10)  # Buffer
    
    return ExamResponse(
        id=exam_id,
        questions=[
            ExamQuestionResponse(
                id=str(uuid.uuid4()),
                question_id=q.id,
                order=i,
                stem=q.stem,
                options=q.options,
                type=q.type,
                topic_name=next((t.name for t in topic_responses if t.id == q.topic_id), ""),
                difficulty=int(q.difficulty),
                bloom_level=q.bloom_level.value,
                time_estimate_seconds=q.time_estimate_seconds,
            )
            for i, q in enumerate(questions)
        ],
        total_duration_minutes=request.duration_minutes,
        started_at=started_at,
        expires_at=expires_at,
    )


@router.post("/exam/submit", response_model=ExamResultResponse)
async def submit_exam(
    request: ExamSubmitRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Submit exam answers and get personalized results."""
    
    # For hackathon demo, we'll evaluate directly
    # In production, would fetch exam from storage
    
    profile = await get_user_profile(db, user_id)
    
    total = len(request.answers)
    correct = 0
    topic_scores = {}
    personalized_review = []
    weak_topics = []
    
    for question_id, user_answer in request.answers.items():
        # Get question
        question_result = await db.execute(
            select(Question).where(Question.id == question_id)
        )
        question = question_result.scalar_one_or_none()
        
        if not question:
            continue
        
        # Evaluate
        from app.models.schemas import QuestionResponse
        question_response = QuestionResponse(
            id=question.id,
            topic_id=question.topic_id,
            topic_name="",
            type=question.type,
            difficulty=question.difficulty,
            bloom_level=question.bloom_level,
            stem=question.stem,
            options=question.options,
            correct_answer=question.correct_answer,
            explanation=question.explanation,
            time_estimate_seconds=question.time_estimate_seconds,
            metadata=question.extra_metadata or {},
        )
        
        is_correct = False
        # question.type may be a db enum member, a string, or a schema enum member;
        # all compare equal via their str values, so check the canonical value.
        if question.type in (QuestionTypeEnum.MULTIPLE_CHOICE, QuestionType.MULTIPLE_CHOICE, "multiple_choice"):
            is_correct = user_answer.strip().upper() == question.correct_answer.strip().upper()
        else:
            is_correct = await _ai_evaluate_answer(question_response, user_answer, profile)
        
        if is_correct:
            correct += 1
        else:
            # Get topic name
            topic_result = await db.execute(select(Topic).where(Topic.id == question.topic_id))
            topic = topic_result.scalar_one_or_none()
            topic_name = topic.name if topic else "Unknown"
            
            if topic_name not in weak_topics:
                weak_topics.append(topic_name)
            
            # Generate personalized review
            review_explanation = question.explanation
            personalized_review.append({
                "question_id": question_id,
                "question": question.stem,
                "your_answer": user_answer,
                "correct_answer": question.correct_answer,
                "explanation": review_explanation,
                "topic": topic_name,
            })
        
        # Track topic scores
        topic_name = "Unknown"
        topic_result = await db.execute(select(Topic).where(Topic.id == question.topic_id))
        topic = topic_result.scalar_one_or_none()
        if topic:
            topic_name = topic.name
        
        if topic_name not in topic_scores:
            topic_scores[topic_name] = {"correct": 0, "total": 0, "mastery_change": 0}
        
        topic_scores[topic_name]["total"] += 1
        if is_correct:
            topic_scores[topic_name]["correct"] += 1
            topic_scores[topic_name]["mastery_change"] += 0.1
        else:
            topic_scores[topic_name]["mastery_change"] -= 0.05
    
    score = correct / total if total > 0 else 0
    
    # Format topic breakdown
    topic_breakdown = {}
    for topic_name, data in topic_scores.items():
        topic_breakdown[topic_name] = {
            "score": data["correct"] / data["total"] if data["total"] > 0 else 0,
            "questions": data["total"],
            "correct": data["correct"],
            "mastery_change": data["mastery_change"],
        }
    
    # Generate retake questions for weak topics
    retake_questions = []
    if weak_topics:
        weak_topic_objects = []
        wt_result = await db.execute(select(Topic).where(Topic.name.in_(weak_topics)))
        weak_topic_objects = list(wt_result.scalars().all())
        
        if weak_topic_objects:
            weak_topic_responses = [
                TopicResponse(
                    id=t.id,
                    name=t.name,
                    description=t.description,
                    difficulty=t.difficulty,
                    prerequisites=t.prerequisites,
                    estimated_hours=t.estimated_hours,
                    bloom_distribution=t.bloom_distribution,
                    importance_weight=t.importance_weight,
                    order_index=t.order_index,
                )
                for t in weak_topic_objects
            ]
            
            retake_qs = await generate_exam_questions(
                weak_topic_responses,
                profile,
                15,  # 15 min retake
                {Difficulty.TWO: 0.3, Difficulty.THREE: 0.5, Difficulty.FOUR: 0.2},
                num_questions=min(5, len(weak_topics) * 2),
            )
            
            retake_questions = [
                ExamQuestionResponse(
                    id=str(uuid.uuid4()),
                    question_id=q.id,
                    order=i,
                    stem=q.stem,
                    options=q.options,
                    type=q.type,
                    topic_name=next((t.name for t in weak_topic_responses if t.id == q.topic_id), ""),
                    difficulty=int(q.difficulty),
                    bloom_level=q.bloom_level.value,
                    time_estimate_seconds=q.time_estimate_seconds,
                )
                for i, q in enumerate(retake_qs)
            ]
    
    return ExamResultResponse(
        score=score,
        total_questions=total,
        correct=correct,
        incorrect=total - correct,
        time_taken_seconds=sum(request.time_taken_seconds.values()),
        topic_breakdown=topic_breakdown,
        personalized_review=personalized_review,
        weak_topics=weak_topics,
        retake_questions=retake_questions,
    )


async def _ai_evaluate_answer(question, user_answer, profile):
    """Evaluate open-ended answer with AI."""
    from app.services.openai_client import openai_client
    import json
    
    messages = [
        {"role": "system", "content": "You are an expert evaluator. Determine if the student's answer demonstrates understanding. Return JSON: {'correct': boolean, 'reasoning': '...'}"},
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
        # Fallback
        keywords = question.correct_answer.lower().split()
        user_words = user_answer.lower().split()
        matches = sum(1 for k in keywords if k in user_words)
        return matches >= len(keywords) * 0.5


from datetime import timedelta