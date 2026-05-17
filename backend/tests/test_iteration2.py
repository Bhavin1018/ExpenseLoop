"""ExpenseLoop iteration 2 tests - pending invites, notifications, push tokens, FX, admin."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://split-ai-demo.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
ROOT = BASE_URL

SUFFIX = uuid.uuid4().hex[:8]
ALEX = {"email": f"alex2_{SUFFIX}@example.com", "password": "password123", "name": "Alex2 M", "default_currency": "USD"}
SAM = {"email": f"sam2_{SUFFIX}@example.com", "password": "password123", "name": "Sam2 L", "default_currency": "USD"}
PENDING_EMAIL = f"pending_{SUFFIX}@example.com"
NEW_USER = {"email": PENDING_EMAIL, "password": "password123", "name": "Pending User", "default_currency": "USD"}

state: dict = {}


def _h(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---------- setup users + group ----------
def test_setup_users_and_group():
    for u in (ALEX, SAM):
        r = requests.post(f"{API}/auth/register", json=u)
        assert r.status_code == 200, r.text
        state[u["email"]] = r.json()
    state["alex_token"] = state[ALEX["email"]]["token"]
    state["sam_token"] = state[SAM["email"]]["token"]
    state["alex_id"] = state[ALEX["email"]]["user"]["id"]
    state["sam_id"] = state[SAM["email"]]["user"]["id"]

    r = requests.post(f"{API}/groups",
                      json={"name": "TEST_Inv Group", "type": "trip", "currency": "USD"},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    state["group_id"] = r.json()["id"]


# ---------- Pending invites flow ----------
def test_add_registered_member_sam_succeeds():
    r = requests.post(f"{API}/groups/{state['group_id']}/members",
                      json={"email": SAM["email"]},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    g = r.json()
    assert state["sam_id"] in g["members"]


def test_invite_unregistered_creates_pending_no_404():
    r = requests.post(f"{API}/groups/{state['group_id']}/members",
                      json={"email": PENDING_EMAIL},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    g = r.json()
    # Pending: member count still 2
    assert len(g["members"]) == 2


def test_get_pending_invites_lists_invite():
    r = requests.get(f"{API}/groups/{state['group_id']}/invites",
                     headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    invites = r.json()
    assert isinstance(invites, list)
    matched = [i for i in invites if i["email"] == PENDING_EMAIL]
    assert len(matched) == 1, f"Expected one invite for {PENDING_EMAIL}, got {invites}"
    state["invite_id"] = matched[0]["id"]
    assert '"_id"' not in r.text


def test_duplicate_invite_same_email_400():
    r = requests.post(f"{API}/groups/{state['group_id']}/members",
                      json={"email": PENDING_EMAIL},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 400, r.text


def test_cancel_pending_invite():
    # Create a 2nd pending to delete
    extra_email = f"extra_{SUFFIX}@example.com"
    r = requests.post(f"{API}/groups/{state['group_id']}/members",
                      json={"email": extra_email},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 200
    invites = requests.get(f"{API}/groups/{state['group_id']}/invites",
                           headers=_h(state["alex_token"])).json()
    extra_inv = [i for i in invites if i["email"] == extra_email][0]
    dr = requests.delete(f"{API}/groups/{state['group_id']}/invites/{extra_inv['id']}",
                         headers=_h(state["alex_token"]))
    assert dr.status_code == 200
    # Verify gone
    after = requests.get(f"{API}/groups/{state['group_id']}/invites",
                         headers=_h(state["alex_token"])).json()
    assert not any(i["id"] == extra_inv["id"] for i in after)


def test_register_pending_user_auto_claims_invite():
    r = requests.post(f"{API}/auth/register", json=NEW_USER)
    assert r.status_code == 200, r.text
    state["pending_token"] = r.json()["token"]
    state["pending_id"] = r.json()["user"]["id"]
    # GET groups should include the group
    gr = requests.get(f"{API}/groups", headers=_h(state["pending_token"]))
    assert gr.status_code == 200
    ids = [g["id"] for g in gr.json()]
    assert state["group_id"] in ids, f"Pending user not auto-added: {ids}"


def test_pending_invites_cleared_after_claim():
    r = requests.get(f"{API}/groups/{state['group_id']}/invites",
                     headers=_h(state["alex_token"]))
    assert r.status_code == 200
    assert not any(i["email"] == PENDING_EMAIL for i in r.json())


# ---------- Notifications ----------
def test_notifications_after_invite_for_sam():
    r = requests.get(f"{API}/notifications", headers=_h(state["sam_token"]))
    assert r.status_code == 200, r.text
    body = r.json()
    assert "items" in body and "unread" in body
    types = [n["type"] for n in body["items"]]
    assert "group_invite" in types, f"No group_invite notification for sam: {types}"
    state["sam_unread_before"] = body["unread"]


def test_expense_added_notifies_other_members():
    body = {
        "group_id": state["group_id"],
        "description": "TEST_Notif Dinner",
        "amount": 30.0,
        "currency": "USD",
        "paid_by": state["alex_id"],
        "split_method": "equal",
        "participants": [state["alex_id"], state["sam_id"]],
    }
    r = requests.post(f"{API}/expenses", json=body, headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    n = requests.get(f"{API}/notifications", headers=_h(state["sam_token"])).json()
    assert any(it["type"] == "expense_added" for it in n["items"])


def test_settlement_notifies_payee():
    body = {
        "group_id": state["group_id"],
        "from_user": state["sam_id"],
        "to_user": state["alex_id"],
        "amount": 5.0,
        "currency": "USD",
    }
    r = requests.post(f"{API}/settlements", json=body, headers=_h(state["sam_token"]))
    assert r.status_code == 200, r.text
    n = requests.get(f"{API}/notifications", headers=_h(state["alex_token"])).json()
    assert any(it["type"] == "settled_up" for it in n["items"]), \
        f"No settled_up notif: {[i['type'] for i in n['items']]}"


def test_mark_one_notification_read():
    items = requests.get(f"{API}/notifications", headers=_h(state["sam_token"])).json()["items"]
    target = next((i for i in items if not i.get("read_at")), None)
    assert target is not None, "No unread to mark"
    r = requests.post(f"{API}/notifications/{target['id']}/read", headers=_h(state["sam_token"]))
    assert r.status_code == 200
    after = requests.get(f"{API}/notifications", headers=_h(state["sam_token"])).json()
    new_target = next((i for i in after["items"] if i["id"] == target["id"]), None)
    assert new_target["read_at"] is not None


def test_mark_all_notifications_read():
    r = requests.post(f"{API}/notifications/read-all", headers=_h(state["sam_token"]))
    assert r.status_code == 200
    after = requests.get(f"{API}/notifications", headers=_h(state["sam_token"])).json()
    assert after["unread"] == 0


# ---------- Push token ----------
def test_register_push_token():
    r = requests.post(f"{API}/push/register-token",
                      json={"token": "ExponentPushToken[TEST_TOKEN_12345]", "platform": "ios"},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text
    assert r.json().get("ok") is True


def test_unregister_push_token():
    r = requests.post(f"{API}/push/unregister-token",
                      json={"token": "ExponentPushToken[TEST_TOKEN_12345]"},
                      headers=_h(state["alex_token"]))
    assert r.status_code == 200, r.text


def test_push_register_requires_auth():
    r = requests.post(f"{API}/push/register-token",
                      json={"token": "ExponentPushToken[X]", "platform": "ios"})
    assert r.status_code == 401


# ---------- FX ----------
def test_fx_rates_usd():
    r = requests.get(f"{API}/fx/rates?base=USD", timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["base"] == "USD"
    assert isinstance(data["rates"], dict)
    assert len(data["rates"]) >= 100, f"Expected 100+ rates, got {len(data['rates'])}"
    assert "EUR" in data["rates"]
    assert "INR" in data["rates"]


def test_fx_convert_usd_eur():
    r = requests.get(f"{API}/fx/convert?amount=100&from_=USD&to=EUR", timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "converted" in data and "rate" in data
    assert data["rate"] > 0
    assert data["converted"] > 0


def test_fx_convert_same_currency():
    r = requests.get(f"{API}/fx/convert?amount=42.5&from_=USD&to=USD")
    assert r.status_code == 200
    data = r.json()
    assert data["rate"] == 1.0
    assert data["converted"] == 42.5


# ---------- Admin ----------
def test_admin_overview_forbidden_for_non_admin():
    r = requests.get(f"{API}/admin/overview", headers=_h(state["alex_token"]))
    assert r.status_code == 403


def test_admin_login_and_overview():
    r = requests.post(f"{API}/auth/login",
                      json={"email": "admin@expenseloop.app", "password": "AdminPass123!"})
    assert r.status_code == 200, r.text
    state["admin_token"] = r.json()["token"]

    r = requests.get(f"{API}/admin/overview", headers=_h(state["admin_token"]), timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    for k in ("users", "groups", "expenses", "settlements", "volume_30d_usd", "top_groups", "user_growth"):
        assert k in d, f"Missing key {k} in admin overview"
    assert isinstance(d["top_groups"], list)
    assert isinstance(d["user_growth"], list)


def test_admin_users_endpoint():
    r = requests.get(f"{API}/admin/users", headers=_h(state["admin_token"]))
    assert r.status_code == 200
    users = r.json()
    assert isinstance(users, list)
    assert len(users) >= 1
    assert all("password_hash" not in u for u in users)
    assert '"_id"' not in r.text


def test_admin_users_forbidden_non_admin():
    r = requests.get(f"{API}/admin/users", headers=_h(state["alex_token"]))
    assert r.status_code == 403


def test_admin_html_panel():
    r = requests.get(f"{ROOT}/admin")
    assert r.status_code == 200, r.text
    # Should be HTML; smoke check
    assert "<" in r.text
    ctype = r.headers.get("content-type", "")
    assert "html" in ctype.lower(), f"Expected HTML, got {ctype}"


# ---------- _id leak hygiene on new endpoints ----------
def test_no_id_leak_new_endpoints():
    endpoints = [
        f"{API}/notifications",
        f"{API}/groups/{state['group_id']}/invites",
        f"{API}/fx/rates?base=USD",
    ]
    for url in endpoints:
        r = requests.get(url, headers=_h(state["alex_token"]))
        assert r.status_code == 200, f"{url}: {r.status_code}"
        assert '"_id"' not in r.text, f"_id leak at {url}"


# ---------- Cleanup ----------
def test_zz_cleanup():
    requests.delete(f"{API}/groups/{state['group_id']}", headers=_h(state["alex_token"]))
