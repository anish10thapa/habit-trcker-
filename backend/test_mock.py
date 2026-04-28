import config

class MockResponse:
    def __init__(self, data):
        self.data = data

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
        
        res = config.db_request(self.method, self.table, body=self._body, filters=filter_str)
        return MockResponse(res if res is not None else [])

class MockSupabaseClient:
    def table(self, table_name):
        return MockQueryBuilder(table_name)

config.supabase_admin = MockSupabaseClient()

# Test calendar insert
print("Testing calendar events fetch...")
res = config.supabase_admin.table("calendar_events").select("*").eq("user_id", "test").gte("event_date", "2026-01-01").lt("event_date", "2026-02-01").order("event_date").execute()
print("Success:", getattr(res, "data", None))
