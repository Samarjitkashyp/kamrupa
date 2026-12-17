from datetime import datetime
from pydantic import BaseModel, ConfigDict


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class AdminStats(BaseModel):
    total_users: int
    active_users: int
    total_posts: int
    reels_count: int
    active_stories: int
    total_reactions: int
    total_comments: int
    total_messages: int
    media_breakdown: dict[str, int]


class AdminUserRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: str | None = None
    is_private: bool
    is_active: bool
    is_admin: bool
    created_at: datetime
    posts_count: int = 0


class AdminUserUpdate(BaseModel):
    is_active: bool | None = None
    is_admin: bool | None = None


class AdminPostRow(BaseModel):
    id: int
    user_id: int
    author_username: str
    caption: str | None = None
    media_url: str | None = None
    media_type: str
    visibility: str
    reactions_count: int
    comments_count: int
    created_at: datetime


class AdminStoryRow(BaseModel):
    id: int
    user_id: int
    author_username: str
    media_url: str
    caption: str | None = None
    created_at: datetime
    expires_at: datetime
    is_active: bool


class AdminCommentRow(BaseModel):
    id: int
    post_id: int
    user_id: int
    author_username: str
    text: str
    created_at: datetime
