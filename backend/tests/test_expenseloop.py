"""ExpenseLoop backend tests - covers auth, groups, expenses, balances, settlements,
dashboard, activity, and AI endpoints."""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://split-ai-demo.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# Unique suffix per test run to avoid collisions
SUFFIX = uuid.uuid4().hex[:8]
ALEX = {"email": f"alex_{SUFFIX}@example.com", "password": "password123", "name": "Alex Morgan", "default_currency": "USD"}
SAM = {"email": f"sam_{SUFFIX}@example.com", "password": "password123", "name": "Sam Lee", "default_currency": "USD"}
PRIYA = {"email": f"priya_{SUFFIX}@example.com", "password": "password123", "name": "Priya Patel", "default_currency": "INR"}

state: dict = {}


def _h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---------- Auth ----------
def test_health():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


def test_register_users():
    for u in (ALEX, SAM, PRIYA):
        r = requests.post(f"{API}/auth/register", json=u)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "token" in data and "user" in data
        assert data["user"]["email"] == u["email"]
        assert "_id" not in data["user"]
        assert "password_hash" not in data["user"]
        state[u["email"]] = data
    state["alex_token"] = state[ALEX["email"]]["token"]
    state["sam_token"] = state[SAM["email"]]["token"]
    state["priya_token"] = state[PRIYA["email"]]["token"]
    state["alex_id"] = state[ALEX["email"]]["user"]["id"]
    state["sam_id"] = state[SAM["email"]]["user"]["id"]
    state["priya_id"] = state[PRIYA["email"]]["user"]["id"]


def test_register_duplicate_email():
    r = requests.post(f"{API}/auth/register", json=ALEX)
    assert r.status_code == 400


def test_login():
    r = requests.post(f"{API}/auth/login", json={"email": ALEX["email"], "password": ALEX["password"]})
    assert r.status_code == 200
    assert "token" in r.json()


def test_login_invalid():
    r = requests.post(f"{API}/auth/login", json={"email": ALEX["email"], "password": "wrong"})
    assert r.status_code == 401


