from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    cover_url: str | None = None
    work: str | None = None
    education: str | None = None
    location: str | None = None
    hometown: str | None = None
    is_private: bool
    created_at: datetime


class UserMe(UserPublic):
    email: str
    gender: str | None = None
    nationality: str | None = None
    city: str | None = None
    state: str | None = None
    country: str | None = None
    mobile_number: str | None = None
    postal_code: str | None = None


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=100)
    bio: str | None = Field(default=None, max_length=500)
    avatar_url: str | None = Field(default=None, max_length=500)
    cover_url: str | None = Field(default=None, max_length=500)
    work: str | None = Field(default=None, max_length=200)
    education: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=150)
    hometown: str | None = Field(default=None, max_length=150)
    is_private: bool | None = None
