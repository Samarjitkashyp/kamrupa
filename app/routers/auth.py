from pathlib import Path
import re
import secrets
import string
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_db
from app.db.models import User
from app.schemas.auth import TokenResponse, UserRegister
from app.schemas.user import UserMe

router = APIRouter(prefix="/auth", tags=["Auth"])
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


async def _generate_unique_username(db: AsyncSession, full_name: str) -> str:
    """Generate a guaranteed-unique username starting with the first 2 letters of the first name."""
    first_word = (full_name or "").strip().split()[0] if (full_name or "").strip() else "us"
    letters = re.sub(r"[^a-zA-Z0-9]", "", first_word).lower()
    prefix = (letters[:2] if len(letters) >= 2 else (letters + "us")[:2])
    alphabet = string.ascii_lowercase + string.digits
    for _ in range(25):
        suffix = "".join(secrets.choice(alphabet) for _ in range(6))
        candidate = f"{prefix}_{suffix}"
        exists = (await db.execute(select(User.id).where(User.username == candidate))).scalar_one_or_none()
        if exists is None:
            return candidate
    return f"{prefix}_{uuid4().hex[:8]}"


@router.post("/upload-avatar", status_code=status.HTTP_201_CREATED)
async def upload_registration_avatar(file: UploadFile = File(...)):
    """Upload a profile image during account registration."""
    content_type = file.content_type or ""
    if not content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only image files are supported",
        )
    ext = Path(file.filename or "avatar.png").suffix.lower() or ".png"
    filename = f"{uuid4().hex}{ext}"
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image exceeds 10MB limit",
        )
    (UPLOAD_DIR / filename).write_bytes(data)
    return {"url": f"/uploads/{filename}"}


@router.post("/register", response_model=UserMe, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister, db: AsyncSession = Depends(get_db)):
    """Register a new user account with auto-generated unique username."""
    email_exists = (await db.execute(select(User.id).where(User.email == payload.email))).scalar_one_or_none()
    if email_exists is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        )

    username = (payload.username or "").strip()
    if username:
        uname_exists = (await db.execute(select(User.id).where(User.username == username))).scalar_one_or_none()
        if uname_exists is not None:
            username = await _generate_unique_username(db, payload.full_name)
    else:
        username = await _generate_unique_username(db, payload.full_name)

    location_parts = [p.strip() for p in (payload.city, payload.state, payload.country) if p and p.strip()]
    location = ", ".join(location_parts) if location_parts else None

    user = User(
        username=username,
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        avatar_url=payload.avatar_url,
        gender=payload.gender.strip() if payload.gender else None,
        nationality=payload.nationality.strip() if payload.nationality else None,
        city=payload.city.strip() if payload.city else None,
        state=payload.state.strip() if payload.state else None,
        country=payload.country.strip() if payload.country else None,
        mobile_number=payload.mobile_number.strip() if payload.mobile_number else None,
        postal_code=payload.postal_code.strip() if payload.postal_code else None,
        location=location,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    """Authenticate by username or email and return a JWT bearer token."""
    result = await db.execute(
        select(User).where(
            or_(User.username == form_data.username, User.email == form_data.username)
        )
    )
    user = result.scalar_one_or_none()
    if user is None or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(subject=str(user.id))
    return TokenResponse(access_token=token)
