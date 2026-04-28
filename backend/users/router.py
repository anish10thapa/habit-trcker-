from fastapi import APIRouter, Depends, HTTPException, Query
from auth.utils import get_current_user
from typing import Optional
import config
import math

router = APIRouter()

TITLES = {1:"Beginner",5:"Apprentice",10:"Rising Star",15:"Dedicated",20:"Warrior",25:"Champion",30:"Master",35:"Grand Master",40:"Legend",45:"Mythic",50:"Immortal"}

def get_title(level):
    title = "Beginner"
    for lv, t in TITLES.items():
        if level >= lv: title = t
    return title


@router.get("/profile/{user_id}")
async def get_public_profile(user_id: str, current_user: dict = Depends(get_current_user)):
    """Get a user's public profile (viewable by others)."""
    result = config.db_request("GET", "users",
        filters=f"?id=eq.{user_id}&select=id,name,avatar_url,xp,level,rank,streak,best_streak,discipline_score")
    if not result:
        raise HTTPException(status_code=404, detail="User not found")
    user = result[0] if isinstance(result, list) else result

    # Get badges
    badges = config.db_request("GET", "user_badges",
        filters=f"?user_id=eq.{user_id}&select=badge_id,earned_at") or []

    user["title"] = get_title(user["level"])
    user["badges_count"] = len(badges)
    user["is_self"] = user_id == current_user["id"]
    return user


def xp_for_level(level: int) -> int:
    return math.floor(100 * (1.5 ** (level - 1)))


def rank_for_level(level: int) -> str:
    if level >= 50: return "Legend"
    if level >= 30: return "Elite"
    if level >= 20: return "Gold"
    if level >= 10: return "Silver"
    return "Bronze"


@router.get("/stats")
async def get_user_stats(current_user: dict = Depends(get_current_user)):
    """Get current user stats."""
    result = config.db_request("GET", "users", filters=f"?id=eq.{current_user['id']}&select=*")
    if not result:
        raise HTTPException(status_code=404, detail="User not found")

    user = result[0] if isinstance(result, list) else result
    level = user["level"]
    xp = user["xp"]
    xp_needed = xp_for_level(level)
    xp_prev = xp_for_level(level - 1) if level > 1 else 0
    progress = min(100, ((xp - xp_prev) / max(1, xp_needed - xp_prev)) * 100)

    return {
        "xp": xp,
        "level": level,
        "rank": user["rank"],
        "streak": user["streak"],
        "best_streak": user["best_streak"],
        "discipline_score": float(user["discipline_score"]),
        "xp_next_level": xp_needed,
        "xp_progress_percent": round(progress, 1)
    }


@router.get("/leaderboard")
async def get_leaderboard(period: str = Query("weekly"), limit: int = Query(50), current_user: dict = Depends(get_current_user)):
    """Get leaderboard."""
    users = config.db_request("GET", "users",
        filters=f"?select=id,name,avatar_url,xp,level,rank,streak&order=xp.desc&limit={limit}")

    if not users:
        return []

    return [{
        **u,
        "position": i + 1,
        "is_current_user": u["id"] == current_user["id"]
    } for i, u in enumerate(users)]


@router.get("/global-stats")
async def get_global_stats(current_user: dict = Depends(get_current_user)):
    """Get global statistics: total users, user's rank, rank distribution, averages."""
    # Get ALL users ordered by XP
    all_users = config.db_request("GET", "users",
        filters="?select=id,xp,level,rank,streak&order=xp.desc") or []

    total_users = len(all_users)
    my_rank = 0
    my_xp = 0
    total_xp = 0
    rank_dist = {"Bronze": 0, "Silver": 0, "Gold": 0, "Elite": 0, "Legend": 0}
    level_dist = {}
    top_xp = all_users[0]["xp"] if all_users else 0
    streaks = []

    for i, u in enumerate(all_users):
        total_xp += u.get("xp", 0)
        streaks.append(u.get("streak", 0))
        r = u.get("rank", "Bronze")
        if r in rank_dist:
            rank_dist[r] += 1
        lv = u.get("level", 1)
        bucket = f"{((lv - 1) // 5) * 5 + 1}-{((lv - 1) // 5) * 5 + 5}"
        level_dist[bucket] = level_dist.get(bucket, 0) + 1
        if u["id"] == current_user["id"]:
            my_rank = i + 1
            my_xp = u.get("xp", 0)

    avg_xp = round(total_xp / max(total_users, 1))
    avg_streak = round(sum(streaks) / max(len(streaks), 1), 1)
    percentile = round(((total_users - my_rank) / max(total_users, 1)) * 100, 1) if my_rank > 0 else 0

    return {
        "total_users": total_users,
        "my_rank": my_rank,
        "my_xp": my_xp,
        "top_xp": top_xp,
        "avg_xp": avg_xp,
        "avg_streak": avg_streak,
        "percentile": percentile,
        "rank_distribution": rank_dist,
        "level_distribution": level_dist
    }


@router.get("/xp-history")
async def get_xp_history(days: int = Query(7), current_user: dict = Depends(get_current_user)):
    """Get XP history."""
    result = config.db_request("GET", "xp_logs",
        filters=f"?user_id=eq.{current_user['id']}&select=amount,source,description,created_at&order=created_at.desc&limit=100")
    return result or []


@router.get("/habit-stats")
async def get_habit_stats(current_user: dict = Depends(get_current_user)):
    """Get habit statistics."""
    # Get habit logs for last 7 days
    logs = config.db_request("GET", "habit_logs",
        filters=f"?user_id=eq.{current_user['id']}&select=completed,missed,log_date&order=log_date.desc&limit=100")

    daily = {}
    for log in (logs or []):
        d = log["log_date"]
        if d not in daily:
            daily[d] = {"completed": 0, "missed": 0}
        if log["completed"]:
            daily[d]["completed"] += 1
        if log["missed"]:
            daily[d]["missed"] += 1

    # Get habit type distribution
    habits = config.db_request("GET", "habits",
        filters=f"?user_id=eq.{current_user['id']}&is_active=eq.true&select=type")

    dist = {"study": 0, "normal": 0, "simple": 0}
    for h in (habits or []):
        t = h["type"]
        if t in dist:
            dist[t] += 1

    return {"daily_completion": daily, "type_distribution": dist}


@router.get("/search")
async def search_users(q: str = Query(...), current_user: dict = Depends(get_current_user)):
    """Search users by name or WhatsApp number."""
    # Search by name (ilike)
    results = config.db_request("GET", "users",
        filters=f"?or=(name.ilike.%25{q}%25,whatsapp_number.ilike.%25{q}%25)&select=id,name,avatar_url,level,rank&limit=10")

    # Exclude self
    return [u for u in (results or []) if u["id"] != current_user["id"]]

