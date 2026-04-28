from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from auth.utils import get_current_user
import config

router = APIRouter()


class SaveBoardRequest(BaseModel):
    title: Optional[str] = "Untitled Board"
    canvas_data: dict


class UpdateBoardRequest(BaseModel):
    title: Optional[str] = None
    canvas_data: Optional[dict] = None


@router.post("/")
async def save_board(req: SaveBoardRequest, current_user: dict = Depends(get_current_user)):
    """Save a new board session."""
    board_data = {
        "user_id": current_user["id"],
        "title": req.title or "Untitled Board",
        "canvas_data": req.canvas_data
    }
    result = config.supabase_admin.table("board_sessions").insert(board_data).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to save board")
    return result.data[0]


@router.get("/")
async def get_boards(current_user: dict = Depends(get_current_user)):
    """Get all saved boards."""
    result = config.supabase_admin.table("board_sessions").select("*").eq(
        "user_id", current_user["id"]
    ).order("updated_at", desc=True).execute()
    return result.data or []


@router.get("/{board_id}")
async def get_board(board_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific board."""
    result = config.supabase_admin.table("board_sessions").select("*").eq(
        "id", board_id
    ).eq("user_id", current_user["id"]).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Board not found")
    return result.data[0]


@router.put("/{board_id}")
async def update_board(board_id: str, req: UpdateBoardRequest, current_user: dict = Depends(get_current_user)):
    """Update a board."""
    update_data = {"updated_at": datetime.utcnow().isoformat()}
    if req.title is not None:
        update_data["title"] = req.title
    if req.canvas_data is not None:
        update_data["canvas_data"] = req.canvas_data

    config.supabase_admin.table("board_sessions").update(update_data).eq(
        "id", board_id
    ).eq("user_id", current_user["id"]).execute()
    return {"message": "Board updated"}


@router.delete("/{board_id}")
async def delete_board(board_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a board."""
    config.supabase_admin.table("board_sessions").delete().eq(
        "id", board_id
    ).eq("user_id", current_user["id"]).execute()
    return {"message": "Board deleted"}
