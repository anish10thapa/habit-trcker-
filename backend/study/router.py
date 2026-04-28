from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from auth.utils import get_current_user
import config

router = APIRouter()


class StartSessionRequest(BaseModel):
    camera_used: bool = False


class EndSessionRequest(BaseModel):
    pass


@router.post("/start")
async def start_study_session(req: StartSessionRequest, current_user: dict = Depends(get_current_user)):
    """Start a new study session."""
    # Check for active sessions
    active = config.supabase_admin.table("study_sessions").select("id").eq(
        "user_id", current_user["id"]
    ).eq("status", "active").execute()

    if active.data:
        raise HTTPException(status_code=400, detail="You already have an active study session")

    session_data = {
        "user_id": current_user["id"],
        "started_at": datetime.utcnow().isoformat(),
        "camera_used": req.camera_used,
        "status": "active"
    }

    result = config.supabase_admin.table("study_sessions").insert(session_data).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to start session")

    return result.data[0]


@router.post("/{session_id}/end")
async def end_study_session(session_id: str, current_user: dict = Depends(get_current_user)):
    """End a study session and award XP."""
    result = config.supabase_admin.table("study_sessions").select("*").eq(
        "id", session_id
    ).eq("user_id", current_user["id"]).eq("status", "active").execute()

    if not result.data:
        raise HTTPException(status_code=404, detail="Active session not found")

    session = result.data[0]
    started_at = datetime.fromisoformat(session["started_at"].replace("Z", "+00:00"))
    ended_at = datetime.utcnow()
    duration = int((ended_at - started_at.replace(tzinfo=None)).total_seconds() / 60)

    # Get user multiplier
    user = config.supabase_admin.table("users").select("xp_multiplier, discipline_break_active").eq(
        "id", current_user["id"]
    ).execute()
    multiplier = float(user.data[0]["xp_multiplier"]) if user.data else 1.0
    if user.data and user.data[0].get("discipline_break_active"):
        multiplier *= 0.5

    # Calculate XP: 2 XP per minute, bonus for camera use
    xp_earned = int(duration * 2 * multiplier)
    if session.get("camera_used"):
        xp_earned = int(xp_earned * 1.2)  # 20% bonus for camera

    # Update session
    config.supabase_admin.table("study_sessions").update({
        "ended_at": ended_at.isoformat(),
        "duration_minutes": duration,
        "xp_earned": xp_earned,
        "status": "completed"
    }).eq("id", session_id).execute()

    # Award XP
    config.supabase_admin.table("xp_logs").insert({
        "user_id": current_user["id"],
        "amount": xp_earned,
        "source": "study",
        "source_id": session_id,
        "description": f"Study session: {duration} minutes"
    }).execute()

    return {
        "duration_minutes": duration,
        "xp_earned": xp_earned,
        "camera_bonus": session.get("camera_used", False),
        "message": f"Session complete! {duration} minutes, +{xp_earned} XP"
    }


@router.post("/{session_id}/pause")
async def pause_study_session(session_id: str, current_user: dict = Depends(get_current_user)):
    """Pause a study session."""
    config.supabase_admin.table("study_sessions").update({
        "status": "paused"
    }).eq("id", session_id).eq("user_id", current_user["id"]).execute()
    return {"message": "Session paused"}


@router.post("/{session_id}/resume")
async def resume_study_session(session_id: str, current_user: dict = Depends(get_current_user)):
    """Resume a paused study session."""
    config.supabase_admin.table("study_sessions").update({
        "status": "active"
    }).eq("id", session_id).eq("user_id", current_user["id"]).eq("status", "paused").execute()
    return {"message": "Session resumed"}


@router.get("/active")
async def get_active_session(current_user: dict = Depends(get_current_user)):
    """Get current active study session."""
    result = config.supabase_admin.table("study_sessions").select("*").eq(
        "user_id", current_user["id"]
    ).in_("status", ["active", "paused"]).execute()
    return result.data[0] if result.data else None


@router.get("/history")
async def get_study_history(current_user: dict = Depends(get_current_user)):
    """Get study session history."""
    result = config.supabase_admin.table("study_sessions").select("*").eq(
        "user_id", current_user["id"]
    ).eq("status", "completed").order("created_at", desc=True).limit(50).execute()
    return result.data or []
