from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from pydantic import BaseModel
from typing import Optional
from auth.utils import hash_password, verify_password, create_access_token, get_current_user
import config

router = APIRouter()


class SignupRequest(BaseModel):
    name: str
    whatsapp_number: str
    password: str


class LoginRequest(BaseModel):
    whatsapp_number: str
    password: str


class UpdateProfileRequest(BaseModel):
    name: Optional[str] = None


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


@router.post("/signup")
async def signup(req: SignupRequest):
    """Register a new user."""
    # Check if whatsapp number already exists
    existing = config.db_request("GET", "users", filters=f"?whatsapp_number=eq.{req.whatsapp_number}&select=id")
    if existing:
        raise HTTPException(status_code=400, detail="WhatsApp number already registered")

    hashed = hash_password(req.password)
    user_data = {
        "name": req.name,
        "whatsapp_number": req.whatsapp_number,
        "password_hash": hashed,
        "xp": 0,
        "level": 1,
        "rank": "Bronze",
        "streak": 0,
        "best_streak": 0,
        "discipline_score": 100.0,
        "xp_multiplier": 1.0
    }

    result = config.db_request("POST", "users", body=user_data)
    if not result:
        raise HTTPException(status_code=500, detail="Failed to create user")

    user = result[0] if isinstance(result, list) else result
    token = create_access_token(user["id"], user["name"])

    return {
        "token": token,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "whatsapp_number": user["whatsapp_number"],
            "xp": 0,
            "level": 1,
            "rank": "Bronze",
            "streak": 0
        }
    }


@router.post("/login")
async def login(req: LoginRequest):
    """Login with WhatsApp number and password."""
    result = config.db_request("GET", "users", filters=f"?whatsapp_number=eq.{req.whatsapp_number}&select=*")

    if not result:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    user = result[0] if isinstance(result, list) else result
    if not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token(user["id"], user["name"])

    return {
        "token": token,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "whatsapp_number": user["whatsapp_number"],
            "avatar_url": user.get("avatar_url"),
            "xp": user["xp"],
            "level": user["level"],
            "rank": user["rank"],
            "streak": user["streak"],
            "discipline_score": float(user["discipline_score"])
        }
    }


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    """Get current user profile."""
    result = config.db_request("GET", "users", filters=f"?id=eq.{current_user['id']}&select=*")
    if not result:
        raise HTTPException(status_code=404, detail="User not found")

    user = result[0] if isinstance(result, list) else result
    return {
        "id": user["id"],
        "name": user["name"],
        "whatsapp_number": user["whatsapp_number"],
        "avatar_url": user.get("avatar_url"),
        "xp": user["xp"],
        "level": user["level"],
        "rank": user["rank"],
        "streak": user["streak"],
        "best_streak": user["best_streak"],
        "discipline_score": float(user["discipline_score"]),
        "discipline_break_active": user["discipline_break_active"],
        "xp_multiplier": float(user["xp_multiplier"]),
        "created_at": user["created_at"]
    }


@router.put("/profile")
async def update_profile(req: UpdateProfileRequest, current_user: dict = Depends(get_current_user)):
    """Update user profile."""
    update_data = {}
    if req.name:
        update_data["name"] = req.name

    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")

    config.db_request("PATCH", "users", body=update_data, filters=f"?id=eq.{current_user['id']}")
    return {"message": "Profile updated successfully"}


@router.put("/change-password")
async def change_password(req: ChangePasswordRequest, current_user: dict = Depends(get_current_user)):
    """Change user password."""
    result = config.db_request("GET", "users", filters=f"?id=eq.{current_user['id']}&select=password_hash")
    if not result:
        raise HTTPException(status_code=404, detail="User not found")

    user = result[0] if isinstance(result, list) else result
    if not verify_password(req.old_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    new_hash = hash_password(req.new_password)
    config.db_request("PATCH", "users", body={"password_hash": new_hash}, filters=f"?id=eq.{current_user['id']}")
    return {"message": "Password changed successfully"}


@router.post("/upload-avatar")
async def upload_avatar(file: UploadFile = File(...), current_user: dict = Depends(get_current_user)):
    """Upload profile avatar to Supabase Storage."""
    try:
        file_bytes = await file.read()
        file_ext = file.filename.split(".")[-1] if file.filename else "png"
        file_path = f"{current_user['id']}.{file_ext}"

        public_url = config.upload_to_storage("avatars", file_path, file_bytes, file.content_type or "image/png")
        config.db_request("PATCH", "users", body={"avatar_url": public_url}, filters=f"?id=eq.{current_user['id']}")

        return {"avatar_url": public_url}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


@router.post("/logout")
async def logout(current_user: dict = Depends(get_current_user)):
    """Logout (client-side token removal). Server acknowledges."""
    return {"message": "Logged out successfully"}
