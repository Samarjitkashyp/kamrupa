from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import asc, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Message, Notification, User

router = APIRouter(prefix="/messages", tags=["Direct Messages"])


class MessageCreate(BaseModel):
    receiver_id: int
    text: str | None = Field(default=None, max_length=2000)
    media_url: str | None = Field(default=None, max_length=500)


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sender_id: int
    receiver_id: int
    text: str | None = None
    media_url: str | None = None
    is_read: bool
    created_at: datetime


class ConversationOut(BaseModel):
    user_id: int
    username: str
    full_name: str | None = None
    last_message: str
    created_at: datetime


@router.post("", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def send_message(
    payload: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Send a personal direct message (used by Story Reply and DM chat)."""
    if not payload.text and not payload.media_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty")
    target = (await db.execute(select(User.id).where(User.id == payload.receiver_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipient not found")

    msg = Message(
        sender_id=current_user.id,
        receiver_id=payload.receiver_id,
        text=payload.text,
        media_url=payload.media_url,
    )
    db.add(msg)
    if payload.receiver_id != current_user.id:
        db.add(
            Notification(
                user_id=payload.receiver_id,
                actor_id=current_user.id,
                type="message",
                text=f"{current_user.username} sent you a message",
            )
        )
    await db.commit()
    await db.refresh(msg)
    return msg


@router.get("/conversations", response_model=list[ConversationOut])
async def list_conversations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List recent DM conversation partners with the latest message."""
    stmt = (
        select(Message)
        .where(or_(Message.sender_id == current_user.id, Message.receiver_id == current_user.id))
        .order_by(desc(Message.created_at))
    )
    messages = list((await db.execute(stmt)).scalars().all())

    latest_by_partner: dict[int, Message] = {}
    for msg in messages:
        partner_id = msg.receiver_id if msg.sender_id == current_user.id else msg.sender_id
        if partner_id not in latest_by_partner:
            latest_by_partner[partner_id] = msg

    if not latest_by_partner:
        return []

    users_res = await db.execute(select(User).where(User.id.in_(list(latest_by_partner.keys()))))
    users_by_id = {u.id: u for u in users_res.scalars().all()}

    conversations: list[ConversationOut] = []
    for partner_id, msg in latest_by_partner.items():
        partner = users_by_id.get(partner_id)
        if partner is None:
            continue
        conversations.append(
            ConversationOut(
                user_id=partner.id,
                username=partner.username,
                full_name=partner.full_name,
                last_message=msg.text or ("Sent an attachment" if msg.media_url else ""),
                created_at=msg.created_at,
            )
        )
    return conversations


@router.get("/{user_id}", response_model=list[MessageOut])
async def get_conversation(
    user_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fetch personal message thread with a specific user."""
    stmt = (
        select(Message)
        .where(
            or_(
                (Message.sender_id == current_user.id) & (Message.receiver_id == user_id),
                (Message.sender_id == user_id) & (Message.receiver_id == current_user.id),
            )
        )
        .order_by(asc(Message.created_at))
        .limit(limit)
    )
    return list((await db.execute(stmt)).scalars().all())
