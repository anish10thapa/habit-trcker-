from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timedelta
from auth.utils import get_current_user
import config
import random

router = APIRouter()


RECOVERY_TEMPLATES = {
    "physical": [
        {"title": "20 Push-ups", "description": "Complete 20 push-ups with proper form"},
        {"title": "30 Squats", "description": "Complete 30 squats"},
        {"title": "10 Chin-ups", "description": "Complete 10 chin-ups or pull-ups"},
        {"title": "Plank 2 min", "description": "Hold a plank for 2 minutes"},
        {"title": "Jump Rope 5 min", "description": "Jump rope for 5 minutes"},
    ],
    "study": [
        {"title": "30-min Study Sprint", "description": "Complete a focused 30-minute study session"},
        {"title": "Summary Notes", "description": "Write summary notes on a topic you studied recently"},
        {"title": "Practice Problems", "description": "Solve 10 practice problems in any subject"},
        {"title": "Read & Review", "description": "Read a chapter and write key takeaways"},
    ],
    "retry": [
        {"title": "Complete All Today's Habits", "description": "Finish every habit assigned for today"},
        {"title": "Double Duration", "description": "Complete a study habit with double the normal time"},
        {"title": "Perfect Day", "description": "Achieve a perfect day with 100% completion"},
    ]
}


class RecoveryChallengeRequest(BaseModel):
    category: str  # physical, study, retry


@router.get("/score")
async def get_discipline_score(current_user: dict = Depends(get_current_user)):
    """Get detailed discipline score breakdown."""
    user = config.supabase_admin.table("users").select(
        "discipline_score, discipline_break_active, discipline_break_start, streak, consecutive_miss_days, xp_multiplier"
    ).eq("id", current_user["id"]).execute()

    if not user.data:
        raise HTTPException(status_code=404, detail="User not found")

    u = user.data[0]

    # Calculate completion rate (last 7 days)
    from_date = (datetime.utcnow() - timedelta(days=7)).date().isoformat()
    logs = config.supabase_admin.table("habit_logs").select("completed").eq(
        "user_id", current_user["id"]
    ).gte("log_date", from_date).execute()

    total_logs = len(logs.data or [])
    completed_logs = sum(1 for l in (logs.data or []) if l.get("completed"))
    completion_rate = (completed_logs / total_logs * 100) if total_logs > 0 else 100

    return {
        "discipline_score": float(u["discipline_score"]),
        "discipline_break_active": u["discipline_break_active"],
        "discipline_break_start": u.get("discipline_break_start"),
        "streak": u["streak"],
        "consecutive_miss_days": u["consecutive_miss_days"],
        "completion_rate_7d": round(completion_rate, 1),
        "xp_multiplier": float(u["xp_multiplier"])
    }


@router.post("/check-break")
async def check_discipline_break(current_user: dict = Depends(get_current_user)):
    """Check if discipline break should be triggered."""
    user = config.supabase_admin.table("users").select(
        "consecutive_miss_days, discipline_break_active"
    ).eq("id", current_user["id"]).execute()

    if not user.data:
        return {"break_active": False}

    u = user.data[0]

    if u.get("discipline_break_active"):
        return {"break_active": True, "message": "Discipline break already active"}

    # Trigger if 3+ consecutive miss days
    if u.get("consecutive_miss_days", 0) >= 3:
        config.supabase_admin.table("users").update({
            "discipline_break_active": True,
            "discipline_break_start": datetime.utcnow().isoformat(),
            "xp_multiplier": 0.5  # 50% XP reduction
        }).eq("id", current_user["id"]).execute()

        config.supabase_admin.table("notifications").insert({
            "user_id": current_user["id"],
            "type": "challenge",
            "title": "⚠️ Discipline Break!",
            "body": "You've missed habits for 3 consecutive days. XP gain reduced 50%, rewards disabled. Complete a recovery challenge to restore!"
        }).execute()

        return {
            "break_active": True,
            "message": "Discipline break triggered! Complete a recovery challenge to restore your status."
        }

    return {"break_active": False}


@router.post("/recovery/create")
async def create_recovery_challenge(
    req: RecoveryChallengeRequest,
    current_user: dict = Depends(get_current_user)
):
    """Create a recovery challenge."""
    if req.category not in RECOVERY_TEMPLATES:
        raise HTTPException(status_code=400, detail="Category must be: physical, study, or retry")

    # Pick random template
    template = random.choice(RECOVERY_TEMPLATES[req.category])

    challenge = config.supabase_admin.table("recovery_challenges").insert({
        "user_id": current_user["id"],
        "category": req.category,
        "title": template["title"],
        "description": template["description"],
        "discipline_restore": 15.0,
        "xp_reward": 30
    }).execute()

    return challenge.data[0] if challenge.data else {}


