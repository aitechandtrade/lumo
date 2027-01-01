from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List
import uuid
from datetime import datetime

from app.db.session import get_db
from app.db.models import (
    User, StudyPlan, PlannedTopic, Topic, PlanAdaptation, SyllabusDocument
)
from app.models.schemas import (
    StudyPlanGenerateRequest, StudyPlanResponse, PlannedTopicResponse,
    PlanAdaptationResponse, PlannedTopicUpdate, PlanAdaptationCreate,
    ResourceResponse, TopicResponse, TopicStatus,
    PlanStatus, Modality, ErrorResponse
)
from app.services.study_plan import generate_study_plan
from app.services.learning_style import assess_learning_style
from app.db.models import LearningStyleProfile
from app.api.deps import get_current_user_id

router = APIRouter(prefix="/study-plans", tags=["study-plans"])


async def get_user_profile(db: AsyncSession, user_id: str):
    """Get user's learning style profile."""
    result = await db.execute(
        select(LearningStyleProfile).where(LearningStyleProfile.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def get_topics_for_documents(db: AsyncSession, document_ids: List[str], user_id: str):
    """Get all topics for given documents."""
    # Verify documents belong to user
    doc_result = await db.execute(
        select(SyllabusDocument).where(
            SyllabusDocument.id.in_(document_ids),
            SyllabusDocument.user_id == user_id,
            SyllabusDocument.processing_status == "completed"
        )
    )
    documents = doc_result.scalars().all()
    
    if len(documents) != len(document_ids):
        raise HTTPException(status_code=400, detail="Some documents not found or not processed")
    
    # Get topics
    topic_result = await db.execute(
        select(Topic).where(Topic.document_id.in_(document_ids))
        .order_by(Topic.order_index)
    )
    return topic_result.scalars().all()


@router.post("/generate", response_model=StudyPlanResponse)
async def generate_study_plan_endpoint(
    request: StudyPlanGenerateRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Generate a personalized study plan."""
    
    # Get learning profile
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
    
    # Get topics
    topics = await get_topics_for_documents(db, request.document_ids, user_id)
    if not topics:
        raise HTTPException(status_code=400, detail="No topics found in selected documents")
    
    # Convert to response models
    from app.models.schemas import TopicResponse, Difficulty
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
    
    # Generate plan
    plan_response = await generate_study_plan(profile_response, topic_responses, request)
    
    # Save to database
    plan = StudyPlan(
        id=plan_response.id,
        user_id=user_id,
        name=plan_response.name,
        target_date=plan_response.target_date,
        hours_per_week=plan_response.hours_per_week,
        status=PlanStatus.ACTIVE,
        generated_at=plan_response.generated_at,
    )
    db.add(plan)
    
    for pt in plan_response.planned_topics:
        planned_topic = PlannedTopic(
            id=pt.id,
            study_plan_id=plan.id,
            topic_id=pt.topic_id,
            order=pt.order,
            scheduled_date=pt.scheduled_date,
            estimated_minutes=pt.estimated_minutes,
            mastery_target=pt.mastery_target,
            current_mastery=pt.current_mastery,
            status=pt.status,
            resources=[r.model_dump() for r in pt.resources],
            practice_question_ids=pt.practice_question_ids,
        )
        db.add(planned_topic)
    
    await db.commit()
    
    return plan_response


@router.get("", response_model=List[StudyPlanResponse])
async def list_study_plans(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """List all study plans for the user."""
    
    result = await db.execute(
        select(StudyPlan).where(StudyPlan.user_id == user_id)
        .order_by(StudyPlan.generated_at.desc())
        .options(selectinload(StudyPlan.planned_topics).selectinload(PlannedTopic.topic))
    )
    plans = result.scalars().all()
    
    return [_plan_to_response(plan) for plan in plans]


@router.get("/{plan_id}", response_model=StudyPlanResponse)
async def get_study_plan(
    plan_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get a specific study plan with all details."""
    
    result = await db.execute(
        select(StudyPlan).where(
            StudyPlan.id == plan_id,
            StudyPlan.user_id == user_id
        ).options(selectinload(StudyPlan.planned_topics).selectinload(PlannedTopic.topic))
    )
    plan = result.scalar_one_or_none()
    
    if not plan:
        raise HTTPException(status_code=404, detail="Study plan not found")
    
    return _plan_to_response(plan)


@router.get("/{plan_id}/adaptations", response_model=List[PlanAdaptationResponse])
async def get_plan_adaptations(
    plan_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get adaptation history for a study plan."""
    
    # Verify plan ownership
    plan_result = await db.execute(
        select(StudyPlan).where(StudyPlan.id == plan_id, StudyPlan.user_id == user_id)
    )
    if not plan_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Study plan not found")
    
    result = await db.execute(
        select(PlanAdaptation).where(PlanAdaptation.study_plan_id == plan_id)
        .order_by(PlanAdaptation.created_at.desc())
    )
    adaptations = result.scalars().all()
    
    return [
        PlanAdaptationResponse(
            id=a.id,
            adaptation_type=a.adaptation_type,
            reason=a.reason,
            changes=a.changes,
            created_at=a.created_at,
        )
        for a in adaptations
    ]


@router.post("/{plan_id}/adapt")
async def adapt_study_plan(
    plan_id: str,
    body: PlanAdaptationCreate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Record a study plan adaptation."""
    
    plan_result = await db.execute(
        select(StudyPlan).where(StudyPlan.id == plan_id, StudyPlan.user_id == user_id)
    )
    plan = plan_result.scalar_one_or_none()
    
    if not plan:
        raise HTTPException(status_code=404, detail="Study plan not found")
    
    adaptation = PlanAdaptation(
        id=str(uuid.uuid4()),
        study_plan_id=plan_id,
        adaptation_type=body.adaptation_type,
        reason=body.reason,
        changes=body.changes,
    )
    db.add(adaptation)
    plan.updated_at = datetime.utcnow()
    await db.commit()
    
    return {"message": "Adaptation recorded", "adaptation_id": adaptation.id}


@router.patch("/{plan_id}/topics/{topic_id}")
async def update_planned_topic(
    plan_id: str,
    topic_id: str,
    body: PlannedTopicUpdate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Update a planned topic's status or progress."""
    
    plan_result = await db.execute(
        select(StudyPlan).where(StudyPlan.id == plan_id, StudyPlan.user_id == user_id)
    )
    if not plan_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Study plan not found")
    
    result = await db.execute(
        select(PlannedTopic).where(
            PlannedTopic.id == topic_id,
            PlannedTopic.study_plan_id == plan_id
        )
    )
    pt = result.scalar_one_or_none()
    
    if not pt:
        raise HTTPException(status_code=404, detail="Planned topic not found")
    
    if body.status is not None:
        pt.status = body.status
        if body.status == TopicStatus.COMPLETED:
            pt.completed_at = datetime.utcnow()
            pt.current_mastery = pt.mastery_target
    
    if body.current_mastery is not None:
        pt.current_mastery = max(0, min(1, body.current_mastery))
    
    if body.scheduled_date is not None:
        pt.scheduled_date = body.scheduled_date
    
    await db.commit()
    
    return {"message": "Topic updated", "topic_id": pt.id}


def _plan_to_response(plan: StudyPlan) -> StudyPlanResponse:
    """Convert StudyPlan model to response."""
    from app.models.schemas import PlannedTopicResponse, ResourceResponse, Modality
    
    planned_topics = []
    for pt in sorted(plan.planned_topics, key=lambda x: x.order):
        resources = [
            ResourceResponse(
                type=r["type"],
                title=r["title"],
                content=r.get("content", ""),
                modality=Modality(r["modality"]),
                duration_minutes=r["duration_minutes"],
                url=r.get("url"),
            )
            for r in pt.resources
        ]
        
        planned_topics.append(PlannedTopicResponse(
            id=pt.id,
            topic_id=pt.topic_id,
            topic_name=pt.topic.name if getattr(pt, "topic", None) else "",
            order=pt.order,
            scheduled_date=pt.scheduled_date,
            estimated_minutes=pt.estimated_minutes,
            mastery_target=pt.mastery_target,
            current_mastery=pt.current_mastery,
            status=pt.status,
            resources=resources,
            practice_question_ids=pt.practice_question_ids,
        ))
    
    return StudyPlanResponse(
        id=plan.id,
        name=plan.name,
        target_date=plan.target_date,
        hours_per_week=plan.hours_per_week,
        status=plan.status,
        generated_at=plan.generated_at,
        planned_topics=planned_topics,
        total_estimated_hours=sum(pt.estimated_minutes for pt in plan.planned_topics) / 60,
    )