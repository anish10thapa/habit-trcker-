from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from auth.utils import get_current_user
import config

router = APIRouter()


class CreateEventRequest(BaseModel):
    title: str
    description: Optional[str] = ""
    event_date: str  # YYYY-MM-DD
    event_time: Optional[str] = None  # HH:MM
    color: Optional[str] = "#f6c343"
    is_important: Optional[bool] = False


class UpdateEventRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    event_date: Optional[str] = None
    event_time: Optional[str] = None
    color: Optional[str] = None
    is_important: Optional[bool] = None


@router.post("/")
async def create_event(req: CreateEventRequest, current_user: dict = Depends(get_current_user)):
    """Create a new calendar event."""
    event_data = {
        "user_id": current_user["id"],
        "title": req.title,
        "description": req.description or "",
        "event_date": req.event_date,
        "event_time": req.event_time,
        "color": req.color or "#f6c343",
        "is_important": req.is_important or False
    }

    result = config.supabase_admin.table("calendar_events").insert(event_data).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to create event")
    return result.data[0]


@router.get("/")
async def get_events(
    month: Optional[int] = None,
    year: Optional[int] = None,
    current_user: dict = Depends(get_current_user)
):
    """Get calendar events for a specific month."""
    now = datetime.utcnow()
    m = month or now.month
    y = year or now.year

    start_date = f"{y}-{m:02d}-01"
    if m == 12:
        end_date = f"{y + 1}-01-01"
    else:
        end_date = f"{y}-{m + 1:02d}-01"

    result = config.supabase_admin.table("calendar_events").select("*").eq(
        "user_id", current_user["id"]
    ).gte("event_date", start_date).lt("event_date", end_date).order("event_date").execute()

    return result.data or []


@router.put("/{event_id}")
async def update_event(event_id: str, req: UpdateEventRequest, current_user: dict = Depends(get_current_user)):
    """Update a calendar event."""
    update_data = {k: v for k, v in req.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow().isoformat()

    config.supabase_admin.table("calendar_events").update(update_data).eq(
        "id", event_id
    ).eq("user_id", current_user["id"]).execute()
    return {"message": "Event updated"}


@router.delete("/{event_id}")
async def delete_event(event_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a calendar event."""
    config.supabase_admin.table("calendar_events").delete().eq(
        "id", event_id
    ).eq("user_id", current_user["id"]).execute()
    return {"message": "Event deleted"}


@router.get("/heatmap")
async def get_heatmap(
    year: Optional[int] = None,
    current_user: dict = Depends(get_current_user)
):
    """Get habit completion heatmap data for the year."""
    y = year or datetime.utcnow().year
    start = f"{y}-01-01"
    end = f"{y}-12-31"

    logs = config.supabase_admin.table("habit_logs").select("log_date, completed, missed").eq(
        "user_id", current_user["id"]
    ).gte("log_date", start).lte("log_date", end).execute()

    heatmap = {}
    for log in (logs.data or []):
        d = log["log_date"]
        if d not in heatmap:
            heatmap[d] = {"completed": 0, "missed": 0, "total": 0}
        heatmap[d]["total"] += 1
        if log["completed"]:
            heatmap[d]["completed"] += 1
        if log["missed"]:
            heatmap[d]["missed"] += 1

    return heatmap
