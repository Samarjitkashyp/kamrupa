from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import (
    Comment,
    Follow,
    FollowStatus,
    Group,
    MediaType,
    Page,
    Post,
    Reaction,
    Story,
    StoryReaction,
    User,
    Visibility,
)
from app.schemas.interaction import ReactionIn
from app.schemas.post import HashtagCount, PostCreate, PostOut, PostShareCreate, PostUpdate, StoryCreate, StoryOut
from app.schemas.user import UserPublic

router = APIRouter(prefix="/posts", tags=["Posts & Stories"])
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_media(
    file: UploadFile = File(...),
    _: User = Depends(get_current_user),
):
    """Upload an image or video file locally and return its served URL."""
    content_type = file.content_type or ""
    if not (content_type.startswith("image/") or content_type.startswith("video/")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only image or video files are supported",
        )
    ext = Path(file.filename or "media").suffix.lower() or (".png" if content_type.startswith("image/") else ".mp4")
    filename = f"{uuid4().hex}{ext}"
    dest = UPLOAD_DIR / filename
    data = await file.read()
    if len(data) > 50 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="File exceeds 50MB limit")
    dest.write_bytes(data)
    return {"url": f"/uploads/{filename}", "media_type": "video" if content_type.startswith("video/") else "image"}


HASHTAG_RE = re.compile(r"#([A-Za-z0-9_]+)")


def _post_load_options():
    """Return selectinload options needed to serialize PostOut with nested relations."""
    return (
        selectinload(Post.author),
        selectinload(Post.page),
        selectinload(Post.group),
        selectinload(Post.shared_post).selectinload(Post.author),
        selectinload(Post.shared_post).selectinload(Post.page),
        selectinload(Post.shared_post).selectinload(Post.group),
    )


async def _enrich_posts(
    db: AsyncSession,
    posts: list[Post],
    current_user_id: int,
) -> list[PostOut]:
    """Attach reaction counts, my_reaction, comments_count, shares_count, and community names."""
    if not posts:
        return []

    all_ids: list[int] = []
    for p in posts:
        all_ids.append(p.id)
        if p.shared_post is not None:
            all_ids.append(p.shared_post.id)
    unique_ids = list(set(all_ids))

    reaction_counts_map: dict[int, dict[str, int]] = {pid: {} for pid in unique_ids}
    rx_rows = (
        await db.execute(
            select(Reaction.post_id, Reaction.type, func.count(Reaction.id))
            .where(Reaction.post_id.in_(unique_ids))
            .group_by(Reaction.post_id, Reaction.type)
        )
    ).all()
    for pid, rtype, cnt in rx_rows:
        key = rtype.value if hasattr(rtype, "value") else str(rtype)
        reaction_counts_map[pid][key] = int(cnt)

    my_rx_map: dict[int, str] = {}
    my_rows = (
        await db.execute(
            select(Reaction.post_id, Reaction.type).where(
                Reaction.post_id.in_(unique_ids),
                Reaction.user_id == current_user_id,
            )
        )
    ).all()
    for pid, rtype in my_rows:
        my_rx_map[pid] = rtype.value if hasattr(rtype, "value") else str(rtype)

    comments_map: dict[int, int] = {}
    c_rows = (
        await db.execute(
            select(Comment.post_id, func.count(Comment.id))
            .where(Comment.post_id.in_(unique_ids))
            .group_by(Comment.post_id)
        )
    ).all()
    for pid, cnt in c_rows:
        comments_map[pid] = int(cnt)

    shares_map: dict[int, int] = {}
    s_rows = (
        await db.execute(
            select(Post.shared_post_id, func.count(Post.id))
            .where(Post.shared_post_id.in_(unique_ids))
            .group_by(Post.shared_post_id)
        )
    ).all()
    for pid, cnt in s_rows:
        if pid is not None:
            shares_map[pid] = int(cnt)

    def _to_out(p: Post, include_shared: bool = True) -> PostOut:
        counts = reaction_counts_map.get(p.id, {})
        return PostOut(
            id=p.id,
            user_id=p.user_id,
            caption=p.caption,
            media_url=p.media_url,
            media_type=p.media_type,
            visibility=p.visibility,
            created_at=p.created_at,
            author=UserPublic.model_validate(p.author) if p.author is not None else None,
            reactions_count=sum(counts.values()),
            reaction_counts=counts,
            my_reaction=my_rx_map.get(p.id),
            comments_count=comments_map.get(p.id, 0),
            shares_count=shares_map.get(p.id, 0),
            shared_post=_to_out(p.shared_post, include_shared=False)
            if (include_shared and p.shared_post is not None)
            else None,
            page_id=p.page_id,
            group_id=p.group_id,
            page_name=p.page.name if p.page is not None else None,
            group_name=p.group.name if p.group is not None else None,
        )

    return [_to_out(p) for p in posts]


