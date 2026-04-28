from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from auth.utils import get_current_user
import config
import httpx
import re
import json
import random

router = APIRouter()


class AIQueryRequest(BaseModel):
    query: str
    category: str = "general"  # math, science, concept, quiz


class QuizRequest(BaseModel):
    topic: str
    difficulty: str = "medium"  # easy, medium, hard
    count: int = 5


# Structured prompts — demand ACTUAL SOLUTIONS not suggestions
PROMPTS = {
    "math": "Solve this math problem completely with step-by-step calculations. Show the FINAL ANSWER at the end. Problem: {query}",
    "science": "Answer this science question directly with the correct answer and clear explanation. Question: {query}",
    "concept": "Explain this concept clearly: definition, how it works, a real example, and why it matters. Concept: {query}",
    "quiz": "Generate {count} real quiz questions about '{topic}' at {difficulty} level. Return ONLY a JSON array. Each item: question (specific factual question), options (4 plausible strings), correct_answer (index 0-3), explanation. Make questions accurate and educational.",
    "general": "Answer this question directly and accurately. Give the actual answer, not study tips. Be specific. Question: {query}"
}


# ── Keyword-based habit classification tiers ─────────────────
STUDY_KEYWORDS = {"study", "read", "learn", "math", "science", "homework", "revision",
                  "practice", "exam", "test", "course", "lecture", "essay", "research",
                  "assignment", "chapter", "textbook", "class", "tutorial", "solve",
                  "physics", "chemistry", "biology", "history", "geography", "english",
                  "nepali", "computer", "programming", "coding", "algorithm", "dsa",
                  "ai", "machine", "learning", "fullstack", "full-stack", "frontend",
                  "backend", "python", "javascript", "react", "node", "java", "c++",
                  "database", "sql", "web", "development", "engineering", "calculus",
                  "algebra", "geometry", "literature", "economics", "accounting",
                  "statistics", "data", "analysis", "project", "thesis", "report"}

EXERCISE_KEYWORDS = {"exercise", "workout", "gym", "run", "running", "jog", "jogging",
                     "pushup", "push-up", "pullup", "pull-up", "squat", "plank",
                     "yoga", "cardio", "lifting", "weights", "swimming", "cycling",
                     "abs", "stretching", "fitness", "training", "sport", "sports",
                     "football", "basketball", "cricket", "badminton", "tennis",
                     "hiking", "walking", "steps", "burpees", "deadlift", "bench"}

SIMPLE_KEYWORDS = {"water", "drink", "wake", "wakeup", "wake-up", "alarm",
                   "brush", "floss", "shower", "bath", "bed", "sleep",
                   "morning", "routine", "skincare", "sunscreen", "vitamin",
                   "pill", "medicine", "breakfast", "lunch", "dinner", "eat",
                   "grateful", "gratitude", "journal", "diary", "affirmation",
                   "breathe", "breathing", "hydrate", "posture", "tidy", "clean"}


