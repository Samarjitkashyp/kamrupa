from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Group, GroupMember, Page, PageFollow, User

router = APIRouter(tags=["Pages & Groups"])


class PageCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=2000)
    avatar_url: str | None = Field(default=None, max_length=500)
    cover_url: str | None = Field(default=None, max_length=500)


class PageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    name: str
    category: str
    description: str | None = None
    avatar_url: str | None = None
    cover_url: str | None = None
    followers_count: int = 0
    is_following: bool = False
    created_at: datetime


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    cover_url: str | None = Field(default=None, max_length=500)
    is_private: bool = False


class GroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    name: str
    description: str | None = None
    cover_url: str | None = None
    is_private: bool
    members_count: int = 0
    is_member: bool = False
    created_at: datetime


class GroupMemberOut(BaseModel):
    user_id: int
    username: str
    full_name: str | None = None
    role: str


@router.post("/pages", response_model=PageOut, status_code=status.HTTP_201_CREATED)
async def create_page(
    payload: PageCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a Facebook-style Page owned by the current user."""
    page = Page(
        owner_id=current_user.id,
        name=payload.name.strip(),
        category=payload.category.strip(),
        description=payload.description,
        avatar_url=payload.avatar_url,
        cover_url=payload.cover_url,
    )
    db.add(page)
    await db.flush()
    db.add(PageFollow(page_id=page.id, user_id=current_user.id))
    await db.commit()
    await db.refresh(page)
    return PageOut(
        id=page.id,
        owner_id=page.owner_id,
        name=page.name,
        category=page.category,
        description=page.description,
        avatar_url=page.avatar_url,
        cover_url=page.cover_url,
        followers_count=1,
        is_following=True,
        created_at=page.created_at,
    )


@router.get("/pages", response_model=list[PageOut])
async def list_pages(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all Pages with follower counts and whether current user follows each."""
    pages = list((await db.execute(select(Page).order_by(desc(Page.created_at)))).scalars().all())
    if not pages:
        return []

    page_ids = [p.id for p in pages]
    counts_rows = (
        await db.execute(
            select(PageFollow.page_id, func.count(PageFollow.id))
            .where(PageFollow.page_id.in_(page_ids))
            .group_by(PageFollow.page_id)
        )
    ).all()
    counts_map = {pid: int(cnt) for pid, cnt in counts_rows}

    my_follows = set(
        (
            await db.execute(
                select(PageFollow.page_id).where(
                    PageFollow.page_id.in_(page_ids),
                    PageFollow.user_id == current_user.id,
                )
            )
        ).scalars().all()
    )

    return [
        PageOut(
            id=p.id,
            owner_id=p.owner_id,
            name=p.name,
            category=p.category,
            description=p.description,
            avatar_url=p.avatar_url,
            cover_url=p.cover_url,
            followers_count=counts_map.get(p.id, 0),
            is_following=p.id in my_follows,
            created_at=p.created_at,
        )
        for p in pages
    ]


@router.post("/pages/{page_id}/follow", status_code=status.HTTP_200_OK)
async def follow_page(
    page_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Follow a Page."""
    page = (await db.execute(select(Page).where(Page.id == page_id))).scalar_one_or_none()
    if page is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page not found")

    existing = (
        await db.execute(
            select(PageFollow).where(
                PageFollow.page_id == page_id,
                PageFollow.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(PageFollow(page_id=page_id, user_id=current_user.id))
        await db.commit()
    return {"detail": "Following page"}


@router.delete("/pages/{page_id}/follow", status_code=status.HTTP_200_OK)
async def unfollow_page(
    page_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Unfollow a Page."""
    await db.execute(
        delete(PageFollow).where(
            PageFollow.page_id == page_id,
            PageFollow.user_id == current_user.id,
        )
    )
    await db.commit()
    return {"detail": "Unfollowed page"}


@router.post("/groups", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
async def create_group(
    payload: GroupCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a Facebook-style Group with the creator as admin member."""
    group = Group(
        owner_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description,
        cover_url=payload.cover_url,
        is_private=payload.is_private,
    )
    db.add(group)
    await db.flush()
    db.add(GroupMember(group_id=group.id, user_id=current_user.id, role="admin"))
    await db.commit()
    await db.refresh(group)
    return GroupOut(
        id=group.id,
        owner_id=group.owner_id,
        name=group.name,
        description=group.description,
        cover_url=group.cover_url,
        is_private=group.is_private,
        members_count=1,
        is_member=True,
        created_at=group.created_at,
    )


@router.get("/groups", response_model=list[GroupOut])
async def list_groups(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all Groups with member counts and whether current user is a member."""
    groups = list((await db.execute(select(Group).order_by(desc(Group.created_at)))).scalars().all())
    if not groups:
        return []

    group_ids = [g.id for g in groups]
    counts_rows = (
        await db.execute(
            select(GroupMember.group_id, func.count(GroupMember.id))
            .where(GroupMember.group_id.in_(group_ids))
            .group_by(GroupMember.group_id)
        )
    ).all()
    counts_map = {gid: int(cnt) for gid, cnt in counts_rows}

    my_memberships = set(
        (
            await db.execute(
                select(GroupMember.group_id).where(
                    GroupMember.group_id.in_(group_ids),
                    GroupMember.user_id == current_user.id,
                )
            )
        ).scalars().all()
    )

    return [
        GroupOut(
            id=g.id,
            owner_id=g.owner_id,
            name=g.name,
            description=g.description,
            cover_url=g.cover_url,
            is_private=g.is_private,
            members_count=counts_map.get(g.id, 0),
            is_member=g.id in my_memberships,
            created_at=g.created_at,
        )
        for g in groups
    ]


@router.post("/groups/{group_id}/join", status_code=status.HTTP_200_OK)
async def join_group(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Join a Group as a member."""
    group = (await db.execute(select(Group).where(Group.id == group_id))).scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    existing = (
        await db.execute(
            select(GroupMember).where(
                GroupMember.group_id == group_id,
                GroupMember.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(GroupMember(group_id=group_id, user_id=current_user.id, role="member"))
        await db.commit()
    return {"detail": "Joined group"}


@router.delete("/groups/{group_id}/leave", status_code=status.HTTP_200_OK)
async def leave_group(
    group_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Leave a Group."""
    await db.execute(
        delete(GroupMember).where(
            GroupMember.group_id == group_id,
            GroupMember.user_id == current_user.id,
        )
    )
    await db.commit()
    return {"detail": "Left group"}


@router.get("/groups/{group_id}/members", response_model=list[GroupMemberOut])
async def list_group_members(
    group_id: int,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all members of a Group with their role."""
    group = (await db.execute(select(Group).where(Group.id == group_id))).scalar_one_or_none()
    if group is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    rows = (
        await db.execute(
            select(GroupMember.user_id, User.username, User.full_name, GroupMember.role)
            .join(User, User.id == GroupMember.user_id)
            .where(GroupMember.group_id == group_id)
            .order_by(GroupMember.created_at)
        )
    ).all()
    return [
        GroupMemberOut(
            user_id=row.user_id,
            username=row.username,
            full_name=row.full_name,
            role=row.role,
        )
        for row in rows
    ]
