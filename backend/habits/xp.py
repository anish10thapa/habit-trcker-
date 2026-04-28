"""XP calculation engine for the habit system."""


def calculate_habit_xp(habit_type: str, duration_minutes: int = 0, multiplier: float = 1.0) -> int:
    """
    Calculate XP earned from completing a habit.
    
    Rules:
    - Study: high XP based on duration (2 XP per minute, min 10)
    - Normal: medium XP (15 base)
    - Simple: low XP (5 base)
    """
    base_xp = 0
    duration_minutes = duration_minutes or 0

    if habit_type == "study":
        base_xp = max(10, duration_minutes * 2)
    elif habit_type == "normal":
        base_xp = 15
    elif habit_type == "simple":
        base_xp = 5
    else:
        base_xp = 5

    return int(base_xp * multiplier)


def calculate_streak_bonus(streak: int) -> int:
    """Calculate bonus XP for streaks."""
    if streak >= 100:
        return 50
    elif streak >= 30:
        return 25
    elif streak >= 14:
        return 15
    elif streak >= 7:
        return 10
    elif streak >= 3:
        return 5
    return 0


def calculate_perfect_day_bonus(completed_count: int, total_count: int) -> int:
    """Bonus XP if all habits completed for the day."""
    if total_count > 0 and completed_count == total_count:
        return 20 + (total_count * 3)  # Scale with habit count
    return 0
