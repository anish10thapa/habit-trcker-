from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from auth.utils import get_current_user
from social.battles import determine_winner, calculate_battle_xp
import config

router = APIRouter()


# ==================== FRIEND REQUESTS ====================

class FriendRequestBody(BaseModel):
    to_user_id: str


@router.post("/friends/request")
async def send_friend_request(req: FriendRequestBody, current_user: dict = Depends(get_current_user)):
    """Send a friend request."""
    if req.to_user_id == current_user["id"]:
        raise HTTPException(status_code=400, detail="Cannot send request to yourself")

    # Check if already friends
    existing = config.supabase_admin.table("friends").select("id").or_(
        f"and(user_id.eq.{current_user['id']},friend_id.eq.{req.to_user_id}),"
        f"and(user_id.eq.{req.to_user_id},friend_id.eq.{current_user['id']})"
    ).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="Already friends")

    # Check for pending request
    pending = config.supabase_admin.table("friend_requests").select("id").eq(
        "from_user_id", current_user["id"]
    ).eq("to_user_id", req.to_user_id).eq("status", "pending").execute()
    if pending.data:
        raise HTTPException(status_code=400, detail="Request already pending")

    result = config.supabase_admin.table("friend_requests").insert({
        "from_user_id": current_user["id"],
        "to_user_id": req.to_user_id
    }).execute()

    # Create notification
    config.supabase_admin.table("notifications").insert({
        "user_id": req.to_user_id,
        "type": "friend_request",
        "title": "New Friend Request",
        "body": f"{current_user['name']} sent you a friend request"
    }).execute()

    return {"message": "Friend request sent"}


