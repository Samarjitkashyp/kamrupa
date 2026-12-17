from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.db.models import MediaType, Visibility
from app.schemas.user import UserPublic


class PostCreate(BaseModel):
    caption: str | None = Field(default=None, max_length=2200)
    media_url: str | None = Field(default=None, max_length=500)
    media_type: MediaType = MediaType.TEXT
    visibility: Visibility = Visibility.PUBLIC
    page_id: int | None = None
    group_id: int | None = None


class PostShareCreate(BaseModel):
    caption: str | None = Field(default=None, max_length=2200)
    visibility: Visibility = Visibility.PUBLIC


class PostUpdate(BaseModel):
    caption: str | None = Field(default=None, max_length=2200)
    visibility: Visibility | None = None
    media_url: str | None = Field(default=None, max_length=500)
    media_type: MediaType | None = None


class PostOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    caption: str | None = None
    media_url: str | None = None
    media_type: MediaType
    visibility: Visibility
    created_at: datetime
    author: UserPublic | None = None
    reactions_count: int = 0
    reaction_counts: dict[str, int] = Field(default_factory=dict)
    my_reaction: str | None = None
    comments_count: int = 0
    shares_count: int = 0
    is_saved: bool = False
    shared_post: Optional["PostOut"] = None
    page_id: int | None = None
    group_id: int | None = None
    page_name: str | None = None
    group_name: str | None = None


PostOut.model_rebuild()


class HashtagCount(BaseModel):
    tag: str
    count: int


class StoryCreate(BaseModel):
    media_url: str = Field(max_length=500)
    caption: str | None = Field(default=None, max_length=300)


class StoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    author_username: str | None = None
    media_url: str
    caption: str | None = None
    is_highlighted: bool = False
    created_at: datetime
    expires_at: datetime
