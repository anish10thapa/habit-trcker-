-- HabitNet Badge Collection
-- Run this in Supabase SQL Editor to add all badges
-- Uses gen_random_uuid() for proper UUID ids

-- Delete existing badges first (optional - uncomment if you want to reset)
-- DELETE FROM user_badges;
-- DELETE FROM badges;

-- Level Badges
INSERT INTO badges (id, title, description, icon, type, level_required) VALUES
(gen_random_uuid(), 'First Steps', 'Reach Level 1', '👶', 'level', 1),
(gen_random_uuid(), 'Getting Started', 'Reach Level 3', '🌱', 'level', 3),
(gen_random_uuid(), 'Apprentice', 'Reach Level 5', '📗', 'level', 5),
(gen_random_uuid(), 'Rising Star', 'Reach Level 10', '⭐', 'level', 10),
(gen_random_uuid(), 'Dedicated', 'Reach Level 15', '💎', 'level', 15),
(gen_random_uuid(), 'Warrior', 'Reach Level 20', '⚔️', 'level', 20),
(gen_random_uuid(), 'Champion', 'Reach Level 25', '🏆', 'level', 25),
(gen_random_uuid(), 'Elite Master', 'Reach Level 30', '👑', 'level', 30),
(gen_random_uuid(), 'Legend', 'Reach Level 40', '🔥', 'level', 40),
(gen_random_uuid(), 'Immortal', 'Reach Level 50', '🌟', 'level', 50);

-- Streak Badges
INSERT INTO badges (id, title, description, icon, type, level_required) VALUES
(gen_random_uuid(), 'Three Day Run', '3 day streak', '🏃', 'streak', 1),
(gen_random_uuid(), 'Week Warrior', '7 day streak', '🗓️', 'streak', 1),
(gen_random_uuid(), 'Fortnight Fighter', '14 day streak', '💪', 'streak', 1),
(gen_random_uuid(), 'Month Master', '30 day streak', '📅', 'streak', 1),
(gen_random_uuid(), 'Two Month Titan', '60 day streak', '🦁', 'streak', 1),
(gen_random_uuid(), 'Century', '100 day streak', '💯', 'streak', 1),
(gen_random_uuid(), 'Year Champion', '365 day streak', '🎆', 'streak', 1);

-- Achievement Badges
INSERT INTO badges (id, title, description, icon, type, level_required) VALUES
(gen_random_uuid(), 'XP Hunter', 'Earn 1,000 total XP', '🎯', 'achievement', 1),
(gen_random_uuid(), 'XP Master', 'Earn 5,000 total XP', '💰', 'achievement', 1),
(gen_random_uuid(), 'XP Legend', 'Earn 10,000 total XP', '🏅', 'achievement', 1),
(gen_random_uuid(), 'Social Butterfly', 'Add 3 friends', '🦋', 'achievement', 1),
(gen_random_uuid(), 'Bookworm', 'Use AI Helper 10 times', '📚', 'achievement', 1),
(gen_random_uuid(), 'Night Owl', 'Complete a habit after midnight', '🦉', 'achievement', 1),
(gen_random_uuid(), 'Early Bird', 'Complete a habit before 6 AM', '🐦', 'achievement', 1),
(gen_random_uuid(), 'Perfect Week', '100% completion for 7 days', '✨', 'achievement', 1);
