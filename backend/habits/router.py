from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, date
from auth.utils import get_current_user
from habits.xp import calculate_habit_xp, calculate_streak_bonus
from ai_helper.router import classify_habit_locally
import json
import re
import config

router = APIRouter()


class CreateHabitRequest(BaseModel):
    title: str
    description: Optional[str] = ""
    type: str = "auto"
    frequency: str = "daily"
    target_duration: Optional[int] = None
    time_of_day: Optional[str] = "any"
    start_time: Optional[str] = None
    end_time: Optional[str] = None


class CompleteHabitRequest(BaseModel):
    duration_minutes: Optional[int] = 0


@router.get("/")
async def get_habits(active_only: bool = Query(True), current_user: dict = Depends(get_current_user)):
    """Get all habits for the current user."""
    filters = f"?user_id=eq.{current_user['id']}&select=*&order=created_at.desc&limit=10000"
    if active_only:
        filters += "&is_active=eq.true"

    habits = config.db_request("GET", "habits", filters=filters)

    # Check today's completion status + time window status
    today = str(date.today())
    now_time = datetime.now().time()

    for habit in (habits or []):
        logs = config.db_request("GET", "habit_logs",
            filters=f"?habit_id=eq.{habit['id']}&log_date=eq.{today}&select=completed")
        is_completed = bool(logs and logs[0].get("completed"))
        habit["today_status"] = {"completed": is_completed}

        # Check if time window has expired (mark as missed/undone)
        desc = habit.get("description", "")
        time_match = re.search(r"\[TIME:(\d{2}:\d{2})-(\d{2}:\d{2})\]", desc)
        if time_match and not is_completed:
            end_time_obj = datetime.strptime(time_match.group(2), "%H:%M").time()
            start_time_obj = datetime.strptime(time_match.group(1), "%H:%M").time()
            # Check if time window has passed
            if start_time_obj <= end_time_obj:
                expired = now_time > end_time_obj
            else:
                expired = end_time_obj < now_time < start_time_obj
            habit["today_status"]["expired"] = expired
            habit["today_status"]["window_start"] = time_match.group(1)
            habit["today_status"]["window_end"] = time_match.group(2)
        else:
            habit["today_status"]["expired"] = False

        # Calculate XP reward
        habit["xp_reward"] = calculate_habit_xp(habit["type"], habit.get("target_duration") or 0)

    return habits or []


@router.post("/")
async def create_habit(req: CreateHabitRequest, current_user: dict = Depends(get_current_user)):
    """Create a new habit."""
    habit_type = req.type
    xp_reward = 15

    if habit_type == "auto":
        # Instant local classification (no AI call — lightning fast)
        result = classify_habit_locally(req.title, req.description or "", req.target_duration)
        habit_type = result["type"]
        xp_reward = result["xp"]
    else:
        xp_reward = calculate_habit_xp(req.type, req.target_duration or 0)

    final_desc = req.description or ""
    
    if req.time_of_day == "exact" and req.start_time and req.end_time:
        time_badge = f"[TIME:{req.start_time}-{req.end_time}]"
        final_desc = f"{time_badge} {final_desc}".strip()
    elif req.time_of_day and req.time_of_day.lower() not in ["any", "exact"]:
        time_badge = f"[{req.time_of_day.upper()}]"
        final_desc = f"{time_badge} {final_desc}".strip()
        req.title = f"{time_badge} {req.title}"

    habit_data = {
        "user_id": current_user["id"],
        "title": req.title,
        "description": final_desc,
        "type": habit_type,
        "frequency": req.frequency,
        "target_duration": req.target_duration,
        "xp_reward": xp_reward,
        "is_active": True
    }

    result = config.db_request("POST", "habits", body=habit_data)
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create habit")

    return result[0] if isinstance(result, list) else result


