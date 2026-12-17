import asyncio
import sys

from sqlalchemy import select

from app.core.security import hash_password
from app.db.database import AsyncSessionLocal
from app.db.models import User


async def create_or_promote_admin(username: str, email: str, password: str) -> None:
    """Create a new admin user or promote an existing user to admin."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.username == username))
        user = result.scalar_one_or_none()
        if user is None:
            user = User(
                username=username,
                email=email,
                password_hash=hash_password(password),
                full_name="Kamrupa Admin",
                is_admin=True,
                is_active=True,
            )
            db.add(user)
            await db.commit()
            print(f"Created admin user '{username}'.")
        else:
            user.is_admin = True
            user.is_active = True
            user.password_hash = hash_password(password)
            await db.commit()
            print(f"Promoted existing user '{username}' to admin.")


if __name__ == "__main__":
    uname = sys.argv[1] if len(sys.argv) > 1 else "admin"
    mail = sys.argv[2] if len(sys.argv) > 2 else "admin@kamrupa.app"
    pwd = sys.argv[3] if len(sys.argv) > 3 else "admin123"
    asyncio.run(create_or_promote_admin(uname, mail, pwd))
