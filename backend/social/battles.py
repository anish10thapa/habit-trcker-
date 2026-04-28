"""Battle system logic."""
from datetime import datetime


def determine_winner(battle: dict) -> dict:
    """Determine the winner of a battle based on scores."""
    creator_score = battle.get("creator_score", 0)
    opponent_score = battle.get("opponent_score", 0)

    if creator_score > opponent_score:
        return {
            "winner_id": battle["creator_id"],
            "loser_id": battle["opponent_id"],
            "winner_score": creator_score,
            "loser_score": opponent_score
        }
    elif opponent_score > creator_score:
        return {
            "winner_id": battle["opponent_id"],
            "loser_id": battle["creator_id"],
            "winner_score": opponent_score,
            "loser_score": creator_score
        }
    else:
        return {
            "winner_id": None,  # Draw
            "loser_id": None,
            "winner_score": creator_score,
            "loser_score": opponent_score
        }


def calculate_battle_xp(is_winner: bool, is_draw: bool, base_xp: int = 50) -> int:
    """Calculate XP from a battle."""
    if is_draw:
        return base_xp // 2
    elif is_winner:
        return base_xp
    else:
        return base_xp // 4  # Participation XP
