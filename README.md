# Kamrupa — Social Media Platform

**Kamrupa** is a full-stack social media platform combining **Facebook's** community & social graph features (Posts, 6-Reaction Picker, Save & Share, Pages, Groups with a 4-step Creation Wizard, Friend Requests, Profile Cover/Avatar Management) with **Instagram's** visual experience (24h Stories, Story Studio with Crop/Rotate/Zoom/Text Styling, Highlights, Reels, Private Account Follow Approvals) and a **Creator Analytics Dashboard**, built with **FastAPI**, **React + Vite + Tailwind CSS**, **PostgreSQL**, **SQLAlchemy (Async)**, and **Alembic**.

---

## Features

- **Landing Page & 4-Step Registration:** Assam-inspired landing page with dark gradient overlay, Login, and a 4-step Registration wizard (Profile Photo & Full Name with auto-generated unique username, Personal Details, Location/Mobile, Email/Postal Code).
- **Feed, Reels & Saved Posts:** Create/edit/delete Text, Photo, Video, and Reel posts with `Public`, `Friends`, or `Only me` visibility, clickable `#hashtags`, clean video playback without native control bars, and a 3-dot post menu (`Save`, `Share`, `Copy Link`, `Edit`, `Delete`).
- **Reactions, Comments & Sharing:** Facebook-style 6-reaction picker (`Like`, `Love`, `Haha`, `Wow`, `Sad`, `Angry`) with summary counts, nested comments, and post sharing with embedded original post cards.
- **Story Studio & Story Viewer:** Photo/video upload, crop (`9:16`, `1:1`, `4:5`, `Orig`), zoom, rotate, draggable text overlays (colors, background pills, Neon/Outline/Bold styles), 24h expiry, story reactions, DM replies, and permanent Story Highlights.
- **Facebook-Style Profile Page:** Cover photo & profile picture upload/replace/delete via direct file picker, Intro details (`Work`, `Education`, `Location`, `Hometown`, `Bio`), Featured Highlights, Photos grid, Reels tab, and Friends tab.
- **Creator Analytics Dashboard:** Interactive charts for Day-wise, Week-wise, and Month-wise post views, Location-wise views, and detailed Likes, Comments, and Shares activity logs.
- **Friends, Notifications & Messenger:** Mutual friend requests (`Confirm`/`Delete`), private-account follow approvals (`Accept`/`Reject`), notifications bell with unread badge, and real-time DM inbox/chat.
- **Pages & Groups:** Create and follow Pages; create Groups via a 4-step wizard (Photo & Name, Category & Description, Public/Private, Cover Picture), join/leave groups, and post inside Group discussions.
- **Admin Control Center (`/admin`):** Platform metrics, user moderation (suspend/activate/promote/delete), and content moderation (posts, stories, comments).

---

## Tech Stack

- **Backend:** FastAPI, Uvicorn, Pydantic v2, Python-Jose (JWT), Bcrypt
- **Database:** PostgreSQL, SQLAlchemy 2.0 (Async + `asyncpg`), Alembic
- **Web Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons, Recharts, HTML5 Canvas (Story Studio)

---

## Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/Samarjitkashyp/kamrupa.git
   cd kamrupa
   ```

2. **Create and activate Python virtual environment**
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

5. **Build the React frontend**
   ```powershell
   cd frontend
   npm install
   npm run build
   cd ..
   ```

6. **Create an Admin user**
   ```powershell
   python create_admin.py admin admin@kamrupa.app admin123
   ```

7. **Start the server**
   ```powershell
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```

---

## URLs

- **Social Platform:** `http://127.0.0.1:8000/`
- **Admin Control Center:** `http://127.0.0.1:8000/admin`
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/health`
