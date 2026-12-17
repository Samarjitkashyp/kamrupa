# Kamrupa — Facebook + Instagram Hybrid Social Media Platform

**Kamrupa** is a full-stack social media platform combining **Facebook's** community & social graph features (Posts, Multi-Reactions, Share, Pages, Groups, Friend Requests, Profile Intro/Cover) with **Instagram's** visual experience (24h Stories, Story Studio with Crop/Rotate/Text/Stickers, Highlights, Reels, Private Account Follow Approvals), built with **FastAPI**, **PostgreSQL**, **SQLAlchemy (Async)**, and **Alembic**.

---

## Features

- **Authentication & Multi-User Accounts:** JWT-based signup/login (`bcrypt` password hashing), private/public account privacy toggle, and user discovery/blocking.
- **Feed, Reels & Hashtags:** Create/edit/delete Text, Photo, Video, and Reel posts with `Public`, `Friends`, or `Only me` visibility, clickable `#hashtags`, and Trending Hashtags.
- **Reactions, Comments & Sharing:** Facebook-style 6-reaction picker (`Like`, `Love`, `Haha`, `Wow`, `Sad`, `Angry`) with reaction summary counts, nested comments, and post sharing with embedded original post cards.
- **Story Studio & Facebook-Style Story Viewer:** Direct photo/video upload, crop (`9:16`, `1:1`, `4:5`, `Orig`), zoom, rotate, draggable text overlays (colors, background pills, Neon/Outline/Bold effects), emoji stickers, 24h expiry, story reactions, DM replies, and permanent Story Highlights.
- **Facebook-Style Profile Page:** Cover photo banner, profile picture, Intro details (`Work`, `Education`, `Location`, `Hometown`, `Bio`), Featured Highlights, 3×3 Photos grid, and List/Grid post views.
- **Friends, Follow Requests, Notifications & Messenger:** Mutual friend requests (`Confirm`/`Delete`), private-account follow approvals (`Accept`/`Reject`), notifications bell with unread badge, and personal DM inbox/chat.
- **Pages & Groups:** Create and follow Facebook-style Pages; create, join, and post inside Public/Private Groups with a Members directory.
- **Custom Admin Control Center (`/admin`):** Light-gradient SaaS dashboard for platform metrics, user moderation (suspend/activate/promote/delete), and content moderation (posts, stories, comments).

---

## Tech Stack

- **Backend:** FastAPI, Uvicorn, Pydantic v2, Python-Jose (JWT), Bcrypt
- **Database:** PostgreSQL, SQLAlchemy 2.0 (Async + `asyncpg`), Alembic
- **Frontend & Admin UI:** HTML5, Tailwind CSS, Vanilla JavaScript, HTML5 Canvas (Story Studio)

---

## Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/Samarjitkashyp/kamrupa.git
   cd kamrupa
   ```

2. **Create and activate virtual environment**
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

3. **Configure environment variables**
   Copy `.env.example` to `.env` and update your PostgreSQL credentials and `SECRET_KEY`:
   ```env
   APP_NAME=Kamrupa
   DEBUG=True
   DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/kamrupa
   SECRET_KEY=change-this-super-secret-key-in-production
   ALGORITHM=HS256
   ACCESS_TOKEN_EXPIRE_MINUTES=60
   ```

4. **Create PostgreSQL database & run migrations**
   Create a database named `kamrupa` in PostgreSQL, then run:
   ```powershell
   alembic upgrade head
   ```

5. **Create an Admin user**
   ```powershell
   python create_admin.py admin admin@kamrupa.app admin123
   ```

6. **Start the server**
   ```powershell
   uvicorn app.main:app --reload
   ```

---

## URLs

- **Social Platform:** `http://127.0.0.1:8000/`
- **Admin Control Center:** `http://127.0.0.1:8000/admin`
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/health`
