from fastapi import APIRouter, Depends, HTTPException
from auth.utils import get_current_user
import config

router = APIRouter()


@router.get("/")
async def get_notifications(current_user: dict = Depends(get_current_user)):
    """Get user notifications."""
    result = config.supabase_admin.table("notifications").select("*").eq(
        "user_id", current_user["id"]
    ).order("created_at", desc=True).limit(50).execute()
    return result.data or []


@router.get("/unread")
async def get_unread_notifications(current_user: dict = Depends(get_current_user)):
    """Get unread notifications."""
    result = config.supabase_admin.table("notifications").select("*").eq(
        "user_id", current_user["id"]
    ).eq("is_read", False).order("created_at", desc=True).execute()
    return result.data or []


@router.get("/unread/count")
async def get_unread_count(current_user: dict = Depends(get_current_user)):
    """Get unread notification count."""
    result = config.supabase_admin.table("notifications").select("id", count="exact").eq(
        "user_id", current_user["id"]
    ).eq("is_read", False).execute()
    return {"count": result.count or 0}


@router.put("/{notification_id}/read")
async def mark_as_read(notification_id: str, current_user: dict = Depends(get_current_user)):
    """Mark a notification as read."""
    config.supabase_admin.table("notifications").update({"is_read": True}).eq(
        "id", notification_id
    ).eq("user_id", current_user["id"]).execute()
    return {"message": "Marked as read"}


@router.put("/read-all")
async def mark_all_read(current_user: dict = Depends(get_current_user)):
    """Mark all notifications as read."""
    config.supabase_admin.table("notifications").update({"is_read": True}).eq(
        "user_id", current_user["id"]
    ).eq("is_read", False).execute()
    return {"message": "All notifications marked as read"}
