from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.routers import admin, auth, chat, communities, interactions, notifications, posts, users

settings = get_settings()
BASE_DIR = Path(__file__).resolve().parent.parent
TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"
ADMIN_HTML_PATH = TEMPLATES_DIR / "admin.html"
FRONTEND_DIST_DIR = BASE_DIR / "frontend" / "dist"
FRONTEND_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title=settings.APP_NAME,
    description="Facebook + Instagram hybrid social media platform API built with FastAPI & PostgreSQL.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = "/api/v1"
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(users.router, prefix=API_PREFIX)
app.include_router(posts.router, prefix=API_PREFIX)
app.include_router(interactions.router, prefix=API_PREFIX)
app.include_router(chat.router, prefix=API_PREFIX)
app.include_router(notifications.router, prefix=API_PREFIX)
app.include_router(communities.router, prefix=API_PREFIX)
app.include_router(admin.router, prefix=API_PREFIX)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")
if FRONTEND_ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS_DIR)), name="frontend-assets")


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
async def home_page():
    """Serve the Kamrupa React frontend."""
    dist_index = FRONTEND_DIST_DIR / "index.html"
    if dist_index.is_file():
        return HTMLResponse(content=dist_index.read_text(encoding="utf-8"))
    raise HTTPException(status_code=404, detail="Frontend build not found")


@app.get("/admin", response_class=HTMLResponse, include_in_schema=False)
async def admin_panel():
    """Serve the custom Kamrupa Admin Panel."""
    return HTMLResponse(content=ADMIN_HTML_PATH.read_text(encoding="utf-8"))


@app.get("/health", tags=["Health"])
async def health_check():
    """Service health check endpoint."""
    return {"status": "ok", "app": settings.APP_NAME}


@app.get("/{full_path:path}", include_in_schema=False)
async def spa_fallback(full_path: str):
    """Serve built frontend files or SPA index.html for client-side routes."""
    if full_path in ("api", "uploads") or full_path.startswith(("api/", "uploads/")):
        raise HTTPException(status_code=404, detail="Not found")
    dist_root = FRONTEND_DIST_DIR.resolve()
    candidate = (FRONTEND_DIST_DIR / full_path).resolve()
    if (
        FRONTEND_DIST_DIR.is_dir()
        and candidate.is_relative_to(dist_root)
        and candidate.is_file()
    ):
        return FileResponse(candidate)
    dist_index = FRONTEND_DIST_DIR / "index.html"
    if dist_index.is_file():
        return HTMLResponse(content=dist_index.read_text(encoding="utf-8"))
    raise HTTPException(status_code=404, detail="Frontend build not found")