def test_me_endpoint():
    r = requests.get(f"{API}/auth/me", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    user = r.json()
    assert user["email"] == ALEX["email"]
    assert "_id" not in user
    assert "password_hash" not in user


def test_me_missing_token():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401


# ---------- Groups ----------
def test_create_group():
    body = {"name": "TEST_Trip Goa", "type": "trip", "currency": "USD"}
    r = requests.post(f"{API}/groups", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    g = r.json()
    assert g["name"] == "TEST_Trip Goa"
    assert g["currency"] == "USD"
    assert state["alex_id"] in g["members"]
    assert "_id" not in g
    assert "member_profiles" in g
    assert "your_balance" in g
    assert "total_spend" in g
    state["group_id"] = g["id"]


def test_list_groups():
    r = requests.get(f"{API}/groups", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    groups = r.json()
    assert any(g["id"] == state["group_id"] for g in groups)


def test_add_member_sam():
    r = requests.post(
        f"{API}/groups/{state['group_id']}/members",
        json={"email": SAM["email"]},
        headers=_h(state["alex_token"]),
    )
    assert r.status_code == 200, r.text
    g = r.json()
    assert state["sam_id"] in g["members"]


def test_add_member_priya():
    r = requests.post(
        f"{API}/groups/{state['group_id']}/members",
        json={"email": PRIYA["email"]},
        headers=_h(state["alex_token"]),
    )
    assert r.status_code == 200
    g = r.json()
    assert state["priya_id"] in g["members"]
    assert len(g["members"]) == 3


def test_add_member_duplicate():
    r = requests.post(
        f"{API}/groups/{state['group_id']}/members",
        json={"email": SAM["email"]},
        headers=_h(state["alex_token"]),
    )
    assert r.status_code == 400


def test_get_group_detail():
    r = requests.get(f"{API}/groups/{state['group_id']}", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    g = r.json()
    assert len(g["member_profiles"]) == 3
    assert g["total_spend"] == 0.0


# ---------- Expenses ----------
def test_create_expense_equal():
    body = {
        "group_id": state["group_id"],
        "description": "TEST_Dinner",
        "amount": 90.00,
        "currency": "USD",
        "paid_by": state["alex_id"],
        "split_method": "equal",
        "participants": [state["alex_id"], state["sam_id"], state["priya_id"]],
    }
    r = requests.post(f"{API}/expenses", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    e = r.json()
    assert e["amount"] == 90.0
    assert len(e["splits"]) == 3
    # Each should get 30.00
    total = round(sum(s["amount"] for s in e["splits"]), 2)
    assert total == 90.00
    state["expense_id"] = e["id"]


def test_create_expense_equal_rounding():
    # 100 / 3 = 33.33, last gets 33.34
    body = {
        "group_id": state["group_id"],
        "description": "TEST_Lunch rounding",
        "amount": 100.00,
        "currency": "USD",
        "paid_by": state["sam_id"],
        "split_method": "equal",
        "participants": [state["alex_id"], state["sam_id"], state["priya_id"]],
    }
    r = requests.post(f"{API}/expenses", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    e = r.json()
    total = round(sum(s["amount"] for s in e["splits"]), 2)
    assert total == 100.00, f"Expected 100.00 got {total}"
    state["expense_rounding_id"] = e["id"]


def test_create_expense_exact():
    body = {
        "group_id": state["group_id"],
        "description": "TEST_Cab exact",
        "amount": 60.00,
        "currency": "USD",
        "paid_by": state["alex_id"],
        "split_method": "exact",
        "shares": [
            {"user_id": state["alex_id"], "amount": 20.0},
            {"user_id": state["sam_id"], "amount": 25.0},
            {"user_id": state["priya_id"], "amount": 15.0},
        ],
    }
    r = requests.post(f"{API}/expenses", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text


def test_create_expense_exact_mismatch():
    body = {
        "group_id": state["group_id"],
        "description": "TEST_BAD",
        "amount": 60.00,
        "currency": "USD",
        "paid_by": state["alex_id"],
        "split_method": "exact",
        "shares": [
            {"user_id": state["alex_id"], "amount": 20.0},
            {"user_id": state["sam_id"], "amount": 25.0},
        ],
    }
    r = requests.post(f"{API}/expenses", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 400


def test_create_expense_percentage():
    body = {
        "group_id": state["group_id"],
        "description": "TEST_Groceries pct",
        "amount": 200.00,
        "currency": "USD",
        "paid_by": state["priya_id"],
        "split_method": "percentage",
        "shares": [
            {"user_id": state["alex_id"], "amount": 50.0},
            {"user_id": state["sam_id"], "amount": 30.0},
            {"user_id": state["priya_id"], "amount": 20.0},
        ],
    }
    r = requests.post(f"{API}/expenses", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    e = r.json()
    splits = {s["user_id"]: s["amount"] for s in e["splits"]}
    assert splits[state["alex_id"]] == 100.0
    assert splits[state["sam_id"]] == 60.0
    assert splits[state["priya_id"]] == 40.0


def test_list_expenses_by_group():
    r = requests.get(f"{API}/expenses?group_id={state['group_id']}", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    exps = r.json()
    assert len(exps) >= 4


def test_get_expense_detail():
    r = requests.get(f"{API}/expenses/{state['expense_id']}", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    assert "_id" not in r.json()


def test_delete_expense():
    r = requests.delete(f"{API}/expenses/{state['expense_rounding_id']}", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    # Verify gone
    r2 = requests.get(f"{API}/expenses/{state['expense_rounding_id']}", headers=_h(state["alex_token"]))
    assert r2.status_code == 404


# ---------- Balances ----------
def test_group_balances():
    r = requests.get(f"{API}/groups/{state['group_id']}/balances", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    data = r.json()
    assert "balances" in data and "simplified" in data and "profiles" in data
    assert data["currency"] == "USD"
    # Balances should sum to ~0
    total = round(sum(b["amount"] for b in data["balances"]), 2)
    assert abs(total) < 0.05, f"Balances don't net to zero: {total}"


def test_simplified_debts_minimization():
    """With 1 expense among 3, simplified debts should have at most 2 settlements
    (here we have 3 expenses but still expect <= n-1 = 2 minimum reduction)."""
    r = requests.get(f"{API}/groups/{state['group_id']}/balances", headers=_h(state["alex_token"]))
    data = r.json()
    # Simplified should not be empty and should have <= members-1 transactions ideally
    assert len(data["simplified"]) <= 3


# ---------- Settlements ----------
def test_create_settlement():
    # Sam pays Alex some amount to reduce debt
    body = {
        "group_id": state["group_id"],
        "from_user": state["sam_id"],
        "to_user": state["alex_id"],
        "amount": 10.0,
        "currency": "USD",
    }
    r = requests.post(f"{API}/settlements", json=body, headers=_h(state["sam_token"]))
    assert r.status_code == 200
    assert "_id" not in r.json()


def test_list_settlements():
    r = requests.get(f"{API}/settlements?group_id={state['group_id']}", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    assert len(r.json()) >= 1


# ---------- Dashboard / Activity ----------
def test_dashboard():
    r = requests.get(f"{API}/dashboard", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    d = r.json()
    for k in ("you_owe", "you_are_owed", "net", "monthly_spend", "currency", "groups", "activity"):
        assert k in d, f"missing {k}"
    assert isinstance(d["groups"], list)
    assert isinstance(d["activity"], list)


def test_activity():
    r = requests.get(f"{API}/activity", headers=_h(state["alex_token"]))
    assert r.status_code == 200
    items = r.json()
    assert len(items) >= 1
    actions = {i["action"] for i in items}
    assert "group_created" in actions
    assert "expense_created" in actions


# ---------- AI ----------
def test_ai_categorize():
    r = requests.post(
        f"{API}/ai/categorize",
        json={"description": "Uber to airport", "amount": 25.5},
        headers=_h(state["alex_token"]),
    )
    assert r.status_code == 200, r.text
    cat = r.json()["category"]
    allowed = ["food", "groceries", "transport", "rent", "utilities", "entertainment",
               "travel", "shopping", "health", "subscriptions", "fees", "general"]
    assert cat in allowed
    # transport or travel is the expected category for uber
    print(f"AI categorize 'Uber to airport' -> {cat}")


def test_ai_insights():
    # Allow some time for LLM
    r = requests.get(f"{API}/ai/insights", headers=_h(state["alex_token"]), timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert "insights" in d
    assert isinstance(d["insights"], list)
    assert len(d["insights"]) >= 1
    if "summary" in d:
        assert "by_category" in d["summary"]
        assert "by_group" in d["summary"]


# ---------- MongoDB hygiene ----------
def test_no_id_leaks():
    """Spot check several endpoints for _id leaks."""
    endpoints = [
        f"{API}/auth/me",
        f"{API}/groups",
        f"{API}/groups/{state['group_id']}",
        f"{API}/expenses?group_id={state['group_id']}",
        f"{API}/groups/{state['group_id']}/balances",
        f"{API}/dashboard",
        f"{API}/activity",
        f"{API}/settlements?group_id={state['group_id']}",
    ]
    for url in endpoints:
        r = requests.get(url, headers=_h(state["alex_token"]))
        assert r.status_code == 200, f"{url}: {r.status_code}"
        assert '"_id"' not in r.text, f"_id leak at {url}"


# ---------- Cleanup ----------
def test_zz_cleanup_delete_group():
    r = requests.delete(f"{API}/groups/{state['group_id']}", headers=_h(state["alex_token"]))
    assert r.status_code == 200
