# Kamrupa — Backend & Web Platform

> Full-stack social media backend and web client built with **FastAPI**, **PostgreSQL**, **SQLAlchemy (Async)**, and **React**.

---

## Ecosystem

| Component | Stack | Repository |
| :--- | :--- | :--- |
| **Backend API & Web App** | FastAPI, PostgreSQL, React, Vite, Tailwind | [`Samarjitkashyp/kamrupa`](https://github.com/Samarjitkashyp/kamrupa) *(this repo)* |
| **Mobile App (Android / iOS)** | Flutter, Dart, Material 3, Video Player, `fl_chart` | [`Samarjitkashyp/kamrupa-mobile-app`](https://github.com/Samarjitkashyp/kamrupa-mobile-app) |

Both clients share the same REST API, JWT authentication, media storage, and PostgreSQL database in real time.

---

## Architecture

```text
React Web Client (Vite) ──┐
                          ├──▶ FastAPI REST API (uvicorn :8000) ──▶ PostgreSQL (Async SQLAlchemy)
Flutter Mobile App ───────┘              │
                                         └──▶ Local Media & FFmpeg Pipeline (/uploads)
```

---

## Core Capabilities

- **Identity & Onboarding:** JWT auth (`bcrypt`), 4-step registration with auto-generated unique usernames, and public/private account visibility.
- **Feed, Reels & Media Pipeline:** Posts, Reels, hashtags, `FFmpeg` 30-second video auto-trimming, 6-reaction picker, nested comments, saves, and shares.
- **Ephemeral Stories & Music:** 12-hour story lifecycle, archive/highlight & delete endpoints, Story Studio canvas, iTunes music search (`GET /posts/music`), and server-side `FFmpeg` audio-visual merge (`POST /posts/stories/merge-music`).
- **Social Graph & Messaging:** Friend requests, private-account follow approvals, notifications, and 1:1 direct messaging.
- **Communities:** Pages (follow/post) and Groups (4-step creation wizard, public/private access, member roles, media gallery).
- **Analytics & Moderation:** Creator Analytics (daily/weekly/monthly views, location breakdown, engagement logs) and `/admin` control center.

---

## Quick Start

### 1. Prerequisites
- Python `3.11+`
- PostgreSQL `15+`
- Node.js `20+`
- `ffmpeg` on system `PATH` *(required for story video trimming and music merging)*

### 2. Backend Setup
```bash
git clone https://github.com/Samarjitkashyp/kamrupa.git
cd kamrupa

python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Windows PowerShell
pip install -r requirements.txt
```

Create `.env` from `.env.example`:
```env
APP_NAME=Kamrupa
DEBUG=True
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/kamrupa
SECRET_KEY=replace-with-a-strong-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=43200
```

Run migrations and create an admin account:
```bash
alembic upgrade head
python create_admin.py admin admin@kamrupa.app admin123
```

### 3. Build Web Frontend & Start Server
```bash
cd frontend
npm install
npm run build
cd ..

# Bind to 0.0.0.0 so local LAN devices (Flutter mobile app) can connect
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

---

## Service Endpoints

| Surface | URL |
| :--- | :--- |
| **Web Application** | `http://127.0.0.1:8000/` |
| **Admin Control Center** | `http://127.0.0.1:8000/admin` |
| **OpenAPI / Swagger Docs** | `http://127.0.0.1:8000/docs` |
| **Health Check** | `http://127.0.0.1:8000/health` |

---

## Repository Layout

```text
kamrupa/
├── alembic/              # Database schema migrations
├── app/
│   ├── core/             # Config, security, JWT dependencies
│   ├── db/               # Async SQLAlchemy models & session
│   ├── routers/          # auth, users, posts, communities, chat, admin
│   └── schemas/          # Pydantic v2 request/response schemas
├── frontend/             # React + TypeScript + Vite web application
├── create_admin.py       # CLI admin bootstrapper
└── requirements.txt
```

---

## Mobile Client

To run the native mobile client connected to this backend, see **[kamrupa-mobile-app](https://github.com/Samarjitkashyp/kamrupa-mobile-app)**.
