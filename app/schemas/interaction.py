from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

from app.db.models import ReactionType


class ReactionIn(BaseModel):
    type: ReactionType = ReactionType.LIKE


class ReactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    post_id: int
    type: ReactionType
    created_at: datetime


class CommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    parent_id: int | None = None


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    post_id: int
    user_id: int
    parent_id: int | None = None
    text: str
    created_at: datetime