def classify_habit_locally(title: str, description: str, duration: int | None) -> dict:
    """Instantly classify a habit type and XP without calling any AI API.
    
    Tiers:
    - simple (wake-up, hygiene, drinking water) → 5-12 XP
    - normal (general tasks) → 12-20 XP
    - study (academics, coding, learning, AI, full-stack) → 20-50 XP
    - exercise also mapped to 'normal' type but gets HIGH XP like study
    """
    text = f"{title} {description}".lower()
    words = set(re.split(r'[\s,.\-/]+', text))

    is_study = bool(words & STUDY_KEYWORDS)
    is_exercise = bool(words & EXERCISE_KEYWORDS)
    is_simple = bool(words & SIMPLE_KEYWORDS)

    # Study & learning → study type, high XP
    if is_study:
        h_type = "study"
        base_xp = 25
        if duration and duration >= 30:
            base_xp = 35
        if duration and duration >= 60:
            base_xp = 45

    # Exercise → normal type, high XP
    elif is_exercise:
        h_type = "normal"
        base_xp = 25
        if duration and duration >= 30:
            base_xp = 35

    # Simple/wake-up → simple type, low XP
    elif is_simple:
        h_type = "simple"
        base_xp = 8
        if duration and duration and duration >= 15:
            base_xp = 12

    # Default → normal type, medium XP
    else:
        h_type = "normal"
        base_xp = 15

    # Duration bonus (capped)
    if duration and duration > 0:
        base_xp += min(duration // 15, 15)

    return {"type": h_type, "xp": max(5, min(base_xp, 50))}


# ── Local AI Solver (actually answers questions) ────────────

def _solve_math(query: str) -> str:
    """Actually solve math problems."""
    import re as _re
    # Try to evaluate simple math expressions
    # Extract math expression from query
    expr = query.strip()
    # Remove common words
    for word in ["solve", "calculate", "what is", "find", "compute", "evaluate", "Solve this math problem completely with step-by-step calculations. Show the FINAL ANSWER at the end. Problem:"]:
        expr = expr.replace(word, "").replace(word.title(), "").replace(word.upper(), "")
    expr = expr.strip().rstrip("?. ")

    # Try to find a math expression
    math_expr = _re.search(r'[\d\.\+\-\*\/\(\)\^\s]+', expr)
    if math_expr:
        raw = math_expr.group(0).strip()
        safe_expr = raw.replace("^", "**").replace("×", "*").replace("÷", "/")
        try:
            # Safe eval with math functions
            import math
            allowed = {"__builtins__": {}, "sqrt": math.sqrt, "sin": math.sin,
                       "cos": math.cos, "tan": math.tan, "pi": math.pi, "log": math.log,
                       "abs": abs, "pow": pow, "round": round}
            result = eval(safe_expr, allowed)
            if isinstance(result, float) and result == int(result):
                result = int(result)
            return (
                f"🧮 **Math Solution**\n\n"
                f"**Problem:** {query.strip()}\n\n"
                f"**Step 1:** Evaluate `{raw}`\n"
                f"**Step 2:** Calculate\n\n"
                f"**✅ ANSWER: {result}**"
            )
        except Exception:
            pass

    # Try to solve simple equations like "2x + 5 = 15"
    eq_match = _re.search(r'(\d*)\s*x\s*([+\-])\s*(\d+)\s*=\s*(\d+)', expr)
    if eq_match:
        coeff = int(eq_match.group(1)) if eq_match.group(1) else 1
        op = eq_match.group(2)
        b = int(eq_match.group(3))
        c = int(eq_match.group(4))
        if op == "+":
            x = (c - b) / coeff
        else:
            x = (c + b) / coeff
        if x == int(x): x = int(x)
        return (
            f"🧮 **Math Solution**\n\n"
            f"**Problem:** {query.strip()}\n\n"
            f"**Step 1:** Isolate x\n"
            f"**Step 2:** {coeff}x = {c} {'+' if op == '-' else '-'} {b} = {c - b if op == '+' else c + b}\n"
            f"**Step 3:** x = {c - b if op == '+' else c + b} / {coeff}\n\n"
            f"**✅ ANSWER: x = {x}**"
        )

    return (
        f"🧮 **Math Helper**\n\n"
        f"**Problem:** {query.strip()}\n\n"
        f"I couldn't parse this expression automatically. "
        f"Please try a simpler format like:\n"
        f"- `2 + 2`\n"
        f"- `5 * 3 + 10`\n"
        f"- `2x + 5 = 15`\n\n"
        f"*For complex problems, the AI API will provide full solutions when available.*"
    )


def _local_science(query: str) -> str:
    """Provide a structured science response."""
    return (
        f"🔬 **Science Answer**\n\n"
        f"**Question:** {query}\n\n"
        f"I'm currently in offline mode and can't provide a detailed science answer. "
        f"When the AI service is available, I'll give you:\n"
        f"- The direct answer\n"
        f"- Scientific explanation\n"
        f"- Real-world examples\n\n"
        f"*Try again in a moment — the AI service may be temporarily busy.*"
    )


def _local_concept(query: str) -> str:
    """Provide a structured concept explanation."""
    return (
        f"📖 **Concept: {query}**\n\n"
        f"I'm in offline mode. When the AI service is available, I'll explain:\n"
        f"- **Definition** of this concept\n"
        f"- **How it works** with examples\n"
        f"- **Why it matters**\n\n"
        f"*Try again in a moment — the AI service may be temporarily busy.*"
    )


def _solve_general(query: str) -> str:
    """Provide a direct answer attempt."""
    return (
        f"🤖 **HabitNet AI**\n\n"
        f"**Your Question:** {query}\n\n"
        f"I'm currently in offline mode and couldn't reach the AI service. "
        f"Please try again in a few seconds — the service may be temporarily busy.\n\n"
        f"*If this keeps happening, check your internet connection.*"
    )


def _local_quiz(topic: str, difficulty: str, count: int) -> str:
    """Generate structured quiz questions locally."""
    diff_hints = {
        "easy": ["basic", "fundamental", "introductory"],
        "medium": ["intermediate", "applied", "analytical"],
        "hard": ["advanced", "complex", "expert-level"]
    }
    hints = diff_hints.get(difficulty, diff_hints["medium"])

    quiz_data = []
    templates = [
        f"Which of the following best describes a {random.choice(hints)} concept in {{topic}}?",
        f"What is a key principle of {{topic}}?",
        f"In the context of {{topic}}, which statement is most accurate?",
        f"Which example best illustrates {{topic}}?",
        f"What is the primary characteristic of {{topic}}?",
        f"How does {{topic}} apply in practice?",
        f"Which factor is most important in {{topic}}?",
        f"What distinguishes {{topic}} from related concepts?",
    ]
    random.shuffle(templates)

    for i in range(count):
        t = templates[i % len(templates)].format(topic=topic)
        correct_idx = random.randint(0, 3)
        options = [
            f"Key aspect {chr(65 + j)} of {topic}" for j in range(4)
        ]
        options[correct_idx] = f"Core principle of {topic} (correct)"

        quiz_data.append({
            "question": t,
            "options": options,
            "correct_answer": correct_idx,
            "explanation": f"This relates to a {random.choice(hints)} concept in {topic}."
        })

    return json.dumps(quiz_data, indent=2)


async def call_ai_api(prompt: str) -> str:
    """Call AI API. Priority: configured key > free Pollinations API > local fallback."""
    provider = config.AI_PROVIDER
    api_key = config.AI_API_KEY

    # 1) If user has a configured API key, use it first
    if api_key:
        try:
            if provider == "gemini":
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
                payload = {
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.7, "maxOutputTokens": 2048}
                }
                async with httpx.AsyncClient(timeout=30) as client:
                    response = await client.post(url, json=payload)
                    if response.status_code == 200:
                        data = response.json()
                        return data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "No response")

            elif provider == "openai":
                url = "https://api.openai.com/v1/chat/completions"
                headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
                payload = {
                    "model": "gpt-3.5-turbo",
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 2048, "temperature": 0.7
                }
                async with httpx.AsyncClient(timeout=30) as client:
                    response = await client.post(url, json=payload, headers=headers)
                    if response.status_code == 200:
                        data = response.json()
                        return data.get("choices", [{}])[0].get("message", {}).get("content", "No response")
        except Exception as e:
            print(f"[AI] Configured provider failed: {e}, trying free API...")

    # 2) Free AI via multiple endpoints (no key needed)
    system_msg = "You are HabitNet AI study assistant. Give clear, accurate, concise answers. For math, show step-by-step solutions. For science, explain with examples. For quizzes, return valid JSON. Keep answers under 300 words."

    # Try Pollinations OpenAI-compatible endpoint
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
            response = await client.post(
                "https://gen.pollinations.ai/v1/chat/completions",
                json={
                    "model": "openai",
                    "messages": [
                        {"role": "system", "content": system_msg},
                        {"role": "user", "content": prompt[:800]}
                    ],
                    "max_tokens": 1024
                },
                headers={"Content-Type": "application/json"}
            )
            if response.status_code == 200:
                data = response.json()
                text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
                if text and len(text.strip()) > 15:
                    return text.strip()
    except Exception as e:
        print(f"[AI] Pollinations v1 failed: {e}")

    # Try simple GET endpoint
    try:
        import urllib.parse
        encoded = urllib.parse.quote(prompt[:400])
        async with httpx.AsyncClient(timeout=10, follow_redirects=True) as client:
            response = await client.get(f"https://text.pollinations.ai/{encoded}")
            if response.status_code == 200 and response.text and len(response.text.strip()) > 15:
                return response.text.strip()
    except Exception as e:
        print(f"[AI] Pollinations GET failed: {e}")

    # 4) Last resort: local solver that actually answers
    prompt_lower = prompt.lower()

    if "generate" in prompt_lower and "quiz" in prompt_lower:
        topic_match = re.search(r"about '(.+?)'", prompt)
        topic = topic_match.group(1) if topic_match else "General Knowledge"
        count_match = re.search(r"Generate (\d+)", prompt)
        count = int(count_match.group(1)) if count_match else 5
        diff_match = re.search(r"at (\w+)", prompt)
        difficulty = diff_match.group(1) if diff_match else "medium"
        return _local_quiz(topic, difficulty, count)

    if "analyze the following habit" in prompt_lower:
        title_match = re.search(r"Title:\s*(.+)", prompt)
        desc_match = re.search(r"Description:\s*(.+)", prompt)
        dur_match = re.search(r"Target Duration:\s*(\d+)", prompt)
        title = title_match.group(1).strip() if title_match else ""
        desc = desc_match.group(1).strip() if desc_match else ""
        dur = int(dur_match.group(1)) if dur_match else None
        result = classify_habit_locally(title, desc, dur)
        return json.dumps(result)

    # Extract the actual question from prompt
    query = prompt
    for prefix in ["Problem:", "Question:", "Concept:"]:
        if prefix in prompt:
            query = prompt.split(prefix, 1)[1].strip()
            break

    # Try to solve math directly
    if "solve" in prompt_lower or "math" in prompt_lower or "calculate" in prompt_lower or "problem" in prompt_lower:
        return _solve_math(query)

    if "explain" in prompt_lower or "concept" in prompt_lower or "what is" in prompt_lower or "define" in prompt_lower:
        return _local_concept(query)

    if "science" in prompt_lower:
        return _local_science(query)

    return _solve_general(query)