@router.post("", response_model=PostOut, status_code=status.HTTP_201_CREATED)
async def create_post(
    payload: PostCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new feed post, photo/video post, reel, or Page/Group post."""
    if not payload.caption and not payload.media_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Post must have either a caption or media_url",
        )
    if payload.page_id is not None:
        page = (await db.execute(select(Page).where(Page.id == payload.page_id))).scalar_one_or_none()
        if page is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page not found")
    if payload.group_id is not None:
        group = (await db.execute(select(Group).where(Group.id == payload.group_id))).scalar_one_or_none()
        if group is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    post = Post(
        user_id=current_user.id,
        caption=payload.caption,
        media_url=payload.media_url,
        media_type=payload.media_type,
        visibility=payload.visibility,
        page_id=payload.page_id,
        group_id=payload.group_id,
    )
    db.add(post)
    await db.commit()
    loaded = (
        await db.execute(select(Post).options(*_post_load_options()).where(Post.id == post.id))
    ).scalar_one()
    return (await _enrich_posts(db, [loaded], current_user.id))[0]


@router.get("/feed", response_model=list[PostOut])
async def get_feed(
    hashtag: str | None = Query(default=None, max_length=100),
    page_id: int | None = Query(default=None),
    group_id: int | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fetch home feed, optionally filtered by hashtag, page_id, or group_id."""
    following_subq = select(Follow.following_id).where(
        Follow.follower_id == current_user.id,
        Follow.status == FollowStatus.ACCEPTED,
    )
    stmt = select(Post).options(*_post_load_options())

    if page_id is not None:
        stmt = stmt.where(Post.page_id == page_id)
    elif group_id is not None:
        stmt = stmt.where(Post.group_id == group_id)
    else:
        stmt = stmt.where(
            or_(
                Post.user_id == current_user.id,
                Post.visibility == Visibility.PUBLIC,
                Post.user_id.in_(following_subq),
            )
        )

    if hashtag:
        clean_tag = hashtag.strip().lstrip("#")
        if clean_tag:
            stmt = stmt.where(Post.caption.ilike(f"%#{clean_tag}%"))

    stmt = stmt.order_by(desc(Post.created_at)).limit(limit).offset(offset)
    posts = list((await db.execute(stmt)).scalars().all())
    return await _enrich_posts(db, posts, current_user.id)


@router.get("/trending-hashtags", response_model=list[HashtagCount])
async def get_trending_hashtags(
    limit: int = Query(default=10, ge=1, le=30),
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return top trending hashtags parsed from recent post captions."""
    rows = (
        await db.execute(
            select(Post.caption)
            .where(Post.caption.is_not(None))
            .order_by(desc(Post.created_at))
            .limit(500)
        )
    ).scalars().all()
    counts: Counter[str] = Counter()
    for caption in rows:
        if not caption:
            continue
        for tag in HASHTAG_RE.findall(caption):
            counts[tag.lower()] += 1
    return [HashtagCount(tag=tag, count=cnt) for tag, cnt in counts.most_common(limit)]


@router.post("/{post_id}/share", response_model=PostOut, status_code=status.HTTP_201_CREATED)
async def share_post(
    post_id: int,
    payload: PostShareCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Share an existing post onto the current user's feed."""
    original = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if original is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    shared = Post(
        user_id=current_user.id,
        caption=payload.caption,
        media_type=MediaType.TEXT,
        visibility=payload.visibility,
        shared_post_id=original.id,
    )
    db.add(shared)
    await db.commit()
    loaded = (
        await db.execute(select(Post).options(*_post_load_options()).where(Post.id == shared.id))
    ).scalar_one()
    return (await _enrich_posts(db, [loaded], current_user.id))[0]


@router.patch("/{post_id}", response_model=PostOut)
async def update_post(
    post_id: int,
    payload: PostUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update a post owned by the current user."""
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    if post.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to edit this post")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(post, field, value)

    if not post.caption and not post.media_url and post.shared_post_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Post must have either a caption or media_url",
        )

    await db.commit()
    loaded = (
        await db.execute(select(Post).options(*_post_load_options()).where(Post.id == post.id))
    ).scalar_one()
    return (await _enrich_posts(db, [loaded], current_user.id))[0]


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a post owned by the current user."""
    result = await db.execute(select(Post).where(Post.id == post_id))
    post = result.scalar_one_or_none()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    if post.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to delete this post")
    await db.delete(post)
    await db.commit()


@router.post("/stories", response_model=StoryOut, status_code=status.HTTP_201_CREATED)
async def create_story(
    payload: StoryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Publish a 24-hour ephemeral story."""
    story = Story(
        user_id=current_user.id,
        media_url=payload.media_url,
        caption=payload.caption,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    db.add(story)
    await db.commit()
    await db.refresh(story)
    return story


@router.get("/stories", response_model=list[StoryOut])
async def get_active_stories(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List unexpired or highlighted stories from followed users and self."""
    now = datetime.now(timezone.utc)
    following_subq = select(Follow.following_id).where(
        Follow.follower_id == current_user.id,
        Follow.status == FollowStatus.ACCEPTED,
    )
    stmt = (
        select(Story, User.username)
        .join(User, Story.user_id == User.id)
        .where(
            or_(Story.expires_at > now, Story.is_highlighted.is_(True)),
            or_(Story.user_id == current_user.id, Story.user_id.in_(following_subq)),
        )
        .order_by(desc(Story.is_highlighted), desc(Story.created_at))
    )
    rows = (await db.execute(stmt)).all()
    return [
        StoryOut(
            id=s.id,
            user_id=s.user_id,
            author_username=username,
            media_url=s.media_url,
            caption=s.caption,
            is_highlighted=s.is_highlighted,
            created_at=s.created_at,
            expires_at=s.expires_at,
        )
        for s, username in rows
    ]


@router.post("/stories/{story_id}/react", status_code=status.HTTP_200_OK)
async def react_to_story(
    story_id: int,
    payload: ReactionIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """React to a story with a Facebook-style reaction."""
    story = (await db.execute(select(Story).where(Story.id == story_id))).scalar_one_or_none()
    if story is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found")

    res = await db.execute(
        select(StoryReaction).where(
            StoryReaction.story_id == story_id,
            StoryReaction.user_id == current_user.id,
        )
    )
    reaction = res.scalar_one_or_none()
    if reaction is None:
        db.add(StoryReaction(user_id=current_user.id, story_id=story_id, type=payload.type))
    else:
        reaction.type = payload.type
    await db.commit()
    return {"detail": f"Reacted with {payload.type.value}"}


@router.post("/stories/{story_id}/highlight", response_model=StoryOut)
async def toggle_story_highlight(
    story_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Toggle highlight status on the current user's own story."""
    story = (await db.execute(select(Story).where(Story.id == story_id))).scalar_one_or_none()
    if story is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found")
    if story.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the story owner can highlight it")

    story.is_highlighted = not story.is_highlighted
    await db.commit()
    await db.refresh(story)
    return StoryOut(
        id=story.id,
        user_id=story.user_id,
        author_username=current_user.username,
        media_url=story.media_url,
        caption=story.caption,
        is_highlighted=story.is_highlighted,
        created_at=story.created_at,
        expires_at=story.expires_at,
    )
