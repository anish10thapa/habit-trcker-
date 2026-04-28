# HimR — Full-Stack Productivity & Habit Tracking Platform

A production-ready, AI-powered habit tracking and productivity web application with gamification, social features, and real-time capabilities.

## 🚀 Tech Stack

- **Frontend**: HTML, CSS, JavaScript (modular)
- **Backend**: Python (FastAPI)
- **Database**: Supabase (PostgreSQL + Realtime + Storage)
- **Charts**: Chart.js
- **Camera**: WebRTC

## 📁 Project Structure

```
Himr/
├── backend/                    # Python FastAPI backend
│   ├── main.py                # App entry point
│   ├── config.py              # Supabase & environment config
│   ├── requirements.txt       # Python dependencies
│   ├── .env.example           # Environment template
│   ├── auth/                  # Authentication (JWT, signup, login)
│   ├── users/                 # User stats, leaderboard, search
│   ├── habits/                # Habit CRUD, XP engine
│   ├── study/                 # Study sessions with timer
│   ├── calendar_mod/          # Calendar events, heatmap
│   ├── social/                # Friends, battles, chat
│   ├── rewards/               # Rewards & badges system
│   ├── ai_helper/             # AI assistant (pluggable)
│   ├── discipline/            # Discipline score, recovery
│   ├── notifications/         # Notification system
│   └── boards/                # Drawing board sessions
├── frontend/                  # Static frontend
│   ├── index.html             # Auth page (login/signup)
│   ├── dashboard.html         # Main dashboard with charts
│   ├── habits.html            # Habit management
│   ├── calendar.html          # Calendar view
│   ├── ai-helper.html         # AI chat interface
│   ├── study-zone.html        # Study timer + WebRTC camera
│   ├── boards.html            # Drawing board
│   ├── friends.html           # Friends & battles
│   ├── chat.html              # Real-time messaging
│   ├── profile.html           # Profile & settings
│   ├── css/                   # Stylesheets (design system)
│   ├── js/                    # JavaScript modules
│   └── assets/                # Static assets
├── database/
│   └── schema.sql             # Full PostgreSQL schema + RLS
└── README.md
```

## ⚙️ Setup

### 1. Database (Supabase)

1. Create a project at [supabase.com](https://supabase.com)
2. Go to SQL Editor and run `database/schema.sql`
3. Go to Storage and create a bucket named `avatars` (public)
4. Copy your Project URL and Anon Key

### 2. Backend

```bash
cd backend

# Create .env from template
cp .env.example .env
# Edit .env with your Supabase credentials

# Install dependencies
pip install -r requirements.txt

# Run server
uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
# Serve frontend (any static server)
cd frontend

# Option 1: Python
python -m http.server 3000

# Option 2: VS Code Live Server

# Option 3: Node
npx serve .
```

### 4. Configuration

Edit `frontend/js/config.js` with your:
- API base URL (default: `http://localhost:8000/api`)
- Supabase URL
- Supabase Anon Key

## 🎮 Features

| System | Description |
|--------|-------------|
| 🔐 Auth | JWT-based signup/login with WhatsApp number |
| ✅ Habits | Daily/weekly habits with study/normal/simple types |
| ⚡ XP & Levels | Exponential leveling with rank system |
| 📊 Dashboard | 4 chart types + heatmap + leaderboard |
| 📅 Calendar | Interactive month view with event management |
| 🤖 AI Helper | Chat interface with math/science/quiz support |
| 📚 Study Zone | Timer with WebRTC camera + XP rewards |
| 🎨 Boards | Canvas drawing with pen/shapes/eraser |
| 👥 Friends | Add friends, view stats, real-time updates |
| ⚔️ Battles | Timer-based competitions with camera |
| 💬 Chat | Real-time messaging with Supabase |
| 🎁 Rewards | Virtual + real-life rewards with cooldowns |
| 🏅 Badges | Level & streak-based achievement badges |
| 💪 Discipline | Score tracking with recovery challenges |
| 🔔 Notifications | Real-time notification system |

## 📐 XP Formula

```
XP_required = 100 × (1.5 ^ (level - 1))

Study habits:  2 XP × minutes
Normal habits: 15 XP base
Simple habits: 5 XP base

Streak bonuses: +5 to +50 XP
Perfect day:    +20 XP + 3 per habit
Camera bonus:   +20% XP
```

## 🏆 Rank System

| Level | Rank |
|-------|------|
| 1-9   | Bronze |
| 10-19 | Silver |
| 20-29 | Gold |
| 30-49 | Elite |
| 50+   | Legend |

## 🔒 Security

- Passwords hashed with bcrypt
- JWT token authentication
- Row Level Security (RLS) on all tables
- Users can only access their own data
- Friends have limited access to each other's stats