@router.post("/{habit_id}/complete")
async def complete_habit(habit_id: str, req: CompleteHabitRequest, current_user: dict = Depends(get_current_user)):
    """Complete a habit and earn XP."""
    # Get habit
    habits = config.db_request("GET", "habits", filters=f"?id=eq.{habit_id}&user_id=eq.{current_user['id']}&select=*")
    if not habits:
        raise HTTPException(status_code=404, detail="Habit not found")
    habit = habits[0] if isinstance(habits, list) else habits

    # Enforce exact time window if present
    import re
    desc = habit.get("description", "")
    time_match = re.search(r"\[TIME:(\d{2}:\d{2})-(\d{2}:\d{2})\]", desc)
    if time_match:
        start_str, end_str = time_match.group(1), time_match.group(2)
        now_time = datetime.now().time()
        start_time_obj = datetime.strptime(start_str, "%H:%M").time()
        end_time_obj = datetime.strptime(end_str, "%H:%M").time()
        
        if start_time_obj <= end_time_obj:
            if not (start_time_obj <= now_time <= end_time_obj):
                raise HTTPException(status_code=400, detail=f"Cannot complete. This habit must be done exactly between {start_str} and {end_str}.")
        else:
            if not (now_time >= start_time_obj or now_time <= end_time_obj):
                raise HTTPException(status_code=400, detail=f"Cannot complete. This habit must be done exactly between {start_str} and {end_str}.")

    # Check if already completed today
    today = str(date.today())
    existing = config.db_request("GET", "habit_logs",
        filters=f"?habit_id=eq.{habit_id}&log_date=eq.{today}&completed=eq.true&select=id")
    if existing:
        raise HTTPException(status_code=400, detail="Already completed today")

    # Calculate XP
    duration = req.duration_minutes or 0
    xp_earned = calculate_habit_xp(habit["type"], duration)

    # Get user for streak bonus
    users = config.db_request("GET", "users", filters=f"?id=eq.{current_user['id']}&select=streak,xp_multiplier")
    user = users[0] if users else {"streak": 0, "xp_multiplier": 1.0}
    streak_bonus = calculate_streak_bonus(user.get("streak", 0))
    xp_earned += streak_bonus
    xp_earned = int(xp_earned * float(user.get("xp_multiplier", 1.0)))

    # Create habit log
    config.db_request("POST", "habit_logs", body={
        "habit_id": habit_id,
        "user_id": current_user["id"],
        "completed": True,
        "duration_minutes": duration,
        "xp_earned": xp_earned,
        "completed_at": datetime.utcnow().isoformat(),
        "log_date": today
    })

    # Log XP
    config.db_request("POST", "xp_logs", body={
        "user_id": current_user["id"],
        "amount": xp_earned,
        "source": "habit",
        "source_id": habit_id,
        "description": f"Completed: {habit['title']}"
    })

    # Update streak
    yesterday = str(date.today().replace(day=date.today().day - 1)) if date.today().day > 1 else str(date.today())
    streak = user.get("streak", 0) + 1
    update = {
        "streak": streak,
        "last_habit_date": today,
        "consecutive_miss_days": 0
    }
    if streak > user.get("best_streak", 0):
        update["best_streak"] = streak
    config.db_request("PATCH", "users", body=update, filters=f"?id=eq.{current_user['id']}")

    # Check for perfect day
    all_habits = config.db_request("GET", "habits",
        filters=f"?user_id=eq.{current_user['id']}&is_active=eq.true&frequency=eq.daily&select=id")
    all_completed = True
    for h in (all_habits or []):
        log = config.db_request("GET", "habit_logs",
            filters=f"?habit_id=eq.{h['id']}&log_date=eq.{today}&completed=eq.true&select=id")
        if not log:
            all_completed = False
            break

    if all_completed and all_habits:
        perfect_bonus = 20 + len(all_habits) * 3
        config.db_request("POST", "xp_logs", body={
            "user_id": current_user["id"],
            "amount": perfect_bonus,
            "source": "bonus",
            "description": f"Perfect day! All {len(all_habits)} habits completed"
        })
        xp_earned += perfect_bonus

    return {
        "message": f"Habit completed! +{xp_earned} XP",
        "xp_earned": xp_earned,
        "streak_bonus": streak_bonus
    }


@router.delete("/{habit_id}")
async def delete_habit(habit_id: str, current_user: dict = Depends(get_current_user)):
    """Delete (deactivate) a habit."""
    config.db_request("PATCH", "habits", body={"is_active": False},
        filters=f"?id=eq.{habit_id}&user_id=eq.{current_user['id']}")
    return {"message": "Habit deleted"}
