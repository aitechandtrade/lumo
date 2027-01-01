from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from jose import jwt, JWTError
from datetime import datetime, timedelta

from app.core.config import get_settings
from app.db.session import get_db
from app.db.models import User

settings = get_settings()


async def get_current_user_id(request: Request, db: AsyncSession = Depends(get_db)) -> str:
    """Extract and validate user ID from JWT Bearer token."""
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization header")

    token = auth_header.split(" ", 1)[1]

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user_id = payload.get("sub")
    is_demo = payload.get("is_demo", False)

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    if is_demo and user.created_at < datetime.utcnow() - timedelta(hours=settings.DEMO_TOKEN_EXPIRE_HOURS + 1):
        raise HTTPException(status_code=401, detail="Demo session expired. Start a new demo.")

    return user_id
