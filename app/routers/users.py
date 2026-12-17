from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import and_, delete, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Follow, FollowStatus, Friendship, MediaType, Notification, Post, Story, User, UserBlock
from app.schemas.post import StoryOut
from app.schemas.user import UserMe, UserPublic, UserUpdate

router = APIRouter(prefix="/users", tags=["Users"])
UPLOADS_DIR = Path(__file__).resolve().parents[2] / "uploads"


def _remove_local_upload(url: str | None) -> None:
    """Delete a local file in /uploads if the URL points to one."""
    if not url or not url.startswith("/uploads/"):
        return
    filename = url.removeprefix("/uploads/").strip("/")
    if not filename or "/" in filename or "\\" in filename:
        return
    target = UPLOADS_DIR / filename
    if target.is_file():
        target.unlink(missing_ok=True)


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str | None = None
    avatar_url: str | None = None


class UserProfileOut(BaseModel):
    user: UserPublic
    followers_count: int = 0
    following_count: int = 0
    posts_count: int = 0
    is_following: bool = False
    is_follow_pending: bool = False
    friendship_status: str = "none"
    highlights: list[StoryOut] = []
    photos: list[str] = []


async def _is_blocked(db: AsyncSession, user_a: int, user_b: int) -> bool:
    """Return True if either user has blocked the other."""
    res = await db.execute(
        select(UserBlock.id).where(
            or_(
                and_(UserBlock.blocker_id == user_a, UserBlock.blocked_id == user_b),
                and_(UserBlock.blocker_id == user_b, UserBlock.blocked_id == user_a),
            )
        )
    )
    return res.scalar_one_or_none() is not None


