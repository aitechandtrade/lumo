from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid

from app.db.session import get_db
from app.db.models import User, LearningStyleProfile
from app.models.schemas import (
    LearningStyleQuizResponse, LearningStyleProfileResponse, ErrorResponse
)
from app.services.learning_style import assess_learning_style
from app.api.deps import get_current_user_id

router = APIRouter(prefix="/learning-style", tags=["learning-style"])


@router.post("/assess", response_model=LearningStyleProfileResponse)
async def assess_learning_style_endpoint(
    quiz: LearningStyleQuizResponse,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Submit learning style quiz and get personalized profile."""
    
    # Verify user exists
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Assess learning style
    profile_data = await assess_learning_style(quiz)
    
    # Check if profile already exists
    result = await db.execute(
        select(LearningStyleProfile).where(LearningStyleProfile.user_id == user_id)
    )
    existing = result.scalar_one_or_none()
    
    if existing:
        # Update existing
        existing.visual = profile_data.visual
        existing.auditory = profile_data.auditory
        existing.reading_writing = profile_data.reading_writing
        existing.kinesthetic = profile_data.kinesthetic
        existing.prefers_examples = profile_data.prefers_examples
        existing.prefers_analogies = profile_data.prefers_analogies
        existing.prefers_step_by_step = profile_data.prefers_step_by_step
        existing.prefers_big_picture_first = profile_data.prefers_big_picture_first
        existing.working_memory_capacity = profile_data.working_memory_capacity
        existing.attention_span_minutes = profile_data.attention_span_minutes
        existing.primary_modality = profile_data.primary_modality
        existing.explanation_style = profile_data.explanation_style
        profile = existing
    else:
        # Create new
        profile = LearningStyleProfile(
            id=str(uuid.uuid4()),
            user_id=user_id,
            visual=profile_data.visual,
            auditory=profile_data.auditory,
            reading_writing=profile_data.reading_writing,
            kinesthetic=profile_data.kinesthetic,
            prefers_examples=profile_data.prefers_examples,
            prefers_analogies=profile_data.prefers_analogies,
            prefers_step_by_step=profile_data.prefers_step_by_step,
            prefers_big_picture_first=profile_data.prefers_big_picture_first,
            working_memory_capacity=profile_data.working_memory_capacity,
            attention_span_minutes=profile_data.attention_span_minutes,
            primary_modality=profile_data.primary_modality,
            explanation_style=profile_data.explanation_style,
        )
        db.add(profile)
    
    await db.commit()
    await db.refresh(profile)
    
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


@router.get("/profile", response_model=LearningStyleProfileResponse)
async def get_learning_style_profile(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get current learning style profile."""
    
    result = await db.execute(
        select(LearningStyleProfile).where(LearningStyleProfile.user_id == user_id)
    )
    profile = result.scalar_one_or_none()
    
    if not profile:
        raise HTTPException(status_code=404, detail="Learning style profile not found. Take the quiz first.")
    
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