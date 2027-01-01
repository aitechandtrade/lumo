from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case
from sqlalchemy.orm import selectinload
from typing import List, Dict, Any
from datetime import datetime, timedelta

from app.db.session import get_db
from app.db.models import (
    User, UserProgress, Topic, QuestionAttempt, Question, StudyPlan, PlannedTopic
)
from app.models.schemas import ProgressResponse, ErrorResponse
from app.api.deps import get_current_user_id

router = APIRouter(prefix="/progress", tags=["progress"])


@router.get("", response_model=ProgressResponse)
async def get_progress_dashboard(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get comprehensive progress dashboard."""
    
    # Get user progress records
    progress_result = await db.execute(
        select(UserProgress).where(UserProgress.user_id == user_id)
        .options(selectinload(UserProgress.topic))
    )
    progress_records = progress_result.scalars().all()
    
    if not progress_records:
        return ProgressResponse(
            user_id=user_id,
            overall_mastery=0.0,
            topics_studied=0,
            total_questions_attempted=0,
            correct_rate=0.0,
            total_study_hours=0.0,
            current_streak_days=0,
            topic_mastery={},
            recent_activity=[],
            upcoming_sessions=[],
        )
    
    # Calculate aggregates
    total_questions = sum(p.total_questions_attempted for p in progress_records)
    total_correct = sum(p.correct_answers for p in progress_records)
    total_time = sum(p.total_time_seconds for p in progress_records)
    
    overall_mastery = sum(p.mastery_level for p in progress_records) / len(progress_records) if progress_records else 0
    correct_rate = total_correct / total_questions if total_questions > 0 else 0
    total_study_hours = total_time / 3600
    current_streak = max((p.streak_days for p in progress_records), default=0)
    
    # Topic mastery breakdown
    topic_mastery = {
        p.topic_id: p.mastery_level
        for p in progress_records
        if p.topic_id
    }
    
    # Recent activity (last 10 question attempts)
    recent_attempts_result = await db.execute(
        select(QuestionAttempt).where(QuestionAttempt.user_id == user_id)
        .order_by(QuestionAttempt.created_at.desc())
        .limit(10)
        .options(selectinload(QuestionAttempt.question).selectinload(Question.topic))
    )
    recent_attempts = recent_attempts_result.scalars().all()
    
    recent_activity = []
    for attempt in recent_attempts:
        recent_activity.append({
            "type": "question_attempt",
            "question_id": attempt.question_id,
            "topic_name": attempt.question.topic.name if attempt.question and attempt.question.topic else "Unknown",
            "is_correct": attempt.is_correct,
            "time_taken_seconds": attempt.time_taken_seconds,
            "confidence_rating": attempt.confidence_rating,
            "created_at": attempt.created_at.isoformat(),
        })
    
    # Upcoming study sessions (next 7 days)
    upcoming_result = await db.execute(
        select(PlannedTopic)
        .join(StudyPlan, PlannedTopic.study_plan_id == StudyPlan.id)
        .where(
            StudyPlan.user_id == user_id,
            StudyPlan.status == "active",
            PlannedTopic.status.in_(["pending", "in_progress"]),
            PlannedTopic.scheduled_date != None,
            PlannedTopic.scheduled_date >= datetime.utcnow(),
            PlannedTopic.scheduled_date <= datetime.utcnow() + timedelta(days=7),
        )
        .options(selectinload(PlannedTopic.topic))
        .order_by(PlannedTopic.scheduled_date)
        .limit(10)
    )
    upcoming_sessions_db = upcoming_result.scalars().all()
    
    upcoming_sessions = []
    for session in upcoming_sessions_db:
        upcoming_sessions.append({
            "planned_topic_id": session.id,
            "topic_id": session.topic_id,
            "topic_name": session.topic.name if session.topic else "Unknown",
            "scheduled_date": session.scheduled_date.isoformat() if session.scheduled_date else None,
            "estimated_minutes": session.estimated_minutes,
            "status": session.status,
        })
    
    return ProgressResponse(
        user_id=user_id,
        overall_mastery=round(overall_mastery, 3),
        topics_studied=len(progress_records),
        total_questions_attempted=total_questions,
        correct_rate=round(correct_rate, 3),
        total_study_hours=round(total_study_hours, 2),
        current_streak_days=current_streak,
        topic_mastery=topic_mastery,
        recent_activity=recent_activity,
        upcoming_sessions=upcoming_sessions,
    )


@router.get("/topic/{topic_id}")
async def get_topic_progress(
    topic_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get detailed progress for a specific topic."""
    
    # Get progress record
    progress_result = await db.execute(
        select(UserProgress).where(
            UserProgress.user_id == user_id,
            UserProgress.topic_id == topic_id
        ).options(selectinload(UserProgress.topic))
    )
    progress = progress_result.scalar_one_or_none()
    
    if not progress:
        raise HTTPException(status_code=404, detail="No progress found for this topic")
    
    # Get recent attempts for this topic (join through Question)
    attempts_result = await db.execute(
        select(QuestionAttempt)
        .join(Question, QuestionAttempt.question_id == Question.id)
        .where(
            QuestionAttempt.user_id == user_id,
            Question.topic_id == topic_id,
        )
        .order_by(QuestionAttempt.created_at.desc())
        .limit(20)
        .options(selectinload(QuestionAttempt.question))
    )
    attempts = attempts_result.scalars().all()
    
    # Calculate trends
    recent_10 = attempts[:10]
    recent_correct = sum(1 for a in recent_10 if a.is_correct)
    recent_rate = recent_correct / len(recent_10) if recent_10 else 0
    
    older_10 = attempts[10:20]
    older_correct = sum(1 for a in older_10 if a.is_correct)
    older_rate = older_correct / len(older_10) if older_10 else 0
    
    trend = "improving" if recent_rate > older_rate else ("declining" if recent_rate < older_rate else "stable")
    
    # Get topic details
    topic_result = await db.execute(select(Topic).where(Topic.id == topic_id))
    topic = topic_result.scalar_one_or_none()
    
    return {
        "topic_id": topic_id,
        "topic_name": topic.name if topic else "Unknown",
        "mastery_level": progress.mastery_level,
        "total_questions_attempted": progress.total_questions_attempted,
        "correct_answers": progress.correct_answers,
        "correct_rate": progress.correct_answers / progress.total_questions_attempted if progress.total_questions_attempted > 0 else 0,
        "total_study_minutes": progress.total_time_seconds / 60,
        "recent_correct_rate": recent_rate,
        "trend": trend,
        "streak_days": progress.streak_days,
        "last_studied": progress.last_studied_at.isoformat() if progress.last_studied_at else None,
        "recent_attempts": [
            {
                "question_id": a.question_id,
                "is_correct": a.is_correct,
                "time_taken": a.time_taken_seconds,
                "confidence": a.confidence_rating,
                "date": a.created_at.isoformat(),
            }
            for a in attempts[:10]
        ],
    }


@router.get("/streak")
async def get_streak_info(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get streak information and milestones."""
    
    progress_result = await db.execute(
        select(UserProgress).where(UserProgress.user_id == user_id)
    )
    progress_records = progress_result.scalars().all()
    
    if not progress_records:
        return {
            "current_streak": 0,
            "longest_streak": 0,
            "total_study_days": 0,
            "milestones": [],
            "next_milestone": {"days": 7, "name": "Week Warrior"},
        }
    
    current_streak = max(p.streak_days for p in progress_records)
    
    # Calculate total unique study days
    attempts_result = await db.execute(
        select(func.date(QuestionAttempt.created_at)).where(QuestionAttempt.user_id == user_id)
        .distinct()
    )
    study_dates = [row[0] for row in attempts_result.all()]
    total_study_days = len(study_dates)
    
    # Milestones
    milestones = [
        {"days": 1, "name": "First Steps", "achieved": total_study_days >= 1},
        {"days": 3, "name": "Getting Started", "achieved": total_study_days >= 3},
        {"days": 7, "name": "Week Warrior", "achieved": total_study_days >= 7},
        {"days": 14, "name": "Fortnight Fighter", "achieved": total_study_days >= 14},
        {"days": 30, "name": "Monthly Master", "achieved": total_study_days >= 30},
        {"days": 60, "name": "Consistency King", "achieved": total_study_days >= 60},
        {"days": 100, "name": "Centurion", "achieved": total_study_days >= 100},
    ]
    
    next_milestone = next((m for m in milestones if not m["achieved"]), {"days": 100, "name": "Legendary"})
    
    return {
        "current_streak": current_streak,
        "longest_streak": current_streak,  # Would need historical tracking
        "total_study_days": total_study_days,
        "milestones": milestones,
        "next_milestone": next_milestone,
    }


@router.get("/heatmap")
async def get_activity_heatmap(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
    days: int = 90,
):
    """Get GitHub-style activity heatmap data."""
    
    since = datetime.utcnow() - timedelta(days=days)
    
    attempts_result = await db.execute(
        select(
            func.date(QuestionAttempt.created_at).label("date"),
            func.count(QuestionAttempt.id).label("count"),
            func.sum(case((QuestionAttempt.is_correct == True, 1), else_=0)).label("correct"),
        )
        .where(
            QuestionAttempt.user_id == user_id,
            QuestionAttempt.created_at >= since,
        )
        .group_by(func.date(QuestionAttempt.created_at))
    )
    
    heatmap = []
    for row in attempts_result.all():
        heatmap.append({
            "date": row.date.isoformat(),
            "count": row.count,
            "correct": row.correct or 0,
            "intensity": min(4, row.count // 3 + 1),  # 1-4 intensity levels
        })
    
    return {"heatmap": heatmap, "days": days}