import os
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")
SUPABASE_SERVICE_KEY: str = os.getenv("SUPABASE_SERVICE_KEY", "")
JWT_SECRET: str = os.getenv("JWT_SECRET", "himr-secret-key-change-in-production")
JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRY_HOURS: int = int(os.getenv("JWT_EXPIRY_HOURS", "72"))
AI_API_KEY: str = os.getenv("AI_API_KEY", "")
AI_PROVIDER: str = os.getenv("AI_PROVIDER", "gemini")

# ── Supabase client (lazy, crash-safe) ──────────────────────
_supabase_client = None
_supabase_admin_client = None


def get_supabase():
    """Get Supabase client (anon key). Created lazily on first call."""
    global _supabase_client
    if _supabase_client is None:
        try:
            from supabase import create_client
            _supabase_client = create_client(SUPABASE_URL, SUPABASE_KEY)
        except Exception as e:
            print(f"[WARNING] Supabase client init failed: {e}")
            print("[WARNING] Using direct REST fallback. Check your SUPABASE_KEY.")
            _supabase_client = None
    return _supabase_client


def get_supabase_admin():
    """Get Supabase admin client (service role key). Falls back to anon."""
    global _supabase_admin_client
    if _supabase_admin_client is None:
        if SUPABASE_SERVICE_KEY and SUPABASE_SERVICE_KEY != SUPABASE_KEY:
            try:
                from supabase import create_client
                _supabase_admin_client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
            except Exception:
                _supabase_admin_client = get_supabase()
        else:
            _supabase_admin_client = get_supabase()
    return _supabase_admin_client


# ── Direct REST helper (works with any key format) ─────────
import httpx


def db_request(method: str, table: str, params: dict = None, body: dict = None,
               filters: str = "", single: bool = False):
    """
    Make a direct REST request to the Supabase PostgREST API.
    Works regardless of key format.
    """
    url = f"{SUPABASE_URL}/rest/v1/{table}{filters}"
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }
    if single:
        headers["Accept"] = "application/vnd.pgrst.object+json"

    try:
        with httpx.Client(timeout=15) as client:
            if method == "GET":
                headers["Range-Unit"] = "items"
                headers["Range"] = "0-9999"
                resp = client.get(url, headers=headers, params=params)
            elif method == "POST":
                resp = client.post(url, headers=headers, json=body, params=params)
            elif method == "PATCH":
                resp = client.patch(url, headers=headers, json=body, params=params)
            elif method == "DELETE":
                resp = client.delete(url, headers=headers, params=params)
            else:
                raise ValueError(f"Unknown method: {method}")

            # 200 OK, 201 Created, 206 Partial Content are all valid
            if resp.status_code >= 400:
                # 416 = Range Not Satisfiable (empty table) — return empty
                if resp.status_code == 416:
                    return []
                detail = resp.text
                try:
                    detail = resp.json().get("message", resp.text)
                except Exception:
                    pass
                raise Exception(f"Supabase REST error ({resp.status_code}): {detail}")

            if resp.status_code == 204 or not resp.text:
                return None
            return resp.json()
    except httpx.ConnectError:
        raise Exception("Cannot connect to Supabase. Check your SUPABASE_URL.")


def db_rpc(function_name: str, params: dict = None):
    """Call a Supabase RPC function."""
    url = f"{SUPABASE_URL}/rest/v1/rpc/{function_name}"
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
    }
    with httpx.Client(timeout=15) as client:
        resp = client.post(url, headers=headers, json=params or {})
        if resp.status_code >= 400:
            raise Exception(f"RPC error: {resp.text}")
        return resp.json() if resp.text else None


# ── Supabase Storage helper ─────────────────────────────────
def upload_to_storage(bucket: str, path: str, file_data: bytes, content_type: str = "image/png"):
    """Upload a file to Supabase Storage."""
    url = f"{SUPABASE_URL}/storage/v1/object/{bucket}/{path}"
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": content_type,
    }
    with httpx.Client(timeout=30) as client:
        resp = client.post(url, headers=headers, content=file_data)
        if resp.status_code >= 400:
            raise Exception(f"Storage upload error: {resp.text}")
    return f"{SUPABASE_URL}/storage/v1/object/public/{bucket}/{path}"


# ── Robust REST Fallback Mock Client ────────────────────────
class MockResponse:
    def __init__(self, data):
        self.data = data
        self.count = len(data) if isinstance(data, list) else (1 if data else 0)

class MockQueryBuilder:
    def __init__(self, table):
        self.table = table
        self.method = "GET"
        self._select = "*"
        self._filters = []
        self._body = None

    def select(self, columns="*", count=None):
        self.method = "GET"
        self._select = columns
        return self

    def insert(self, data):
        self.method = "POST"
        self._body = data
        return self

    def update(self, data):
        self.method = "PATCH"
        self._body = data
        return self

    def delete(self):
        self.method = "DELETE"
        return self

    def eq(self, column, value):
        self._filters.append(f"{column}=eq.{value}")
        return self

    def neq(self, column, value):
        self._filters.append(f"{column}=neq.{value}")
        return self

    def gte(self, column, value):
        self._filters.append(f"{column}=gte.{value}")
        return self

    def lte(self, column, value):
        self._filters.append(f"{column}=lte.{value}")
        return self

    def lt(self, column, value):
        self._filters.append(f"{column}=lt.{value}")
        return self

    def gt(self, column, value):
        self._filters.append(f"{column}=gt.{value}")
        return self

    def order(self, column, desc=False):
        self._filters.append(f"order={column}.{'desc' if desc else 'asc'}")
        return self

    def limit(self, count):
        self._filters.append(f"limit={count}")
        return self

    def in_(self, column, values):
        val_str = ",".join(str(v) for v in values)
        self._filters.append(f"{column}=in.({val_str})")
        return self

    def or_(self, condition):
        self._filters.append(f"or=({condition})")
        return self

    def execute(self):
        filter_str = ""
        parts = []
        if self.method == "GET":
            parts.append(f"select={self._select}")
        parts.extend(self._filters)
        if parts:
            filter_str = "?" + "&".join(parts)
        
        res = db_request(self.method, self.table, body=self._body, filters=filter_str)
        return MockResponse(res if res is not None else [])

class MockSupabaseClient:
    def table(self, table_name):
        return MockQueryBuilder(table_name)

supabase_admin = MockSupabaseClient()
