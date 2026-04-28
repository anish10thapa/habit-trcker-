from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from auth.router import router as auth_router
from users.router import router as users_router
from habits.router import router as habits_router
from study.router import router as study_router
from calendar_mod.router import router as calendar_router
from social.router import router as social_router
from rewards.router import router as rewards_router
from ai_helper.router import router as ai_router
from discipline.router import router as discipline_router
from notifications.router import router as notifications_router
from boards.router import router as boards_router

app = FastAPI(
    title="HimR API",
    description="Full-stack productivity & habit tracking platform",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount all routers
app.include_router(auth_router, prefix="/api/auth", tags=["Authentication"])
app.include_router(users_router, prefix="/api/users", tags=["Users"])
app.include_router(habits_router, prefix="/api/habits", tags=["Habits"])
app.include_router(study_router, prefix="/api/study", tags=["Study"])
app.include_router(calendar_router, prefix="/api/calendar", tags=["Calendar"])
app.include_router(social_router, prefix="/api/social", tags=["Social"])
app.include_router(rewards_router, prefix="/api/rewards", tags=["Rewards"])
app.include_router(ai_router, prefix="/api/ai", tags=["AI Helper"])
app.include_router(discipline_router, prefix="/api/discipline", tags=["Discipline"])
app.include_router(notifications_router, prefix="/api/notifications", tags=["Notifications"])
app.include_router(boards_router, prefix="/api/boards", tags=["Boards"])

@app.get("/health")
async def health_check():
    return {"status": "ok", "app": "HimR", "version": "1.0.0"}

@app.get("/")
async def root():
    return {"message": "Welcome to HimR API. Visit /docs for API documentation."}