@router.get("/discover", response_model=list[UserPublic])
async def discover_users(
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List other active users for search and follow suggestions."""
    blocked_subq = select(UserBlock.blocked_id).where(UserBlock.blocker_id == current_user.id)
    blocked_by_subq = select(UserBlock.blocker_id).where(UserBlock.blocked_id == current_user.id)
    stmt = select(User).where(
        User.id != current_user.id,
        User.is_active.is_(True),
        User.id.notin_(blocked_subq),
        User.id.notin_(blocked_by_subq),
    )
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.username.ilike(pattern), User.full_name.ilike(pattern)))
    stmt = stmt.order_by(desc(User.created_at)).limit(limit)
    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.get("/me", response_model=UserMe)
async def get_my_profile(current_user: User = Depends(get_current_user)):
    """Get the authenticated user's profile."""
    return current_user


@router.patch("/me", response_model=UserMe)
async def update_my_profile(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update the authenticated user's profile fields."""
    updates = payload.model_dump(exclude_unset=True)
    old_avatar = current_user.avatar_url
    old_cover = current_user.cover_url
    for field, value in updates.items():
        setattr(current_user, field, value)
    await db.commit()
    await db.refresh(current_user)
    if "avatar_url" in updates and old_avatar and old_avatar != current_user.avatar_url:
        _remove_local_upload(old_avatar)
    if "cover_url" in updates and old_cover and old_cover != current_user.cover_url:
        _remove_local_upload(old_cover)
    return current_user


@router.delete("/me/avatar", response_model=UserMe)
async def delete_my_avatar(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove the authenticated user's profile picture."""
    old_avatar = current_user.avatar_url
    current_user.avatar_url = None
    await db.commit()
    await db.refresh(current_user)
    _remove_local_upload(old_avatar)
    return current_user


@router.delete("/me/cover", response_model=UserMe)
async def delete_my_cover(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove the authenticated user's cover photo."""
    old_cover = current_user.cover_url
    current_user.cover_url = None
    await db.commit()
    await db.refresh(current_user)
    _remove_local_upload(old_cover)
    return current_user


@router.get("/follow-requests", response_model=list[UserBrief])
async def list_follow_requests(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List pending incoming follow requests for the current user."""
    stmt = (
        select(User)
        .join(Follow, Follow.follower_id == User.id)
        .where(Follow.following_id == current_user.id, Follow.status == FollowStatus.PENDING)
        .order_by(desc(Follow.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/follow-requests/{user_id}/accept", status_code=status.HTTP_200_OK)
async def accept_follow_request(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Accept a pending follow request from user_id."""
    res = await db.execute(
        select(Follow).where(
            Follow.follower_id == user_id,
            Follow.following_id == current_user.id,
            Follow.status == FollowStatus.PENDING,
        )
    )
    follow = res.scalar_one_or_none()
    if follow is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Follow request not found")
    follow.status = FollowStatus.ACCEPTED
    await db.commit()
    return {"detail": "Follow request accepted"}


@router.delete("/follow-requests/{user_id}/reject", status_code=status.HTTP_200_OK)
async def reject_follow_request(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Reject a pending follow request from user_id."""
    await db.execute(
        delete(Follow).where(
            Follow.follower_id == user_id,
            Follow.following_id == current_user.id,
            Follow.status == FollowStatus.PENDING,
        )
    )
    await db.commit()
    return {"detail": "Follow request rejected"}


@router.get("/friends", response_model=list[UserBrief])
async def list_friends(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List accepted friends of the current user."""
    friendships = (
        await db.execute(
            select(Friendship).where(
                Friendship.status == FollowStatus.ACCEPTED,
                or_(
                    Friendship.requester_id == current_user.id,
                    Friendship.addressee_id == current_user.id,
                ),
            )
        )
    ).scalars().all()
    friend_ids = [
        f.addressee_id if f.requester_id == current_user.id else f.requester_id
        for f in friendships
    ]
    if not friend_ids:
        return []
    users_res = await db.execute(select(User).where(User.id.in_(friend_ids)))
    return list(users_res.scalars().all())


@router.get("/friend-requests", response_model=list[UserBrief])
async def list_friend_requests(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List pending incoming friend requests for the current user."""
    stmt = (
        select(User)
        .join(Friendship, Friendship.requester_id == User.id)
        .where(
            Friendship.addressee_id == current_user.id,
            Friendship.status == FollowStatus.PENDING,
        )
        .order_by(desc(Friendship.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.get("/friend-requests/sent", response_model=list[UserBrief])
async def list_sent_friend_requests(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List pending outgoing friend requests sent by the current user."""
    stmt = (
        select(User)
        .join(Friendship, Friendship.addressee_id == User.id)
        .where(
            Friendship.requester_id == current_user.id,
            Friendship.status == FollowStatus.PENDING,
        )
        .order_by(desc(Friendship.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/{user_id}/friend-request", status_code=status.HTTP_200_OK)
async def send_friend_request(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Send a friend request to user_id (or auto-accept if they already requested you)."""
    if user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot friend yourself")

    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if await _is_blocked(db, current_user.id, user_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot send friend request to blocked user")

    existing = (
        await db.execute(
            select(Friendship).where(
                or_(
                    and_(Friendship.requester_id == current_user.id, Friendship.addressee_id == user_id),
                    and_(Friendship.requester_id == user_id, Friendship.addressee_id == current_user.id),
                )
            )
        )
    ).scalar_one_or_none()

    if existing is not None:
        if existing.status == FollowStatus.ACCEPTED:
            return {"detail": "Already friends"}
        if existing.requester_id == current_user.id:
            return {"detail": "Friend request already sent"}
        existing.status = FollowStatus.ACCEPTED
        db.add(
            Notification(
                user_id=user_id,
                actor_id=current_user.id,
                type="friend_accept",
                text=f"{current_user.username} accepted your friend request",
            )
        )
        await db.commit()
        return {"detail": "Friend request accepted"}

    db.add(Friendship(requester_id=current_user.id, addressee_id=user_id, status=FollowStatus.PENDING))
    db.add(
        Notification(
            user_id=user_id,
            actor_id=current_user.id,
            type="friend_request",
            text=f"{current_user.username} sent you a friend request",
        )
    )
    await db.commit()
    return {"detail": "Friend request sent"}


@router.post("/friend-requests/{user_id}/accept", status_code=status.HTTP_200_OK)
async def accept_friend_request(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Accept a pending friend request from user_id."""
    friendship = (
        await db.execute(
            select(Friendship).where(
                Friendship.requester_id == user_id,
                Friendship.addressee_id == current_user.id,
                Friendship.status == FollowStatus.PENDING,
            )
        )
    ).scalar_one_or_none()
    if friendship is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Friend request not found")

    friendship.status = FollowStatus.ACCEPTED
    db.add(
        Notification(
            user_id=user_id,
            actor_id=current_user.id,
            type="friend_accept",
            text=f"{current_user.username} accepted your friend request",
        )
    )
    await db.commit()
    return {"detail": "Friend request accepted"}


@router.delete("/friend-requests/{user_id}", status_code=status.HTTP_200_OK)
async def remove_friendship(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Reject a friend request or unfriend an existing friend."""
    await db.execute(
        delete(Friendship).where(
            or_(
                and_(Friendship.requester_id == user_id, Friendship.addressee_id == current_user.id),
                and_(Friendship.requester_id == current_user.id, Friendship.addressee_id == user_id),
            )
        )
    )
    await db.commit()
    return {"detail": "Friend request removed"}


@router.get("/blocked", response_model=list[UserBrief])
async def list_blocked_users(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List users blocked by the current user."""
    stmt = (
        select(User)
        .join(UserBlock, UserBlock.blocked_id == User.id)
        .where(UserBlock.blocker_id == current_user.id)
        .order_by(desc(UserBlock.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/{user_id}/block", status_code=status.HTTP_200_OK)
async def block_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Block a user and remove any existing follow or friendship links."""
    if user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot block yourself")

    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    existing = (
        await db.execute(
            select(UserBlock).where(
                UserBlock.blocker_id == current_user.id,
                UserBlock.blocked_id == user_id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(UserBlock(blocker_id=current_user.id, blocked_id=user_id))

    await db.execute(
        delete(Follow).where(
            or_(
                and_(Follow.follower_id == current_user.id, Follow.following_id == user_id),
                and_(Follow.follower_id == user_id, Follow.following_id == current_user.id),
            )
        )
    )
    await db.execute(
        delete(Friendship).where(
            or_(
                and_(Friendship.requester_id == current_user.id, Friendship.addressee_id == user_id),
                and_(Friendship.requester_id == user_id, Friendship.addressee_id == current_user.id),
            )
        )
    )
    await db.commit()
    return {"detail": "User blocked"}


@router.delete("/{user_id}/block", status_code=status.HTTP_200_OK)
async def unblock_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Unblock a previously blocked user."""
    await db.execute(
        delete(UserBlock).where(
            UserBlock.blocker_id == current_user.id,
            UserBlock.blocked_id == user_id,
        )
    )
    await db.commit()
    return {"detail": "User unblocked"}


@router.get("/{user_id}/profile", response_model=UserProfileOut)
async def get_user_profile(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return full Facebook-style profile details, counts, highlights, and recent photos."""
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    followers_count = int(
        (
            await db.execute(
                select(func.count(Follow.id)).where(
                    Follow.following_id == user_id,
                    Follow.status == FollowStatus.ACCEPTED,
                )
            )
        ).scalar_one()
    )
    following_count = int(
        (
            await db.execute(
                select(func.count(Follow.id)).where(
                    Follow.follower_id == user_id,
                    Follow.status == FollowStatus.ACCEPTED,
                )
            )
        ).scalar_one()
    )
    posts_count = int(
        (
            await db.execute(select(func.count(Post.id)).where(Post.user_id == user_id))
        ).scalar_one()
    )
    follow_row = (
        await db.execute(
            select(Follow).where(
                Follow.follower_id == current_user.id,
                Follow.following_id == user_id,
            )
        )
    ).scalar_one_or_none()
    is_following = follow_row is not None and follow_row.status == FollowStatus.ACCEPTED
    is_follow_pending = follow_row is not None and follow_row.status == FollowStatus.PENDING

    friendship_status = "none"
    if current_user.id != user_id:
        friendship_row = (
            await db.execute(
                select(Friendship).where(
                    or_(
                        and_(Friendship.requester_id == current_user.id, Friendship.addressee_id == user_id),
                        and_(Friendship.requester_id == user_id, Friendship.addressee_id == current_user.id),
                    )
                )
            )
        ).scalar_one_or_none()
        if friendship_row is not None:
            if friendship_row.status == FollowStatus.ACCEPTED:
                friendship_status = "friends"
            elif friendship_row.requester_id == current_user.id:
                friendship_status = "request_sent"
            else:
                friendship_status = "request_received"

    highlight_rows = (
        await db.execute(
            select(Story)
            .where(Story.user_id == user_id, Story.is_highlighted.is_(True))
            .order_by(desc(Story.created_at))
            .limit(6)
        )
    ).scalars().all()
    highlights = [
        StoryOut(
            id=s.id,
            user_id=s.user_id,
            author_username=target.username,
            media_url=s.media_url,
            caption=s.caption,
            is_highlighted=s.is_highlighted,
            created_at=s.created_at,
            expires_at=s.expires_at,
        )
        for s in highlight_rows
    ]

    photo_rows = (
        await db.execute(
            select(Post.media_url)
            .where(
                Post.user_id == user_id,
                Post.media_type == MediaType.IMAGE,
                Post.media_url.is_not(None),
            )
            .order_by(desc(Post.created_at))
            .limit(9)
        )
    ).scalars().all()
    photos = [url for url in photo_rows if url]

    return UserProfileOut(
        user=UserPublic.model_validate(target),
        followers_count=followers_count,
        following_count=following_count,
        posts_count=posts_count,
        is_following=is_following,
        is_follow_pending=is_follow_pending,
        friendship_status=friendship_status,
        highlights=highlights,
        photos=photos,
    )


@router.get("/{username}", response_model=UserPublic)
async def get_user_by_username(username: str, db: AsyncSession = Depends(get_db)):
    """Fetch a public user profile by username."""
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.post("/{user_id}/follow", status_code=status.HTTP_200_OK)
async def follow_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Follow a user (or send a follow request if their profile is private)."""
    if user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot follow yourself")

    target_res = await db.execute(select(User).where(User.id == user_id))
    target = target_res.scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if await _is_blocked(db, current_user.id, user_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot follow blocked user")

    existing_res = await db.execute(
        select(Follow).where(
            Follow.follower_id == current_user.id,
            Follow.following_id == user_id,
        )
    )
    if existing_res.scalar_one_or_none() is not None:
        return {"detail": "Already following or request pending"}

    follow_status = FollowStatus.PENDING if target.is_private else FollowStatus.ACCEPTED
    db.add(Follow(follower_id=current_user.id, following_id=user_id, status=follow_status))
    await db.commit()
    return {"detail": "Follow request sent" if follow_status == FollowStatus.PENDING else "Followed"}


@router.delete("/{user_id}/follow", status_code=status.HTTP_200_OK)
async def unfollow_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Unfollow a user or cancel a pending follow request."""
    await db.execute(
        delete(Follow).where(
            Follow.follower_id == current_user.id,
            Follow.following_id == user_id,
        )
    )
    await db.commit()
    return {"detail": "Unfollowed"}