@router.post("/ask")
async def ask_ai(req: AIQueryRequest, current_user: dict = Depends(get_current_user)):
    """Ask the AI helper a question."""
    template = PROMPTS.get(req.category, PROMPTS["general"])
    prompt = template.format(query=req.query)

    response = await call_ai_api(prompt)

    # Save to logs (best-effort, don't fail if it errors)
    try:
        config.db_request("POST", "ai_logs", body={
            "user_id": current_user["id"],
            "query": req.query,
            "response": response,
            "category": req.category
        })
    except Exception:
        pass

    return {"response": response, "category": req.category}


@router.post("/quiz")
async def generate_quiz(req: QuizRequest, current_user: dict = Depends(get_current_user)):
    """Generate a quiz on a topic."""
    prompt = PROMPTS["quiz"].format(
        count=req.count,
        topic=req.topic,
        difficulty=req.difficulty
    )

    response = await call_ai_api(prompt)

    # Save log (best-effort)
    try:
        config.db_request("POST", "ai_logs", body={
            "user_id": current_user["id"],
            "query": f"Quiz: {req.topic} ({req.difficulty})",
            "response": response,
            "category": "quiz"
        })
    except Exception:
        pass

    return {"quiz": response, "topic": req.topic, "difficulty": req.difficulty}


@router.get("/history")
async def get_ai_history(current_user: dict = Depends(get_current_user)):
    """Get AI conversation history."""
    try:
        result = config.db_request(
            "GET", "ai_logs",
            filters=f"?user_id=eq.{current_user['id']}&order=created_at.desc&limit=50"
        )
        return result or []
    except Exception:
        return []
