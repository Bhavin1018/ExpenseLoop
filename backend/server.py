"""ExpenseLoop backend - FastAPI + MongoDB.

All routes are prefixed with /api.
"""
from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = os.environ.get("JWT_ALGO", "HS256")
JWT_EXPIRE_HOURS = int(os.environ.get("JWT_EXPIRE_HOURS", "720"))
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="ExpenseLoop API")
api = APIRouter(prefix="/api")
auth_scheme = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
log = logging.getLogger("expenseloop")


# ---------- helpers ----------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def make_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": int(now_utc().timestamp()),
        "exp": int((now_utc() + timedelta(hours=JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def strip_mongo(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    doc.pop("_id", None)
    return doc


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(auth_scheme),
) -> dict:
    if not creds or not creds.credentials:
        raise HTTPException(status_code=401, detail="Missing token")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {e}")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------- models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1, max_length=80)
    default_currency: str = "USD"


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class AuthOut(BaseModel):
    token: str
    user: dict


class UserUpdate(BaseModel):
    name: str | None = None
    default_currency: str | None = None


class GroupIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    type: Literal["trip", "home", "couple", "office", "friends", "other"] = "friends"
    currency: str = "USD"
    cover_url: str | None = None


class GroupMemberIn(BaseModel):
    email: EmailStr


class SplitShare(BaseModel):
    user_id: str
    # Amount in group currency that this user is responsible for.
    amount: float


class ExpenseIn(BaseModel):
    group_id: str
    description: str = Field(min_length=1, max_length=140)
    amount: float = Field(gt=0)
    currency: str = "USD"
    category: str | None = None
    paid_by: str  # user_id
    split_method: Literal["equal", "exact", "percentage", "shares"] = "equal"
    # For equal: list of user_ids participating. For exact: SplitShare list.
    # For percentage: SplitShare amount is the percent (0-100).
    # For shares: SplitShare amount is the share count.
    participants: list[str] | None = None
    shares: list[SplitShare] | None = None
    notes: str | None = None
    date: datetime | None = None


class SettlementIn(BaseModel):
    group_id: str
    from_user: str
    to_user: str
    amount: float = Field(gt=0)
    currency: str = "USD"
    notes: str | None = None


class CategorizeIn(BaseModel):
    description: str
    amount: float | None = None


# ---------- routes: health ----------
@api.get("/")
async def root():
    return {"app": "ExpenseLoop", "status": "ok"}


# ---------- routes: auth ----------
@api.post("/auth/register", response_model=AuthOut)
async def register(body: RegisterIn):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = new_id()
    user_doc = {
        "id": uid,
        "email": body.email.lower(),
        "name": body.name.strip(),
        "default_currency": body.default_currency.upper(),
        "password_hash": hash_password(body.password),
        "created_at": now_utc().isoformat(),
        "avatar_color": _avatar_color(uid),
    }
    await db.users.insert_one(user_doc)
    safe = {k: v for k, v in user_doc.items() if k != "password_hash"}
    safe.pop("_id", None)
    return {"token": make_token(uid), "user": safe}


@api.post("/auth/login", response_model=AuthOut)
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    user.pop("_id", None)
    user.pop("password_hash", None)
    return {"token": make_token(user["id"]), "user": user}


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


@api.patch("/auth/me")
async def update_me(body: UserUpdate, user=Depends(get_current_user)):
    update: dict[str, Any] = {}
    if body.name is not None:
        update["name"] = body.name.strip()
    if body.default_currency is not None:
        update["default_currency"] = body.default_currency.upper()
    if update:
        await db.users.update_one({"id": user["id"]}, {"$set": update})
    return await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})


def _avatar_color(seed: str) -> str:
    palette = ["#1E3A2B", "#C84C31", "#D4A373", "#457B9D", "#287554", "#E9C46A", "#8B5E3C"]
    return palette[sum(ord(c) for c in seed) % len(palette)]


# ---------- routes: groups ----------
@api.post("/groups")
async def create_group(body: GroupIn, user=Depends(get_current_user)):
    gid = new_id()
    doc = {
        "id": gid,
        "name": body.name.strip(),
        "type": body.type,
        "currency": body.currency.upper(),
        "cover_url": body.cover_url,
        "created_by": user["id"],
        "created_at": now_utc().isoformat(),
        "members": [user["id"]],
    }
    await db.groups.insert_one(doc)
    await _log_activity(gid, user["id"], "group_created", {"name": body.name})
    doc.pop("_id", None)
    return await _hydrate_group(doc, user["id"])


@api.get("/groups")
async def list_groups(user=Depends(get_current_user)):
    cursor = db.groups.find({"members": user["id"]}, {"_id": 0}).sort("created_at", -1)
    groups = await cursor.to_list(500)
    return [await _hydrate_group(g, user["id"]) for g in groups]


@api.get("/groups/{group_id}")
async def get_group(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    return await _hydrate_group(g, user["id"])


@api.post("/groups/{group_id}/members")
async def add_member(group_id: str, body: GroupMemberIn, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    target = await db.users.find_one({"email": body.email.lower()}, {"_id": 0, "password_hash": 0})
    if not target:
        raise HTTPException(status_code=404, detail="User with that email not found")
    if target["id"] in g["members"]:
        raise HTTPException(status_code=400, detail="User already in group")
    await db.groups.update_one({"id": group_id}, {"$addToSet": {"members": target["id"]}})
    await _log_activity(group_id, user["id"], "member_added", {"member_id": target["id"], "member_name": target["name"]})
    g["members"].append(target["id"])
    g.pop("_id", None)
    return await _hydrate_group(g, user["id"])


@api.delete("/groups/{group_id}")
async def delete_group(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "created_by": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found or not owner")
    await db.groups.delete_one({"id": group_id})
    await db.expenses.delete_many({"group_id": group_id})
    await db.settlements.delete_many({"group_id": group_id})
    await db.activity.delete_many({"group_id": group_id})
    return {"ok": True}


async def _hydrate_group(g: dict, current_user_id: str) -> dict:
    members = await db.users.find(
        {"id": {"$in": g["members"]}}, {"_id": 0, "password_hash": 0}
    ).to_list(200)
    g["member_profiles"] = members
    # compute current user's net balance in this group
    balances = await _compute_group_balances(g["id"])
    g["your_balance"] = balances.get(current_user_id, 0.0)
    g["total_spend"] = await _group_total_spend(g["id"])
    return g


async def _group_total_spend(group_id: str) -> float:
    pipeline = [
        {"$match": {"group_id": group_id}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]
    res = await db.expenses.aggregate(pipeline).to_list(1)
    return float(res[0]["total"]) if res else 0.0


# ---------- routes: expenses ----------
def _build_splits(body: ExpenseIn, members: list[str]) -> list[dict]:
    """Return [{user_id, amount}] summing to body.amount."""
    if body.split_method == "equal":
        participants = body.participants or members
        if not participants:
            raise HTTPException(status_code=400, detail="No participants")
        share = round(body.amount / len(participants), 2)
        splits = [{"user_id": u, "amount": share} for u in participants]
        # Adjust last split for rounding
        diff = round(body.amount - share * len(participants), 2)
        if splits and diff:
            splits[-1]["amount"] = round(splits[-1]["amount"] + diff, 2)
        return splits
    if body.split_method == "exact":
        if not body.shares:
            raise HTTPException(status_code=400, detail="shares required for exact split")
        total = round(sum(s.amount for s in body.shares), 2)
        if abs(total - round(body.amount, 2)) > 0.01:
            raise HTTPException(status_code=400, detail=f"Shares ({total}) must equal amount ({body.amount})")
        return [{"user_id": s.user_id, "amount": round(s.amount, 2)} for s in body.shares]
    if body.split_method == "percentage":
        if not body.shares:
            raise HTTPException(status_code=400, detail="shares required for percentage split")
        total_pct = sum(s.amount for s in body.shares)
        if abs(total_pct - 100) > 0.5:
            raise HTTPException(status_code=400, detail=f"Percentages must sum to 100, got {total_pct}")
        return [
            {"user_id": s.user_id, "amount": round(body.amount * s.amount / 100, 2)}
            for s in body.shares
        ]
    if body.split_method == "shares":
        if not body.shares:
            raise HTTPException(status_code=400, detail="shares required")
        total_shares = sum(s.amount for s in body.shares)
        if total_shares <= 0:
            raise HTTPException(status_code=400, detail="Total shares must be > 0")
        return [
            {"user_id": s.user_id, "amount": round(body.amount * s.amount / total_shares, 2)}
            for s in body.shares
        ]
    raise HTTPException(status_code=400, detail="Invalid split_method")


@api.post("/expenses")
async def create_expense(body: ExpenseIn, user=Depends(get_current_user)):
    group = await db.groups.find_one({"id": body.group_id, "members": user["id"]})
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    if body.paid_by not in group["members"]:
        raise HTTPException(status_code=400, detail="paid_by must be a group member")
    splits = _build_splits(body, group["members"])
    eid = new_id()
    doc = {
        "id": eid,
        "group_id": body.group_id,
        "description": body.description.strip(),
        "amount": round(body.amount, 2),
        "currency": body.currency.upper(),
        "category": body.category or "general",
        "paid_by": body.paid_by,
        "split_method": body.split_method,
        "splits": splits,
        "notes": body.notes,
        "date": (body.date or now_utc()).isoformat() if isinstance(body.date or now_utc(), datetime) else str(body.date),
        "created_at": now_utc().isoformat(),
        "created_by": user["id"],
    }
    # Ensure date stored as ISO string
    doc["date"] = (body.date or now_utc()).isoformat()
    await db.expenses.insert_one(doc)
    await _log_activity(body.group_id, user["id"], "expense_created", {
        "expense_id": eid, "description": body.description, "amount": body.amount, "currency": body.currency,
    })
    doc.pop("_id", None)
    return doc


@api.get("/expenses")
async def list_expenses(group_id: str | None = None, user=Depends(get_current_user)):
    q: dict[str, Any] = {}
    if group_id:
        g = await db.groups.find_one({"id": group_id, "members": user["id"]})
        if not g:
            raise HTTPException(status_code=404, detail="Group not found")
        q["group_id"] = group_id
    else:
        # all groups user is in
        groups = await db.groups.find({"members": user["id"]}, {"_id": 0, "id": 1}).to_list(500)
        q["group_id"] = {"$in": [g["id"] for g in groups]}
    cursor = db.expenses.find(q, {"_id": 0}).sort("date", -1).limit(500)
    return await cursor.to_list(500)


@api.get("/expenses/{expense_id}")
async def get_expense(expense_id: str, user=Depends(get_current_user)):
    e = await db.expenses.find_one({"id": expense_id}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": e["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    return e


@api.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str, user=Depends(get_current_user)):
    e = await db.expenses.find_one({"id": expense_id})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": e["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.expenses.delete_one({"id": expense_id})
    await _log_activity(e["group_id"], user["id"], "expense_deleted", {"description": e["description"]})
    return {"ok": True}


# ---------- routes: settlements ----------
@api.post("/settlements")
async def create_settlement(body: SettlementIn, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": body.group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    if body.from_user not in g["members"] or body.to_user not in g["members"]:
        raise HTTPException(status_code=400, detail="Users must be in group")
    sid = new_id()
    doc = {
        "id": sid,
        "group_id": body.group_id,
        "from_user": body.from_user,
        "to_user": body.to_user,
        "amount": round(body.amount, 2),
        "currency": body.currency.upper(),
        "notes": body.notes,
        "created_by": user["id"],
        "created_at": now_utc().isoformat(),
    }
    await db.settlements.insert_one(doc)
    doc.pop("_id", None)
    await _log_activity(body.group_id, user["id"], "settlement", doc)
    return doc


@api.get("/settlements")
async def list_settlements(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    cursor = db.settlements.find({"group_id": group_id}, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(500)


# ---------- routes: balances ----------
async def _compute_group_balances(group_id: str) -> dict[str, float]:
    """Return {user_id: net_balance}. Positive = is owed; Negative = owes."""
    balances: dict[str, float] = {}
    async for e in db.expenses.find({"group_id": group_id}, {"_id": 0}):
        payer = e["paid_by"]
        balances[payer] = balances.get(payer, 0.0) + float(e["amount"])
        for sp in e["splits"]:
            balances[sp["user_id"]] = balances.get(sp["user_id"], 0.0) - float(sp["amount"])
    async for s in db.settlements.find({"group_id": group_id}, {"_id": 0}):
        # from_user pays to_user => from_user's debt reduces, to_user's credit reduces
        balances[s["from_user"]] = balances.get(s["from_user"], 0.0) + float(s["amount"])
        balances[s["to_user"]] = balances.get(s["to_user"], 0.0) - float(s["amount"])
    return {k: round(v, 2) for k, v in balances.items()}


def _simplify_debts(balances: dict[str, float]) -> list[dict]:
    """Greedy minimization of transactions."""
    creditors = sorted([(u, b) for u, b in balances.items() if b > 0.01], key=lambda x: -x[1])
    debtors = sorted([(u, -b) for u, b in balances.items() if b < -0.01], key=lambda x: -x[1])
    i = j = 0
    txns: list[dict] = []
    while i < len(debtors) and j < len(creditors):
        d_user, d_amt = debtors[i]
        c_user, c_amt = creditors[j]
        pay = round(min(d_amt, c_amt), 2)
        if pay > 0.01:
            txns.append({"from_user": d_user, "to_user": c_user, "amount": pay})
        d_amt -= pay
        c_amt -= pay
        if d_amt < 0.01:
            i += 1
        else:
            debtors[i] = (d_user, d_amt)
        if c_amt < 0.01:
            j += 1
        else:
            creditors[j] = (c_user, c_amt)
    return txns


@api.get("/groups/{group_id}/balances")
async def group_balances(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    balances = await _compute_group_balances(group_id)
    simplified = _simplify_debts(balances)
    profiles = await db.users.find(
        {"id": {"$in": list(balances.keys()) or g["members"]}}, {"_id": 0, "password_hash": 0}
    ).to_list(200)
    return {
        "balances": [{"user_id": u, "amount": a} for u, a in balances.items()],
        "simplified": simplified,
        "profiles": profiles,
        "currency": g["currency"],
    }


# ---------- routes: dashboard / activity ----------
@api.get("/dashboard")
async def dashboard(user=Depends(get_current_user)):
    groups = await db.groups.find({"members": user["id"]}, {"_id": 0}).to_list(500)
    you_owe = 0.0
    you_are_owed = 0.0
    per_group: list[dict] = []
    for g in groups:
        b = await _compute_group_balances(g["id"])
        net = b.get(user["id"], 0.0)
        if net > 0:
            you_are_owed += net
        else:
            you_owe += -net
        per_group.append({"group_id": g["id"], "name": g["name"], "type": g["type"], "currency": g["currency"], "net": round(net, 2)})

    # Monthly spend = sum of YOUR shares this month across groups
    month_start = now_utc().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    monthly_spend = 0.0
    cursor = db.expenses.find(
        {"group_id": {"$in": [g["id"] for g in groups]}, "date": {"$gte": month_start.isoformat()}},
        {"_id": 0},
    )
    async for e in cursor:
        for sp in e["splits"]:
            if sp["user_id"] == user["id"]:
                monthly_spend += float(sp["amount"])
                break

    activity = await db.activity.find(
        {"group_id": {"$in": [g["id"] for g in groups]}}, {"_id": 0}
    ).sort("created_at", -1).limit(20).to_list(20)

    return {
        "you_owe": round(you_owe, 2),
        "you_are_owed": round(you_are_owed, 2),
        "net": round(you_are_owed - you_owe, 2),
        "monthly_spend": round(monthly_spend, 2),
        "currency": user.get("default_currency", "USD"),
        "groups": per_group,
        "activity": activity,
    }


@api.get("/activity")
async def list_activity(user=Depends(get_current_user)):
    groups = await db.groups.find({"members": user["id"]}, {"_id": 0, "id": 1}).to_list(500)
    gids = [g["id"] for g in groups]
    cursor = db.activity.find({"group_id": {"$in": gids}}, {"_id": 0}).sort("created_at", -1).limit(200)
    return await cursor.to_list(200)


async def _log_activity(group_id: str, user_id: str, action: str, meta: dict | None = None) -> None:
    doc = {
        "id": new_id(),
        "group_id": group_id,
        "user_id": user_id,
        "action": action,
        "meta": meta or {},
        "created_at": now_utc().isoformat(),
    }
    await db.activity.insert_one(doc)


# ---------- routes: AI ----------
CATEGORIES = [
    "food", "groceries", "transport", "rent", "utilities", "entertainment",
    "travel", "shopping", "health", "subscriptions", "fees", "general",
]


def _llm_chat():
    """Lazy init - import here so server still starts if package missing."""
    from emergentintegrations.llm.chat import LlmChat
    return LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"expenseloop-{new_id()}",
        system_message=(
            "You are ExpenseLoop AI — a concise, helpful personal-finance assistant for an "
            "expense-splitting app. Answer briefly and pragmatically. Never include markdown headers."
        ),
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")


@api.post("/ai/categorize")
async def ai_categorize(body: CategorizeIn, user=Depends(get_current_user)):
    from emergentintegrations.llm.chat import UserMessage
    chat = _llm_chat()
    prompt = (
        f"Pick ONE category for this expense from this list: {', '.join(CATEGORIES)}.\n"
        f"Reply with just the single word category.\n"
        f"Expense: \"{body.description}\""
    )
    if body.amount:
        prompt += f"\nAmount: {body.amount}"
    try:
        resp = await chat.send_message(UserMessage(text=prompt))
        cat = (resp or "general").strip().lower().split()[0].strip(".,")
        if cat not in CATEGORIES:
            cat = "general"
    except Exception as e:
        log.warning(f"AI categorize failed: {e}")
        cat = "general"
    return {"category": cat}


@api.get("/ai/insights")
async def ai_insights(user=Depends(get_current_user)):
    from emergentintegrations.llm.chat import UserMessage
    # Build context: last 60 days expenses for this user
    groups = await db.groups.find({"members": user["id"]}, {"_id": 0, "id": 1, "name": 1}).to_list(500)
    gids = [g["id"] for g in groups]
    gname = {g["id"]: g["name"] for g in groups}
    cutoff = (now_utc() - timedelta(days=60)).isoformat()
    expenses = await db.expenses.find(
        {"group_id": {"$in": gids}, "date": {"$gte": cutoff}}, {"_id": 0}
    ).sort("date", -1).limit(200).to_list(200)
    if not expenses:
        return {"insights": [
            {"title": "Welcome to ExpenseLoop", "body": "Add your first expense to unlock AI-powered insights about your spending."}
        ]}

    # Aggregate user's share by category and by group
    by_cat: dict[str, float] = {}
    by_group: dict[str, float] = {}
    your_total = 0.0
    for e in expenses:
        for sp in e["splits"]:
            if sp["user_id"] == user["id"]:
                amt = float(sp["amount"])
                your_total += amt
                by_cat[e.get("category", "general")] = by_cat.get(e.get("category", "general"), 0.0) + amt
                by_group[e["group_id"]] = by_group.get(e["group_id"], 0.0) + amt
                break

    summary = {
        "your_total_60d": round(your_total, 2),
        "by_category": {k: round(v, 2) for k, v in by_cat.items()},
        "by_group": {gname.get(k, k): round(v, 2) for k, v in by_group.items()},
        "currency": user.get("default_currency", "USD"),
    }
    prompt = (
        "Given the user's last-60-days expense summary, produce exactly 3 short insights "
        "(personal finance tips, patterns, or alerts). Each insight must be one sentence, "
        "max 18 words, friendly, specific, actionable. Output a strict JSON array of objects "
        "with keys: title (3-5 words), body (one sentence). No markdown. No prose outside the JSON.\n\n"
        f"Data: {summary}"
    )
    try:
        resp = await chat_send(prompt)
        insights = _parse_insights(resp)
    except Exception as e:
        log.warning(f"AI insights failed: {e}")
        insights = _fallback_insights(summary)
    return {"insights": insights, "summary": summary}


async def chat_send(prompt: str) -> str:
    from emergentintegrations.llm.chat import UserMessage
    chat = _llm_chat()
    return await chat.send_message(UserMessage(text=prompt))


def _parse_insights(text: str) -> list[dict]:
    import json, re
    text = text.strip()
    # extract JSON array
    m = re.search(r"\[.*\]", text, re.DOTALL)
    if not m:
        return _fallback_insights({})
    try:
        data = json.loads(m.group(0))
        out = []
        for it in data[:5]:
            if isinstance(it, dict) and "title" in it and "body" in it:
                out.append({"title": str(it["title"])[:60], "body": str(it["body"])[:200]})
        return out or _fallback_insights({})
    except Exception:
        return _fallback_insights({})


def _fallback_insights(summary: dict) -> list[dict]:
    return [
        {"title": "Welcome", "body": "Log a few more expenses to unlock personalized AI insights."},
        {"title": "Stay on track", "body": "Settle balances weekly to keep groups stress-free."},
        {"title": "Budget tip", "body": "Tag recurring expenses for clearer monthly spend trends."},
    ]


# ---------- app wiring ----------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.groups.create_index("members")
    await db.expenses.create_index("group_id")
    await db.expenses.create_index("date")
    await db.settlements.create_index("group_id")
    await db.activity.create_index("group_id")
    log.info("ExpenseLoop API ready")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
