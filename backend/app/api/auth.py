from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import delete
from jose import jwt
from datetime import datetime, timedelta
import uuid

from app.core.config import get_settings
from app.db.session import get_db
from app.db.models import User
from app.models.schemas import DemoLoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def create_access_token(user_id: str, is_demo: bool = False) -> tuple[str, int]:
    """Create JWT access token."""
    expire_minutes = settings.DEMO_TOKEN_EXPIRE_HOURS * 60 if is_demo else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    expire = datetime.utcnow() + timedelta(minutes=expire_minutes)
    to_encode = {"sub": user_id, "is_demo": is_demo, "exp": expire}
    token = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return token, expire_minutes * 60


@router.post("/demo-login", response_model=TokenResponse)
async def demo_login(
    request: DemoLoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """Create instant demo account - zero friction for judges."""
    user_id = f"{settings.DEMO_USER_PREFIX}{uuid.uuid4().hex[:12]}"

    user = User(id=user_id, email=None, is_demo=True)
    db.add(user)
    await db.commit()

    token, expires_in = create_access_token(user_id, is_demo=True)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        user_id=user_id,
        is_demo=True,
    )


@router.post("/cleanup-demo")
async def cleanup_demo_users(db: AsyncSession = Depends(get_db)):
    """Delete expired demo users and all their data."""
    cutoff = datetime.utcnow() - timedelta(hours=settings.DEMO_TOKEN_EXPIRE_HOURS + 1)
    result = await db.execute(select(User.id).where(User.is_demo == True, User.created_at < cutoff))
    old_ids = [row[0] for row in result.all()]

    for uid in old_ids:
        await db.execute(delete(QuestionAttempt).where(QuestionAttempt.user_id == uid))
        await db.execute(delete(UserProgress).where(UserProgress.user_id == uid))
        await db.execute(delete(StudyPlan).where(StudyPlan.user_id == uid))
        await db.execute(delete(SyllabusDocument).where(SyllabusDocument.user_id == uid))
        await db.execute(delete(LearningStyleProfile).where(LearningStyleProfile.user_id == uid))
        await db.execute(delete(User).where(User.id == uid))

    await db.commit()
    return {"message": "Demo cleanup completed", "removed_users": len(old_ids)}


from sqlalchemy import select
from app.db.models import (
    QuestionAttempt, UserProgress, PlanAdaptation, PlannedTopic,
    StudyPlan, Question, DocumentChunk, Topic, SyllabusDocument,
    LearningStyleProfile,
)
