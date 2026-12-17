from datetime import datetime

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Notification, User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    actor_username: str
    text: str
    is_read: bool
    created_at: datetime


@router.get("", response_model=list[NotificationOut])
async def list_notifications(
    limit: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List the current user's notifications ordered newest first."""
    stmt = (
        select(
            Notification.id,
            Notification.type,
            User.username.label("actor_username"),
            Notification.text,
            Notification.is_read,
            Notification.created_at,
        )
        .join(User, User.id == Notification.actor_id)
        .where(Notification.user_id == current_user.id)
        .order_by(desc(Notification.created_at))
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        NotificationOut(
            id=row.id,
            type=row.type,
            actor_username=row.actor_username,
            text=row.text,
            is_read=row.is_read,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.post("/read-all", status_code=status.HTTP_200_OK)
async def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark all unread notifications for the current user as read."""
    await db.execute(
        update(Notification)
        .where(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .values(is_read=True)
    )
    await db.commit()
    return {"detail": "All notifications marked as read"}