@router.post("/friends/request/{request_id}/accept")
async def accept_friend_request(request_id: str, current_user: dict = Depends(get_current_user)):
    """Accept a friend request."""
    req_result = config.supabase_admin.table("friend_requests").select("*").eq(
        "id", request_id
    ).eq("to_user_id", current_user["id"]).eq("status", "pending").execute()

    if not req_result.data:
        raise HTTPException(status_code=404, detail="Request not found")

    request = req_result.data[0]

    # Update request status
    config.supabase_admin.table("friend_requests").update({
        "status": "accepted",
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", request_id).execute()

    # Create friendship (bidirectional)
    config.supabase_admin.table("friends").insert([
        {"user_id": current_user["id"], "friend_id": request["from_user_id"]},
        {"user_id": request["from_user_id"], "friend_id": current_user["id"]}
    ]).execute()

    # Notify sender
    config.supabase_admin.table("notifications").insert({
        "user_id": request["from_user_id"],
        "type": "friend_request",
        "title": "Friend Request Accepted",
        "body": f"{current_user['name']} accepted your friend request"
    }).execute()

    return {"message": "Friend request accepted"}


@router.post("/friends/request/{request_id}/reject")
async def reject_friend_request(request_id: str, current_user: dict = Depends(get_current_user)):
    """Reject a friend request."""
    config.supabase_admin.table("friend_requests").update({
        "status": "rejected",
        "updated_at": datetime.utcnow().isoformat()
    }).eq("id", request_id).eq("to_user_id", current_user["id"]).execute()
    return {"message": "Friend request rejected"}


@router.get("/friends/requests")
async def get_friend_requests(current_user: dict = Depends(get_current_user)):
    """Get pending friend requests."""
    result = config.supabase_admin.table("friend_requests").select(
        "*, from_user:users!friend_requests_from_user_id_fkey(id, name, avatar_url, level, rank)"
    ).eq("to_user_id", current_user["id"]).eq("status", "pending").order("created_at", desc=True).execute()
    return result.data or []


@router.get("/friends")
async def get_friends(current_user: dict = Depends(get_current_user)):
    """Get friend list with stats."""
    result = config.supabase_admin.table("friends").select(
        "*, friend:users!friends_friend_id_fkey(id, name, avatar_url, xp, level, rank, streak, last_active)"
    ).eq("user_id", current_user["id"]).execute()
    return [f["friend"] for f in (result.data or []) if f.get("friend")]


@router.delete("/friends/{friend_id}")
async def remove_friend(friend_id: str, current_user: dict = Depends(get_current_user)):
    """Remove a friend."""
    config.supabase_admin.table("friends").delete().or_(
        f"and(user_id.eq.{current_user['id']},friend_id.eq.{friend_id}),"
        f"and(user_id.eq.{friend_id},friend_id.eq.{current_user['id']})"
    ).execute()
    return {"message": "Friend removed"}


# ==================== BATTLES ====================

class CreateBattleRequest(BaseModel):
    opponent_id: str
    duration_minutes: int = 30
    camera_required: bool = True
    xp_bonus: int = 50


class UpdateBattleScoreRequest(BaseModel):
    score: int


@router.post("/battles")
async def create_battle(req: CreateBattleRequest, current_user: dict = Depends(get_current_user)):
    """Create a battle challenge."""
    battle_data = {
        "creator_id": current_user["id"],
        "opponent_id": req.opponent_id,
        "duration_minutes": req.duration_minutes,
        "camera_required": req.camera_required,
        "xp_bonus": req.xp_bonus,
        "status": "pending"
    }
    result = config.supabase_admin.table("battles").insert(battle_data).execute()

    # Notify opponent
    config.supabase_admin.table("notifications").insert({
        "user_id": req.opponent_id,
        "type": "battle",
        "title": "Battle Challenge!",
        "body": f"{current_user['name']} challenged you to a battle!"
    }).execute()

    return result.data[0] if result.data else {}


@router.post("/battles/{battle_id}/accept")
async def accept_battle(battle_id: str, current_user: dict = Depends(get_current_user)):
    """Accept and start a battle."""
    config.supabase_admin.table("battles").update({
        "status": "active",
        "started_at": datetime.utcnow().isoformat()
    }).eq("id", battle_id).eq("opponent_id", current_user["id"]).eq("status", "pending").execute()
    return {"message": "Battle started!"}


@router.post("/battles/{battle_id}/score")
async def update_battle_score(
    battle_id: str,
    req: UpdateBattleScoreRequest,
    current_user: dict = Depends(get_current_user)
):
    """Update battle score."""
    battle = config.supabase_admin.table("battles").select("*").eq("id", battle_id).execute()
    if not battle.data:
        raise HTTPException(status_code=404, detail="Battle not found")

    b = battle.data[0]
    update = {}
    if b["creator_id"] == current_user["id"]:
        update["creator_score"] = req.score
    elif b["opponent_id"] == current_user["id"]:
        update["opponent_score"] = req.score
    else:
        raise HTTPException(status_code=403, detail="Not in this battle")

    config.supabase_admin.table("battles").update(update).eq("id", battle_id).execute()
    return {"message": "Score updated"}


@router.post("/battles/{battle_id}/end")
async def end_battle(battle_id: str, current_user: dict = Depends(get_current_user)):
    """End a battle and determine winner."""
    battle_result = config.supabase_admin.table("battles").select("*").eq("id", battle_id).execute()
    if not battle_result.data:
        raise HTTPException(status_code=404, detail="Battle not found")

    battle = battle_result.data[0]
    result = determine_winner(battle)

    update_data = {
        "status": "completed",
        "winner_id": result["winner_id"],
        "ended_at": datetime.utcnow().isoformat()
    }
    config.supabase_admin.table("battles").update(update_data).eq("id", battle_id).execute()

    # Award XP
    is_draw = result["winner_id"] is None
    for uid in [battle["creator_id"], battle["opponent_id"]]:
        is_winner = uid == result["winner_id"]
        xp = calculate_battle_xp(is_winner, is_draw, battle.get("xp_bonus", 50))
        config.supabase_admin.table("xp_logs").insert({
            "user_id": uid,
            "amount": xp,
            "source": "battle",
            "source_id": battle_id,
            "description": f"Battle {'won' if is_winner else 'draw' if is_draw else 'participation'}"
        }).execute()

    return {
        "winner_id": result["winner_id"],
        "is_draw": is_draw,
        "message": "Battle completed!"
    }


@router.get("/battles")
async def get_battles(current_user: dict = Depends(get_current_user)):
    """Get user's battles."""
    result = config.supabase_admin.table("battles").select("*").or_(
        f"creator_id.eq.{current_user['id']},opponent_id.eq.{current_user['id']}"
    ).order("created_at", desc=True).limit(20).execute()
    return result.data or []


# ==================== CHAT ====================

class SendMessageRequest(BaseModel):
    receiver_id: str
    content: str


@router.post("/messages")
async def send_message(req: SendMessageRequest, current_user: dict = Depends(get_current_user)):
    """Send a chat message."""
    msg_data = {
        "sender_id": current_user["id"],
        "receiver_id": req.receiver_id,
        "content": req.content
    }
    result = config.supabase_admin.table("messages").insert(msg_data).execute()

    # Notification
    config.supabase_admin.table("notifications").insert({
        "user_id": req.receiver_id,
        "type": "message",
        "title": "New Message",
        "body": f"{current_user['name']}: {req.content[:50]}"
    }).execute()

    return result.data[0] if result.data else {}


@router.get("/messages/{friend_id}")
async def get_messages(friend_id: str, current_user: dict = Depends(get_current_user)):
    """Get messages between current user and a friend."""
    result = config.supabase_admin.table("messages").select("*").or_(
        f"and(sender_id.eq.{current_user['id']},receiver_id.eq.{friend_id}),"
        f"and(sender_id.eq.{friend_id},receiver_id.eq.{current_user['id']})"
    ).order("created_at").limit(100).execute()

    # Mark as read
    config.supabase_admin.table("messages").update({"is_read": True}).eq(
        "sender_id", friend_id
    ).eq("receiver_id", current_user["id"]).eq("is_read", False).execute()

    return result.data or []


@router.get("/messages/unread/count")
async def get_unread_count(current_user: dict = Depends(get_current_user)):
    """Get unread message count."""
    result = config.supabase_admin.table("messages").select("id", count="exact").eq(
        "receiver_id", current_user["id"]
    ).eq("is_read", False).execute()
    return {"count": result.count or 0}


@router.get("/conversations")
async def get_conversations(current_user: dict = Depends(get_current_user)):
    """Get list of conversations with last message."""
    # Get all friends
    friends = config.supabase_admin.table("friends").select(
        "friend:users!friends_friend_id_fkey(id, name, avatar_url, last_active)"
    ).eq("user_id", current_user["id"]).execute()

    conversations = []
    for f in (friends.data or []):
        friend = f.get("friend")
        if not friend:
            continue

        # Get last message
        last_msg = config.supabase_admin.table("messages").select("content, created_at, sender_id").or_(
            f"and(sender_id.eq.{current_user['id']},receiver_id.eq.{friend['id']}),"
            f"and(sender_id.eq.{friend['id']},receiver_id.eq.{current_user['id']})"
        ).order("created_at", desc=True).limit(1).execute()

        # Get unread count
        unread = config.supabase_admin.table("messages").select("id", count="exact").eq(
            "sender_id", friend["id"]
        ).eq("receiver_id", current_user["id"]).eq("is_read", False).execute()

        conversations.append({
            "friend": friend,
            "last_message": last_msg.data[0] if last_msg.data else None,
            "unread_count": unread.count or 0
        })

    # Sort by last message time
    conversations.sort(key=lambda c: c["last_message"]["created_at"] if c.get("last_message") else "", reverse=True)
    return conversations