@router.post("/recovery/{challenge_id}/complete")
async def complete_recovery_challenge(challenge_id: str, current_user: dict = Depends(get_current_user)):
    """Complete a recovery challenge."""
    challenge = config.supabase_admin.table("recovery_challenges").select("*").eq(
        "id", challenge_id
    ).eq("user_id", current_user["id"]).eq("completed", False).execute()

    if not challenge.data:
        raise HTTPException(status_code=404, detail="Challenge not found or already completed")

    c = challenge.data[0]

    # Mark completed
    config.supabase_admin.table("recovery_challenges").update({
        "completed": True,
        "completed_at": datetime.utcnow().isoformat()
    }).eq("id", challenge_id).execute()

    # Restore discipline score
    user = config.supabase_admin.table("users").select("discipline_score").eq("id", current_user["id"]).execute()
    current_score = float(user.data[0]["discipline_score"]) if user.data else 50
    new_score = min(100, current_score + float(c["discipline_restore"]))

    update_data = {"discipline_score": new_score}

    # If score back to decent level, lift discipline break
    if new_score >= 60:
        update_data["discipline_break_active"] = False
        update_data["discipline_break_start"] = None
        update_data["xp_multiplier"] = 1.0
        update_data["consecutive_miss_days"] = 0

    config.supabase_admin.table("users").update(update_data).eq("id", current_user["id"]).execute()

    # Award comeback XP
    xp_amount = c.get("xp_reward", 30)
    if update_data.get("discipline_break_active") is False:
        xp_amount += 50  # Comeback bonus

    config.supabase_admin.table("xp_logs").insert({
        "user_id": current_user["id"],
        "amount": xp_amount,
        "source": "recovery",
        "source_id": challenge_id,
        "description": f"Recovery: {c['title']}" + (" + Comeback bonus!" if xp_amount > c.get("xp_reward", 30) else "")
    }).execute()

    return {
        "discipline_score": new_score,
        "xp_earned": xp_amount,
        "break_lifted": update_data.get("discipline_break_active") is False,
        "message": "Recovery challenge completed!"
    }


@router.get("/recovery/active")
async def get_active_recovery_challenges(current_user: dict = Depends(get_current_user)):
    """Get active (incomplete) recovery challenges."""
    result = config.supabase_admin.table("recovery_challenges").select("*").eq(
        "user_id", current_user["id"]
    ).eq("completed", False).order("created_at", desc=True).execute()
    return result.data or []


@router.get("/daily-challenge")
async def get_daily_challenge(current_user: dict = Depends(get_current_user)):
    """Get or create today's daily challenge."""
    today = datetime.utcnow().date().isoformat()

    existing = config.supabase_admin.table("daily_challenges").select("*").eq(
        "user_id", current_user["id"]
    ).eq("challenge_date", today).execute()

    if existing.data:
        return existing.data[0]

    # Create new daily challenge
    challenges = [
        {"title": "Study Power Hour", "description": "Complete a 1-hour study session", "xp_reward": 40},
        {"title": "Habit Hero", "description": "Complete all your habits before 6 PM", "xp_reward": 35},
        {"title": "Social Butterfly", "description": "Send an encouraging message to a friend", "xp_reward": 15},
        {"title": "Quick Review", "description": "Review notes from your last study session", "xp_reward": 20},
        {"title": "Board Master", "description": "Create a practice board and save it", "xp_reward": 15},
        {"title": "Battle Ready", "description": "Challenge a friend to a battle", "xp_reward": 25},
    ]

    challenge = random.choice(challenges)
    result = config.supabase_admin.table("daily_challenges").insert({
        "user_id": current_user["id"],
        "title": challenge["title"],
        "description": challenge["description"],
        "xp_reward": challenge["xp_reward"],
        "challenge_date": today
    }).execute()

    return result.data[0] if result.data else challenge


@router.post("/daily-challenge/{challenge_id}/complete")
async def complete_daily_challenge(challenge_id: str, current_user: dict = Depends(get_current_user)):
    """Complete a daily challenge."""
    challenge = config.supabase_admin.table("daily_challenges").select("*").eq(
        "id", challenge_id
    ).eq("user_id", current_user["id"]).eq("completed", False).execute()

    if not challenge.data:
        raise HTTPException(status_code=404, detail="Challenge not found or completed")

    c = challenge.data[0]

    config.supabase_admin.table("daily_challenges").update({
        "completed": True
    }).eq("id", challenge_id).execute()

    config.supabase_admin.table("xp_logs").insert({
        "user_id": current_user["id"],
        "amount": c["xp_reward"],
        "source": "challenge",
        "description": f"Daily challenge: {c['title']}"
    }).execute()

    return {"xp_earned": c["xp_reward"], "message": f"Challenge completed! +{c['xp_reward']} XP"}
