from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import asc, delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Comment, Post, Reaction, User
from app.schemas.interaction import CommentCreate, CommentOut, ReactionIn, ReactionOut

router = APIRouter(prefix="/posts", tags=["Reactions & Comments"])


async def _ensure_post_exists(post_id: int, db: AsyncSession) -> None:
    res = await db.execute(select(Post.id).where(Post.id == post_id))
    if res.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")


@router.post("/{post_id}/react", response_model=ReactionOut)
async def react_to_post(
    post_id: int,
    payload: ReactionIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add or update a reaction (like, love, haha, etc.) on a post."""
    await _ensure_post_exists(post_id, db)

    res = await db.execute(
        select(Reaction).where(Reaction.post_id == post_id, Reaction.user_id == current_user.id)
    )
    reaction = res.scalar_one_or_none()
    if reaction is None:
        reaction = Reaction(user_id=current_user.id, post_id=post_id, type=payload.type)
        db.add(reaction)
    else:
        reaction.type = payload.type

    await db.commit()
    await db.refresh(reaction)
    return reaction


@router.delete("/{post_id}/react", status_code=status.HTTP_200_OK)
async def remove_reaction(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove the current user's reaction from a post."""
    await db.execute(
        delete(Reaction).where(Reaction.post_id == post_id, Reaction.user_id == current_user.id)
    )
    await db.commit()
    return {"detail": "Reaction removed"}


@router.post("/{post_id}/comments", response_model=CommentOut, status_code=status.HTTP_201_CREATED)
async def add_comment(
    post_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add a comment or reply to a post."""
    await _ensure_post_exists(post_id, db)
    comment = Comment(
        post_id=post_id,
        user_id=current_user.id,
        parent_id=payload.parent_id,
        text=payload.text,
    )
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return comment


@router.get("/{post_id}/comments", response_model=list[CommentOut])
async def list_comments(post_id: int, db: AsyncSession = Depends(get_db)):
    """List comments for a post in chronological order."""
    await _ensure_post_exists(post_id, db)
    res = await db.execute(
        select(Comment).where(Comment.post_id == post_id).order_by(asc(Comment.created_at))
    )
    return list(res.scalars().all())
