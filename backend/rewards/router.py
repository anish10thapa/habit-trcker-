from fastapi import APIRouter, Depends, HTTPException
from auth.utils import get_current_user
from datetime import datetime, timedelta
import config

router = APIRouter()


@router.get("/available")
async def get_available_rewards(current_user: dict = Depends(get_current_user)):
    """Get all available rewards with claimed status."""
    user = config.supabase_admin.table("users").select("level").eq("id", current_user["id"]).execute()
    user_level = user.data[0]["level"] if user.data else 1

    rewards = config.supabase_admin.table("rewards").select("*").eq("is_active", True).lte(
        "level_required", user_level
    ).execute()

    # Check which rewards were recently claimed (within cooldown)
    for r in (rewards.data or []):
        r["claimed"] = False
        if r.get("cooldown_hours", 0) > 0:
            cooldown_since = (datetime.utcnow() - timedelta(hours=r["cooldown_hours"])).isoformat()
            recent = config.supabase_admin.table("reward_logs").select("id").eq(
                "user_id", current_user["id"]
            ).eq("reward_id", r["id"]).gte("claimed_at", cooldown_since).execute()
            if recent.data:
                r["claimed"] = True
        else:
            # One-time rewards: check if ever claimed
            ever = config.supabase_admin.table("reward_logs").select("id").eq(
                "user_id", current_user["id"]
            ).eq("reward_id", r["id"]).execute()
            if ever.data:
                r["claimed"] = True

    return rewards.data or []


@router.post("/{reward_id}/claim")
async def claim_reward(reward_id: str, current_user: dict = Depends(get_current_user)):
    """Claim a reward with cooldown check."""
    # Check discipline break
    user = config.supabase_admin.table("users").select(
        "level, discipline_break_active"
    ).eq("id", current_user["id"]).execute()

    if user.data and user.data[0].get("discipline_break_active"):
        raise HTTPException(status_code=403, detail="Rewards disabled during discipline break")

    # Get reward
    reward = config.supabase_admin.table("rewards").select("*").eq("id", reward_id).execute()
    if not reward.data:
        raise HTTPException(status_code=404, detail="Reward not found")
    
    r = reward.data[0]
    user_level = user.data[0]["level"] if user.data else 1

    if user_level < r["level_required"]:
        raise HTTPException(status_code=403, detail=f"Requires level {r['level_required']}")

    # Check cooldown
    if r["cooldown_hours"] > 0:
        cooldown_since = (datetime.utcnow() - timedelta(hours=r["cooldown_hours"])).isoformat()
        recent = config.supabase_admin.table("reward_logs").select("id").eq(
            "user_id", current_user["id"]
        ).eq("reward_id", reward_id).gte("claimed_at", cooldown_since).execute()

        if recent.data:
            raise HTTPException(status_code=429, detail=f"Cooldown active. Wait {r['cooldown_hours']}h between claims")

    # Create reward log
    expires_at = None
    if r.get("duration_minutes"):
        expires_at = (datetime.utcnow() + timedelta(minutes=r["duration_minutes"])).isoformat()

    config.supabase_admin.table("reward_logs").insert({
        "user_id": current_user["id"],
        "reward_id": reward_id,
        "expires_at": expires_at
    }).execute()

    # Notification
    config.supabase_admin.table("notifications").insert({
        "user_id": current_user["id"],
        "type": "reward",
        "title": "Reward Claimed!",
        "body": f"You claimed: {r['title']}"
    }).execute()

    return {"message": f"Claimed: {r['title']}", "expires_at": expires_at}


@router.get("/claimed")
async def get_claimed_rewards(current_user: dict = Depends(get_current_user)):
    """Get user's claimed rewards."""
    result = config.supabase_admin.table("reward_logs").select(
        "*, reward:rewards(*)"
    ).eq("user_id", current_user["id"]).order("claimed_at", desc=True).limit(50).execute()
    return result.data or []


