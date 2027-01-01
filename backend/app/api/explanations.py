import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
import uuid

from app.db.session import get_db
from app.db.models import User, LearningStyleProfile, Topic
from app.models.schemas import (
    ExplainRequest, ExplainResponse, Modality, ErrorResponse
)
from app.services.question_engine import generate_personalized_explanation, _fact_sentences
from app.services.vector_store import vector_store
from app.api.deps import get_current_user_id

router = APIRouter(prefix="/explain", tags=["explanations"])
logger = logging.getLogger(__name__)


async def get_user_profile(db: AsyncSession, user_id: str):
    """Get user's learning style profile."""
    result = await db.execute(
        select(LearningStyleProfile).where(LearningStyleProfile.user_id == user_id)
    )
    return result.scalar_one_or_none()


@router.post("", response_model=ExplainResponse)
async def explain_concept(
    request: ExplainRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get a personalized explanation for any concept."""
    
    # Get user profile
    profile = await get_user_profile(db, user_id)
    if not profile:
        raise HTTPException(status_code=400, detail="Learning style profile not found. Complete the quiz first.")
    
    # Convert to response model
    from app.models.schemas import LearningStyleProfileResponse
    profile_response = LearningStyleProfileResponse(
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
    
    # If the concept matches one of the student's topics, lead with that exact material
    from app.db.models import SyllabusDocument
    topics_result = await db.execute(
        select(Topic)
        .join(SyllabusDocument, Topic.document_id == SyllabusDocument.id)
        .where(SyllabusDocument.user_id == user_id)
    )
    user_topics = topics_result.scalars().all()
    concept_l = request.concept.lower()
    matched_topic = next(
        (t for t in user_topics if concept_l in t.name.lower() or t.name.lower() in concept_l),
        None,
    )

    # Get relevant context from the user's documents
    context_chunks = await vector_store.search(
        query=request.concept,
        user_id=user_id,
        n_results=3,
    )
    vector_context = "\n\n".join([c["content"] for c in context_chunks]) if context_chunks else (request.context or "")
    context = "\n\n".join(filter(None, [matched_topic.description if matched_topic else "", vector_context]))
    
    # Determine modality to use
    target_modality = request.target_modality or profile.primary_modality
    
    # Generate personalized explanation (use a cleaned concept name inside prose)
    import re as _re
    concept_label = _re.sub(
        r"^(how|what|why|when|where|which|explain|describe|tell me about)\s+(does|do|is|are|did|can|could|would)?\s*",
        "", request.concept.strip(), flags=_re.IGNORECASE,
    ).rstrip("? .").strip() or request.concept
    result = await generate_personalized_explanation(
        concept=concept_label,
        profile=profile_response,
        context=context,
    )
    
    # Also generate standard explanation for comparison
    standard_prompt = f"Explain {request.concept} clearly and concisely for a student. Max 200 words."
    from app.services.openai_client import openai_client
    try:
        standard_explanation = await openai_client.chat_completion(
            [{"role": "user", "content": standard_prompt}],
            temperature=0.5,
            max_tokens=300,
        )
    except Exception as e:
        logger.warning(f"Standard explanation generation failed ({e}); using fallback")
        sentences = _fact_sentences(context)
        standard_explanation = (
            (f"{request.concept}: " + " ".join(sentences[:3]))
            if sentences
            else f"{request.concept} is a core concept covered in your course materials. "
                 "A standard textbook explanation defines it formally and lists its key properties "
                 "without adapting to how you learn."
        )
    
    return ExplainResponse(
        concept=request.concept,
        standard_explanation=standard_explanation,
        personalized_explanation=result["explanation"],
        modality_used=target_modality,
        key_points=result.get("key_points", []),
        analogy=result.get("analogy"),
        visual_description=result.get("visual_description"),
    )


@router.get("/history", response_model=list[ExplainResponse])
async def get_explanation_history(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
    limit: int = 20,
):
    """Get user's explanation history (would need a table to store)."""
    # For hackathon demo, return empty - would implement with a history table
    return []


@router.get("/concepts/suggested")
async def get_suggested_concepts(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get suggested concepts to explore based on user's study plan."""
    
    # Get user's topics from study plans
    from app.db.models import StudyPlan, PlannedTopic, Topic
    from sqlalchemy.orm import selectinload
    
    result = await db.execute(
        select(StudyPlan).where(StudyPlan.user_id == user_id)
        .options(selectinload(StudyPlan.planned_topics).selectinload(PlannedTopic.topic))
        .order_by(StudyPlan.generated_at.desc())
        .limit(3)
    )
    plans = result.scalars().all()
    
    concepts = []
    for plan in plans:
        for pt in plan.planned_topics:
            if pt.topic and pt.status != "completed":
                concepts.append({
                    "topic_id": pt.topic.id,
                    "name": pt.topic.name,
                    "description": pt.topic.description,
                    "mastery": pt.current_mastery,
                    "status": pt.status,
                })
    
    # Sort by lowest mastery first
    concepts.sort(key=lambda x: x["mastery"])
    
    return {"suggested_concepts": concepts[:10]}