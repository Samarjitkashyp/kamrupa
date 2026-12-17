from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, get_current_admin, verify_password
from app.db.database import get_db
from app.db.models import Comment, MediaType, Message, Post, Reaction, Story, User
from app.schemas.admin import (
    AdminCommentRow,
    AdminLoginRequest,
    AdminPostRow,
    AdminStats,
    AdminStoryRow,
    AdminUserRow,
    AdminUserUpdate,
)
from app.schemas.auth import TokenResponse

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.post("/login", response_model=TokenResponse)
async def admin_login(payload: AdminLoginRequest, db: AsyncSession = Depends(get_db)):
    """Authenticate an admin user for the custom admin panel."""
    result = await db.execute(
        select(User).where(or_(User.username == payload.username, User.email == payload.username))
    )
    user = result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended")
    if not user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")

    return TokenResponse(access_token=create_access_token(subject=str(user.id)))


@router.get("/stats", response_model=AdminStats)
async def get_admin_stats(
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return platform-wide metrics for the admin dashboard."""
    now = datetime.now(timezone.utc)
    total_users = await db.scalar(select(func.count(User.id))) or 0
    active_users = await db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    total_posts = await db.scalar(select(func.count(Post.id))) or 0
    reels_count = await db.scalar(select(func.count(Post.id)).where(Post.media_type == MediaType.REEL)) or 0
    active_stories = await db.scalar(select(func.count(Story.id)).where(Story.expires_at > now)) or 0
    total_reactions = await db.scalar(select(func.count(Reaction.id))) or 0
    total_comments = await db.scalar(select(func.count(Comment.id))) or 0
    total_messages = await db.scalar(select(func.count(Message.id))) or 0

    breakdown_rows = (
        await db.execute(select(Post.media_type, func.count(Post.id)).group_by(Post.media_type))
    ).all()
    media_breakdown = {mt.value: 0 for mt in MediaType}
    for mt, cnt in breakdown_rows:
        media_breakdown[mt.value] = cnt

    return AdminStats(
        total_users=total_users,
        active_users=active_users,
        total_posts=total_posts,
        reels_count=reels_count,
        active_stories=active_stories,
        total_reactions=total_reactions,
        total_comments=total_comments,
        total_messages=total_messages,
        media_breakdown=media_breakdown,
    )


@router.get("/users", response_model=list[AdminUserRow])
async def list_users(
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List users with optional username/email search and post counts."""
    post_counts_subq = (
        select(Post.user_id, func.count(Post.id).label("posts_count"))
        .group_by(Post.user_id)
        .subquery()
    )
    stmt = select(User, func.coalesce(post_counts_subq.c.posts_count, 0)).outerjoin(
        post_counts_subq, User.id == post_counts_subq.c.user_id
    )
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.username.ilike(pattern), User.email.ilike(pattern)))
    stmt = stmt.order_by(desc(User.created_at)).limit(limit)

    rows = (await db.execute(stmt)).all()
    return [
        AdminUserRow(
            id=u.id,
            username=u.username,
            email=u.email,
            full_name=u.full_name,
            is_private=u.is_private,
            is_active=u.is_active,
            is_admin=u.is_admin,
            created_at=u.created_at,
            posts_count=cnt,
        )
        for u, cnt in rows
    ]


@router.patch("/users/{user_id}", response_model=AdminUserRow)
async def update_user_status(
    user_id: int,
    payload: AdminUserUpdate,
    admin_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Ban/unban a user or toggle admin role."""
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.id == admin_user.id and (payload.is_active is False or payload.is_admin is False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot suspend or demote your own admin account",
        )

    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.is_admin is not None:
        user.is_admin = payload.is_admin

    await db.commit()
    await db.refresh(user)
    posts_count = await db.scalar(select(func.count(Post.id)).where(Post.user_id == user.id)) or 0
    return AdminUserRow(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        is_private=user.is_private,
        is_active=user.is_active,
        is_admin=user.is_admin,
        created_at=user.created_at,
        posts_count=posts_count,
    )


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    admin_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Permanently delete a user and their content."""
    if user_id == admin_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot delete yourself")
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    await db.delete(user)
    await db.commit()


@router.get("/posts", response_model=list[AdminPostRow])
async def list_posts(
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List recent posts and reels for moderation."""
    react_subq = (
        select(Reaction.post_id, func.count(Reaction.id).label("rc"))
        .group_by(Reaction.post_id)
        .subquery()
    )
    comm_subq = (
        select(Comment.post_id, func.count(Comment.id).label("cc"))
        .group_by(Comment.post_id)
        .subquery()
    )
    stmt = (
        select(
            Post,
            User.username,
            func.coalesce(react_subq.c.rc, 0),
            func.coalesce(comm_subq.c.cc, 0),
        )
        .join(User, Post.user_id == User.id)
        .outerjoin(react_subq, Post.id == react_subq.c.post_id)
        .outerjoin(comm_subq, Post.id == comm_subq.c.post_id)
        .order_by(desc(Post.created_at))
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        AdminPostRow(
            id=p.id,
            user_id=p.user_id,
            author_username=username,
            caption=p.caption,
            media_url=p.media_url,
            media_type=p.media_type.value,
            visibility=p.visibility.value,
            reactions_count=rc,
            comments_count=cc,
            created_at=p.created_at,
        )
        for p, username, rc, cc in rows
    ]


@router.delete("/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_post(
    post_id: int,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete any post or reel as an admin."""
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    await db.delete(post)
    await db.commit()


@router.get("/stories", response_model=list[AdminStoryRow])
async def list_stories(
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List stories for moderation."""
    now = datetime.now(timezone.utc)
    stmt = (
        select(Story, User.username)
        .join(User, Story.user_id == User.id)
        .order_by(desc(Story.created_at))
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        AdminStoryRow(
            id=s.id,
            user_id=s.user_id,
            author_username=username,
            media_url=s.media_url,
            caption=s.caption,
            created_at=s.created_at,
            expires_at=s.expires_at,
            is_active=s.expires_at > now,
        )
        for s, username in rows
    ]


@router.delete("/stories/{story_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_story(
    story_id: int,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete any story as an admin."""
    story = (await db.execute(select(Story).where(Story.id == story_id))).scalar_one_or_none()
    if story is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found")
    await db.delete(story)
    await db.commit()


@router.get("/comments", response_model=list[AdminCommentRow])
async def list_comments(
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List recent comments for moderation."""
    stmt = (
        select(Comment, User.username)
        .join(User, Comment.user_id == User.id)
        .order_by(desc(Comment.created_at))
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    return [
        AdminCommentRow(
            id=c.id,
            post_id=c.post_id,
            user_id=c.user_id,
            author_username=username,
            text=c.text,
            created_at=c.created_at,
        )
        for c, username in rows
    ]


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_comment(
    comment_id: int,
    _: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete any comment as an admin."""
    comment = (await db.execute(select(Comment).where(Comment.id == comment_id))).scalar_one_or_none()
    if comment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")
    await db.delete(comment)
    await db.commit()