@router.post("/claimed/{log_id}/use")
async def use_reward(log_id: str, current_user: dict = Depends(get_current_user)):
    """Mark a claimed reward as used."""
    log = config.supabase_admin.table("reward_logs").select("*").eq(
        "id", log_id
    ).eq("user_id", current_user["id"]).execute()

    if not log.data:
        raise HTTPException(status_code=404, detail="Reward log not found")

    l = log.data[0]
    if l.get("used"):
        raise HTTPException(status_code=400, detail="Already used")

    if l.get("expires_at"):
        expires = datetime.fromisoformat(l["expires_at"].replace("Z", "+00:00"))
        if datetime.utcnow() > expires.replace(tzinfo=None):
            raise HTTPException(status_code=410, detail="Reward expired")

    config.supabase_admin.table("reward_logs").update({
        "used": True,
        "used_at": datetime.utcnow().isoformat()
    }).eq("id", log_id).execute()

    return {"message": "Reward used"}


@router.get("/badges")
async def get_user_badges(current_user: dict = Depends(get_current_user)):
    """Get user's earned badges."""
    result = config.supabase_admin.table("user_badges").select(
        "*, badge:badges(*)"
    ).eq("user_id", current_user["id"]).order("earned_at", desc=True).execute()
    return result.data or []


@router.get("/badges/all")
async def get_all_badges(current_user: dict = Depends(get_current_user)):
    """Get all badges with earned status."""
    all_badges = config.supabase_admin.table("badges").select("*").order("level_required").execute()
    earned = config.supabase_admin.table("user_badges").select("badge_id").eq(
        "user_id", current_user["id"]
    ).execute()
    earned_ids = [b["badge_id"] for b in (earned.data or [])]

    badges = []
    for b in (all_badges.data or []):
        b["earned"] = b["id"] in earned_ids
        badges.append(b)
    return badges


@router.post("/badges/check")
async def check_and_award_badges(current_user: dict = Depends(get_current_user)):
    """Check and award any new badges based on current stats."""
    user = config.supabase_admin.table("users").select("level, streak, xp").eq("id", current_user["id"]).execute()
    if not user.data:
        return {"awarded": []}

    u = user.data[0]
    earned = config.supabase_admin.table("user_badges").select("badge_id").eq(
        "user_id", current_user["id"]
    ).execute()
    earned_ids = set(b["badge_id"] for b in (earned.data or []))

    # Check level badges
    level_badges = config.supabase_admin.table("badges").select("*").eq("type", "level").lte(
        "level_required", u["level"]
    ).execute()

    # Check streak badges
    streak_badges = config.supabase_admin.table("badges").select("*").eq("type", "streak").execute()

    # Check achievement badges
    achievement_badges = config.supabase_admin.table("badges").select("*").eq("type", "achievement").execute()

    awarded = []

    # Award level badges
    for badge in (level_badges.data or []):
        if badge["id"] not in earned_ids:
            config.supabase_admin.table("user_badges").insert({
                "user_id": current_user["id"],
                "badge_id": badge["id"]
            }).execute()
            awarded.append(badge)
            config.supabase_admin.table("notifications").insert({
                "user_id": current_user["id"],
                "type": "reward",
                "title": "Badge Earned!",
                "body": f"{badge['icon']} {badge['title']}: {badge['description']}"
            }).execute()

    # Streak badges - map titles to thresholds
    streak_thresholds = {
        "Three Day Run": 3, "Week Warrior": 7, "Fortnight Fighter": 14,
        "Month Master": 30, "Two Month Titan": 60, "Century": 100, "Year Champion": 365
    }
    for badge in (streak_badges.data or []):
        threshold = streak_thresholds.get(badge["title"], 999)
        if u.get("streak", 0) >= threshold and badge["id"] not in earned_ids:
            config.supabase_admin.table("user_badges").insert({
                "user_id": current_user["id"],
                "badge_id": badge["id"]
            }).execute()
            awarded.append(badge)
            config.supabase_admin.table("notifications").insert({
                "user_id": current_user["id"],
                "type": "reward",
                "title": "Streak Badge!",
                "body": f"{badge['icon']} {badge['title']}: {badge['description']}"
            }).execute()

    # XP achievement badges
    xp_thresholds = {"XP Hunter": 1000, "XP Master": 5000, "XP Legend": 10000}
    for badge in (achievement_badges.data or []):
        threshold = xp_thresholds.get(badge["title"])
        if threshold and u.get("xp", 0) >= threshold and badge["id"] not in earned_ids:
            config.supabase_admin.table("user_badges").insert({
                "user_id": current_user["id"],
                "badge_id": badge["id"]
            }).execute()
            awarded.append(badge)

    return {"awarded": awarded}
