import asyncio
from collections import Counter
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import shutil
import tempfile
import urllib.parse
import urllib.request
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import (
    Comment,
    Follow,
    FollowStatus,
    Friendship,
    Group,
    MediaType,
    Page,
    Post,
    PostView,
    Reaction,
    SavedPost,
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


IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v", ".3gp", ".ogv"}
FFMPEG_FALLBACK = Path(r"C:\Users\Samarjit1\AppData\Local\Microsoft\WinGet\Links\ffmpeg.EXE")


async def _run_ffmpeg(cmd: list[str], timeout: float = 60.0) -> bool:
    """Run an ffmpeg command asynchronously and return True if it exits cleanly."""
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        proc.kill()
        await proc.wait()
        return False
    return proc.returncode == 0


async def _trim_video_in_place(dest: Path, max_seconds: int) -> None:
    """Trim a saved video file to at most max_seconds using ffmpeg."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin and FFMPEG_FALLBACK.exists():
        ffmpeg_bin = str(FFMPEG_FALLBACK)
    if not ffmpeg_bin:
        return

    trimmed_dest = dest.with_name(f"{dest.stem}_trimmed{dest.suffix}")
    try:
        copy_cmd = [
            ffmpeg_bin,
            "-y",
            "-i",
            str(dest),
            "-t",
            str(max_seconds),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            str(trimmed_dest),
        ]
        ok = await _run_ffmpeg(copy_cmd)
        if not ok or not trimmed_dest.exists() or trimmed_dest.stat().st_size == 0:
            trimmed_dest.unlink(missing_ok=True)
            reencode_cmd = [
                ffmpeg_bin,
                "-y",
                "-i",
                str(dest),
                "-t",
                str(max_seconds),
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-c:a",
                "aac",
                "-movflags",
                "+faststart",
                str(trimmed_dest),
            ]
            ok = await _run_ffmpeg(reencode_cmd)

        if ok and trimmed_dest.exists() and trimmed_dest.stat().st_size > 0:
            trimmed_dest.replace(dest)
    finally:
        trimmed_dest.unlink(missing_ok=True)


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_media(
    file: UploadFile = File(...),
    max_seconds: int | None = Query(default=None, ge=1, le=300),
    _: User = Depends(get_current_user),
):
    """Upload an image or video file locally and return its served URL."""
    content_type = (file.content_type or "").lower()
    ext = Path(file.filename or "media").suffix.lower()
    is_video = content_type.startswith("video/") or ext in VIDEO_EXTS
    is_image = content_type.startswith("image/") or ext in IMAGE_EXTS
    if not (is_image or is_video):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only image or video files are supported",
        )
    if not ext:
        ext = ".mp4" if is_video else ".png"
    filename = f"{uuid4().hex}{ext}"
    dest = UPLOAD_DIR / filename
    data = await file.read()
    if len(data) > 50 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="File exceeds 50MB limit")
    dest.write_bytes(data)
    if is_video and max_seconds is not None:
        await _trim_video_in_place(dest, max_seconds)
    return {"url": f"/uploads/{filename}", "media_type": "video" if is_video else "image"}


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

    saved_rows = (
        await db.execute(
            select(SavedPost.post_id).where(
                SavedPost.post_id.in_(unique_ids),
                SavedPost.user_id == current_user_id,
            )
        )
    ).scalars().all()
    saved_set = set(saved_rows)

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
            is_saved=p.id in saved_set,
            shared_post=_to_out(p.shared_post, include_shared=False)
            if (include_shared and p.shared_post is not None)
            else None,
            page_id=p.page_id,
            group_id=p.group_id,
            page_name=p.page.name if p.page is not None else None,
            group_name=p.group.name if p.group is not None else None,
        )

    return [_to_out(p) for p in posts]


@router.get("/saved", response_model=list[PostOut])
async def list_saved_posts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List posts saved/bookmarked by the current user."""
    stmt = (
        select(Post)
        .join(SavedPost, SavedPost.post_id == Post.id)
        .options(*_post_load_options())
        .where(SavedPost.user_id == current_user.id)
        .order_by(desc(SavedPost.created_at))
    )
    posts = list((await db.execute(stmt)).scalars().all())
    return await _enrich_posts(db, posts, current_user.id)


@router.post("/{post_id}/save", status_code=status.HTTP_200_OK)
async def toggle_save_post(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Toggle save/bookmark state for a post."""
    post = (await db.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    existing = (
        await db.execute(
            select(SavedPost).where(
                SavedPost.user_id == current_user.id,
                SavedPost.post_id == post_id,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        await db.delete(existing)
        await db.commit()
        return {"post_id": post_id, "saved": False}

    db.add(SavedPost(user_id=current_user.id, post_id=post_id))
    await db.commit()
    return {"post_id": post_id, "saved": True}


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
    reels_only: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fetch home feed, optionally filtered by hashtag, page_id, group_id, or reels_only."""
    following_subq = select(Follow.following_id).where(
        Follow.follower_id == current_user.id,
        Follow.status == FollowStatus.ACCEPTED,
    )
    friends_as_req = select(Friendship.addressee_id).where(
        Friendship.requester_id == current_user.id,
        Friendship.status == FollowStatus.ACCEPTED,
    )
    friends_as_addr = select(Friendship.requester_id).where(
        Friendship.addressee_id == current_user.id,
        Friendship.status == FollowStatus.ACCEPTED,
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
                and_(
                    Post.visibility == Visibility.FRIENDS,
                    or_(
                        Post.user_id.in_(following_subq),
                        Post.user_id.in_(friends_as_req),
                        Post.user_id.in_(friends_as_addr),
                    ),
                ),
            )
        )

    if reels_only:
        stmt = stmt.where(Post.media_type.in_([MediaType.REEL, MediaType.VIDEO]))

    if hashtag:
        clean_tag = hashtag.strip().lstrip("#")
        if clean_tag:
            stmt = stmt.where(Post.caption.ilike(f"%#{clean_tag}%"))

    stmt = stmt.order_by(desc(Post.created_at)).limit(limit).offset(offset)
    posts = list((await db.execute(stmt)).scalars().all())
    if posts:
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
        pid_list = [p.id for p in posts]
        recent_pids = set(
            (
                await db.execute(
                    select(PostView.post_id).where(
                        PostView.post_id.in_(pid_list),
                        PostView.viewer_id == current_user.id,
                        PostView.created_at >= cutoff,
                    )
                )
            ).scalars().all()
        )
        viewer_loc = (current_user.location or current_user.hometown or "Unknown").strip() or "Unknown"
        added_view = False
        for p in posts:
            if p.id not in recent_pids:
                db.add(PostView(post_id=p.id, viewer_id=current_user.id, location=viewer_loc))
                added_view = True
        if added_view:
            await db.commit()
    return await _enrich_posts(db, posts, current_user.id)


@router.post("/{post_id}/view", status_code=status.HTTP_200_OK)
async def record_post_view(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Record a view for a post with viewer location."""
    post = (await db.execute(select(Post.id).where(Post.id == post_id))).scalar_one_or_none()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    loc = (current_user.location or current_user.hometown or "Unknown").strip() or "Unknown"
    db.add(PostView(post_id=post_id, viewer_id=current_user.id, location=loc))
    await db.commit()
    return {"post_id": post_id, "recorded": True}


@router.get("/dashboard/analytics")
async def get_dashboard_analytics(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return creator analytics for the current user's posts (views by day/week/month/location + likes/comments/shares)."""
    my_posts = (
        await db.execute(select(Post).where(Post.user_id == current_user.id).order_by(desc(Post.created_at)))
    ).scalars().all()
    post_map = {p.id: p for p in my_posts}
    post_ids = list(post_map.keys())

    now = datetime.now(timezone.utc)
    today = now.date()

    # Build 14-day, 8-week, 6-month buckets
    day_keys = [(today - timedelta(days=i)) for i in range(13, -1, -1)]
    day_counts = {d: 0 for d in day_keys}

    def _week_start(d):
        return d - timedelta(days=d.weekday())

    cur_week = _week_start(today)
    week_keys = [(cur_week - timedelta(weeks=i)) for i in range(7, -1, -1)]
    week_counts = {w: 0 for w in week_keys}

    month_keys = []
    y, m = today.year, today.month
    for _ in range(6):
        month_keys.append((y, m))
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    month_keys.reverse()
    month_counts = {mk: 0 for mk in month_keys}

    location_counts: Counter[str] = Counter()
    total_views = 0
    likes_activity = []
    comments_activity = []
    shares_activity = []

    if post_ids:
        views_rows = (
            await db.execute(select(PostView).where(PostView.post_id.in_(post_ids)))
        ).scalars().all()
        total_views = len(views_rows)
        for v in views_rows:
            dt = v.created_at.astimezone(timezone.utc).date()
            if dt in day_counts:
                day_counts[dt] += 1
            ws = _week_start(dt)
            if ws in week_counts:
                week_counts[ws] += 1
            mk = (dt.year, dt.month)
            if mk in month_counts:
                month_counts[mk] += 1
            location_counts[(v.location or "Unknown").strip() or "Unknown"] += 1

        rx_rows = (
            await db.execute(
                select(Reaction, User)
                .join(User, User.id == Reaction.user_id)
                .where(Reaction.post_id.in_(post_ids))
                .order_by(desc(Reaction.created_at))
                .limit(50)
            )
        ).all()
        for rx, u in rx_rows:
            p = post_map.get(rx.post_id)
            likes_activity.append({
                "user_id": u.id,
                "username": u.username,
                "full_name": u.full_name,
                "avatar_url": u.avatar_url,
                "reaction_type": rx.type.value if hasattr(rx.type, "value") else str(rx.type),
                "post_id": rx.post_id,
                "post_caption": (p.caption[:90] if p and p.caption else f"Post #{rx.post_id}"),
                "created_at": rx.created_at.isoformat(),
            })

        c_rows = (
            await db.execute(
                select(Comment, User)
                .join(User, User.id == Comment.user_id)
                .where(Comment.post_id.in_(post_ids))
                .order_by(desc(Comment.created_at))
                .limit(50)
            )
        ).all()
        for c, u in c_rows:
            p = post_map.get(c.post_id)
            comments_activity.append({
                "user_id": u.id,
                "username": u.username,
                "full_name": u.full_name,
                "avatar_url": u.avatar_url,
                "text": c.text,
                "post_id": c.post_id,
                "post_caption": (p.caption[:90] if p and p.caption else f"Post #{c.post_id}"),
                "created_at": c.created_at.isoformat(),
            })

        s_rows = (
            await db.execute(
                select(Post, User)
                .join(User, User.id == Post.user_id)
                .where(Post.shared_post_id.in_(post_ids))
                .order_by(desc(Post.created_at))
                .limit(50)
            )
        ).all()
        for sp, u in s_rows:
            orig = post_map.get(sp.shared_post_id)
            shares_activity.append({
                "user_id": u.id,
                "username": u.username,
                "full_name": u.full_name,
                "avatar_url": u.avatar_url,
                "share_caption": sp.caption,
                "post_id": sp.shared_post_id,
                "post_caption": (orig.caption[:90] if orig and orig.caption else f"Post #{sp.shared_post_id}"),
                "created_at": sp.created_at.isoformat(),
            })

    return {
        "summary": {
            "total_posts": len(post_ids),
            "total_views": total_views,
            "total_likes": len(likes_activity),
            "total_comments": len(comments_activity),
            "total_shares": len(shares_activity),
        },
        "views_daily": [{"label": d.strftime("%b %d"), "count": day_counts[d]} for d in day_keys],
        "views_weekly": [{"label": f"Wk {w.strftime('%d %b')}", "count": week_counts[w]} for w in week_keys],
        "views_monthly": [{"label": datetime(y, m, 1).strftime("%b %Y"), "count": month_counts[(y, m)]} for (y, m) in month_keys],
        "views_by_location": [{"location": loc, "count": cnt} for loc, cnt in location_counts.most_common(10)],
        "likes_activity": likes_activity,
        "comments_activity": comments_activity,
        "shares_activity": shares_activity,
    }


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


class StoryMusicMergeIn(BaseModel):
    media_url: str
    music_url: str
    start_sec: int = Field(default=0, ge=0, le=300)
    duration_sec: int = Field(default=15, ge=1, le=60)


def _get_ffmpeg_bin() -> str | None:
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin and FFMPEG_FALLBACK.exists():
        ffmpeg_bin = str(FFMPEG_FALLBACK)
    return ffmpeg_bin


def _fetch_itunes_music(term: str) -> list[dict]:
    encoded_term = urllib.parse.quote_plus(term)
    url = f"https://itunes.apple.com/search?term={encoded_term}&media=music&entity=song&limit=20"
    req = urllib.request.Request(url, headers={"User-Agent": "KamrupaApp/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    tracks: list[dict] = []
    for item in data.get("results", []):
        preview_url = item.get("previewUrl")
        if not preview_url:
            continue
        tracks.append(
            {
                "id": str(item.get("trackId") or uuid4().hex),
                "title": item.get("trackName") or "Unknown Title",
                "artist": item.get("artistName") or "Unknown Artist",
                "artwork_url": item.get("artworkUrl100") or item.get("artworkUrl60") or "",
                "preview_url": preview_url,
                "duration_sec": 30,
            }
        )
    return tracks


def _download_music_to_temp(music_url: str) -> Path:
    req = urllib.request.Request(music_url, headers={"User-Agent": "KamrupaApp/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        audio_bytes = resp.read()
    with tempfile.NamedTemporaryFile(delete=False, suffix=".m4a") as tmp:
        tmp.write(audio_bytes)
        return Path(tmp.name)


@router.get("/music")
async def search_music(q: str = Query(default="")):
    """Search iTunes music previews for story soundtracks."""
    term = q.strip() or "assamese bihu"
    try:
        return await asyncio.to_thread(_fetch_itunes_music, term)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Music search failed: {exc}",
        ) from exc


@router.post("/stories/merge-music")
async def merge_story_music(
    payload: StoryMusicMergeIn,
    current_user: User = Depends(get_current_user),
):
    """Merge a selected music preview onto an uploaded story image or video."""
    _ = current_user
    media_url = payload.media_url.strip()
    if not media_url.startswith("/uploads/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid local media_url")

    rel_name = media_url.removeprefix("/uploads/").split("?", 1)[0].strip()
    if not rel_name or "/" in rel_name or "\\" in rel_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid media filename")

    upload_root = UPLOAD_DIR.resolve()
    media_path = (upload_root / rel_name).resolve()
    if media_path.parent != upload_root or not media_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media file not found")

    music_url = payload.music_url.strip()
    if not (music_url.startswith("http://") or music_url.startswith("https://")):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid music_url")

    ffmpeg_bin = _get_ffmpeg_bin()
    if not ffmpeg_bin:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="ffmpeg is not available")

    temp_audio_path: Path | None = None
    out_name = f"{uuid4().hex}.mp4"
    out_path = UPLOAD_DIR / out_name
    try:
        try:
            temp_audio_path = await asyncio.to_thread(_download_music_to_temp, music_url)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to download music: {exc}",
            ) from exc

        ext = media_path.suffix.lower()
        is_image = ext in {".png", ".jpg", ".jpeg", ".webp"}
        if is_image:
            cmd = [
                ffmpeg_bin,
                "-y",
                "-loop",
                "1",
                "-i",
                str(media_path),
                "-ss",
                str(payload.start_sec),
                "-t",
                str(payload.duration_sec),
                "-i",
                str(temp_audio_path),
                "-c:v",
                "libx264",
                "-tune",
                "stillimage",
                "-pix_fmt",
                "yuv420p",
                "-vf",
                "scale=trunc(iw/2)*2:trunc(ih/2)*2",
                "-c:a",
                "aac",
                "-shortest",
                "-movflags",
                "+faststart",
                str(out_path),
            ]
            ok = await _run_ffmpeg(cmd, timeout=90.0)
        else:
            copy_cmd = [
                ffmpeg_bin,
                "-y",
                "-i",
                str(media_path),
                "-ss",
                str(payload.start_sec),
                "-t",
                str(payload.duration_sec),
                "-i",
                str(temp_audio_path),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-shortest",
                "-movflags",
                "+faststart",
                str(out_path),
            ]
            ok = await _run_ffmpeg(copy_cmd, timeout=90.0)
            if not ok or not out_path.exists() or out_path.stat().st_size == 0:
                out_path.unlink(missing_ok=True)
                reencode_cmd = [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(media_path),
                    "-ss",
                    str(payload.start_sec),
                    "-t",
                    str(payload.duration_sec),
                    "-i",
                    str(temp_audio_path),
                    "-map",
                    "0:v:0",
                    "-map",
                    "1:a:0",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-c:a",
                    "aac",
                    "-shortest",
                    "-movflags",
                    "+faststart",
                    str(out_path),
                ]
                ok = await _run_ffmpeg(reencode_cmd, timeout=90.0)

        if not ok or not out_path.exists() or out_path.stat().st_size == 0:
            out_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to merge music with media",
            )

        return {"url": f"/uploads/{out_name}"}
    finally:
        if temp_audio_path is not None:
            temp_audio_path.unlink(missing_ok=True)


@router.post("/stories", response_model=StoryOut, status_code=status.HTTP_201_CREATED)
async def create_story(
    payload: StoryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Publish a 12-hour ephemeral story."""
    story = Story(
        user_id=current_user.id,
        media_url=payload.media_url,
        caption=payload.caption,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=12),
    )
    db.add(story)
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


@router.delete("/stories/{story_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_story(
    story_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a story owned by the current user."""
    story = (await db.execute(select(Story).where(Story.id == story_id))).scalar_one_or_none()
    if story is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found")
    if story.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the story owner can delete it")
    await db.delete(story)
    await db.commit()


@router.get("/stories", response_model=list[StoryOut])
async def get_active_stories(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List unexpired, non-archived stories from followed users, friends, and self."""
    now = datetime.now(timezone.utc)
    following_subq = select(Follow.following_id).where(
        Follow.follower_id == current_user.id,
        Follow.status == FollowStatus.ACCEPTED,
    )
    friends_as_req = select(Friendship.addressee_id).where(
        Friendship.requester_id == current_user.id,
        Friendship.status == FollowStatus.ACCEPTED,
    )
    friends_as_addr = select(Friendship.requester_id).where(
        Friendship.addressee_id == current_user.id,
        Friendship.status == FollowStatus.ACCEPTED,
    )
    stmt = (
        select(Story, User.username)
        .join(User, Story.user_id == User.id)
        .where(
            Story.expires_at > now,
            Story.is_highlighted.is_(False),
            or_(
                Story.user_id == current_user.id,
                Story.user_id.in_(following_subq),
                Story.user_id.in_(friends_as_req),
                Story.user_id.in_(friends_as_addr),
            ),
        )
        .order_by(desc(Story.created_at))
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


@router.delete("/stories/{story_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_story(
    story_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a story owned by the current user."""
    story = (await db.execute(select(Story).where(Story.id == story_id))).scalar_one_or_none()
    if story is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found")
    if story.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the story owner can delete it")
    await db.delete(story)
    await db.commit()
