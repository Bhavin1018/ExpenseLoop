"""ExpenseLoop backend - FastAPI + MongoDB.

All routes are prefixed with /api.
"""
from __future__ import annotations

import hashlib
import logging
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = os.environ.get("JWT_ALGO", "HS256")
JWT_EXPIRE_HOURS = int(os.environ.get("JWT_EXPIRE_HOURS", "720"))
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get(
    "ALLOWED_ORIGINS", "http://localhost:8081,http://localhost:19006"
).split(",")]

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="ExpenseLoop API")
api = APIRouter(prefix="/api")
auth_scheme = HTTPBearer(auto_error=False)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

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
    password: str = Field(min_length=8)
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


class OcrReceiptIn(BaseModel):
    image_base64: str = Field(max_length=5_242_880)
    mime_type: str = "image/jpeg"


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str
    new_password: str = Field(min_length=8)


class ExpenseUpdate(BaseModel):
    description: str | None = Field(None, min_length=1, max_length=140)
    amount: float | None = Field(None, gt=0)
    category: str | None = None
    notes: str | None = None
    split_method: Literal["equal", "exact", "percentage", "shares"] | None = None
    participants: list[str] | None = None
    shares: list[SplitShare] | None = None


class JoinGroupIn(BaseModel):
    code: str = Field(min_length=4, max_length=64)


class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=500)


class RecurringIn(BaseModel):
    group_id: str
    description: str = Field(min_length=1, max_length=140)
    amount: float = Field(gt=0)
    currency: str = "USD"
    category: str | None = None
    paid_by: str
    split_method: Literal["equal", "exact", "percentage", "shares"] = "equal"
    participants: list[str] | None = None
    shares: list[SplitShare] | None = None
    cadence: Literal["weekly", "monthly"] = "monthly"


# ---------- routes: health ----------
@api.get("/")
async def root():
    return {"app": "ExpenseLoop", "status": "ok"}


# ---------- routes: auth ----------
@api.post("/auth/register", response_model=AuthOut)
@limiter.limit("5/minute")
async def register(request: Request, body: RegisterIn):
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
    await _claim_pending_invites(uid, body.email.lower())
    safe = {k: v for k, v in user_doc.items() if k != "password_hash"}
    safe.pop("_id", None)
    return {"token": make_token(uid), "user": safe}


@api.post("/auth/login", response_model=AuthOut)
@limiter.limit("10/minute")
async def login(request: Request, body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    await _claim_pending_invites(user["id"], user["email"])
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


@api.delete("/auth/me")
async def delete_account(user=Depends(get_current_user)):
    uid = user["id"]
    # Remove from all groups; delete groups where user is the sole member
    groups = await db.groups.find({"members": uid}, {"_id": 0}).to_list(500)
    for g in groups:
        members = g.get("members", [])
        if len(members) <= 1:
            await db.groups.delete_one({"id": g["id"]})
            await db.expenses.delete_many({"group_id": g["id"]})
            await db.settlements.delete_many({"group_id": g["id"]})
            await db.activity.delete_many({"group_id": g["id"]})
        else:
            await db.groups.update_one({"id": g["id"]}, {"$pull": {"members": uid}})
    await db.notifications.delete_many({"user_id": uid})
    await db.password_resets.delete_many({"user_id": uid})
    await db.users.delete_one({"id": uid})
    return {"ok": True}


@api.post("/auth/forgot-password")
@limiter.limit("5/minute")
async def forgot_password(request: Request, body: ForgotPasswordIn):
    user = await db.users.find_one({"email": body.email.lower()}, {"_id": 0, "id": 1})
    if not user:
        # Don't reveal whether the email exists
        return {"token": None, "message": "If that email is registered, a reset token has been generated."}
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    await db.password_resets.delete_many({"user_id": user["id"]})
    await db.password_resets.insert_one({
        "id": new_id(),
        "user_id": user["id"],
        "token_hash": token_hash,
        "expires_at": (now_utc() + timedelta(hours=1)).isoformat(),
        "created_at": now_utc().isoformat(),
    })
    return {"token": raw_token, "message": "Save this token — you'll need it to reset your password. It expires in 1 hour."}


@api.post("/auth/reset-password")
@limiter.limit("10/minute")
async def reset_password(request: Request, body: ResetPasswordIn):
    token_hash = hashlib.sha256(body.token.encode()).hexdigest()
    record = await db.password_resets.find_one({"token_hash": token_hash})
    if not record:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    if now_utc().isoformat() > record["expires_at"]:
        await db.password_resets.delete_one({"token_hash": token_hash})
        raise HTTPException(status_code=400, detail="Reset token has expired")
    await db.users.update_one(
        {"id": record["user_id"]},
        {"$set": {"password_hash": hash_password(body.new_password)}}
    )
    await db.password_resets.delete_one({"token_hash": token_hash})
    return {"ok": True}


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
        "invite_code": secrets.token_urlsafe(8),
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
    await _materialize_due_recurring(user["id"])
    g = await db.groups.find_one({"id": group_id, "members": user["id"]}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    return await _hydrate_group(g, user["id"])


@api.post("/groups/{group_id}/members")
async def add_member(group_id: str, body: GroupMemberIn, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    email = body.email.lower().strip()
    target = await db.users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    if target:
        if target["id"] in g["members"]:
            raise HTTPException(status_code=400, detail="User already in group")
        await db.groups.update_one({"id": group_id}, {"$addToSet": {"members": target["id"]}})
        await _log_activity(group_id, user["id"], "member_added", {"member_id": target["id"], "member_name": target["name"]})
        await _notify_user(target["id"], "group_invite",
            f"Added to {g['name']}",
            f"{user['name']} added you to {g['name']}.",
            {"group_id": group_id})
        g["members"].append(target["id"])
    else:
        # Pending invite — auto-claimed at register/login
        existing = await db.pending_invites.find_one({"group_id": group_id, "email": email})
        if existing:
            raise HTTPException(status_code=400, detail="Already invited")
        invite = {
            "id": new_id(),
            "group_id": group_id,
            "email": email,
            "invited_by": user["id"],
            "invited_by_name": user["name"],
            "group_name": g["name"],
            "created_at": now_utc().isoformat(),
        }
        await db.pending_invites.insert_one(invite)
        await _log_activity(group_id, user["id"], "invite_pending", {"email": email})
    g.pop("_id", None)
    return await _hydrate_group(g, user["id"])


@api.get("/groups/{group_id}/invites")
async def list_pending_invites(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    invites = await db.pending_invites.find({"group_id": group_id}, {"_id": 0}).to_list(100)
    return invites


@api.delete("/groups/{group_id}/invites/{invite_id}")
async def cancel_pending_invite(group_id: str, invite_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    await db.pending_invites.delete_one({"id": invite_id, "group_id": group_id})
    return {"ok": True}


async def _accept_invite(user_id: str, invite: dict, via: str = "pending_invite") -> None:
    """Add a user to the invited group and notify them. Safe if already a member."""
    g = await db.groups.find_one({"id": invite["group_id"]})
    if g and user_id not in g.get("members", []):
        await db.groups.update_one({"id": invite["group_id"]}, {"$addToSet": {"members": user_id}})
        await _log_activity(invite["group_id"], user_id, "member_joined", {"member_id": user_id, "via": via})
        await _notify_user(user_id, "group_joined",
            f"You joined {invite['group_name']}",
            f"You were invited by {invite['invited_by_name']}.",
            {"group_id": invite["group_id"]})


async def _claim_pending_invites(user_id: str, email: str) -> None:
    """When a user registers/logs in, auto-add them to any groups they were invited to."""
    invites = await db.pending_invites.find({"email": email.lower()}, {"_id": 0}).to_list(100)
    for inv in invites:
        await _accept_invite(user_id, inv, via="pending_invite")
    if invites:
        await db.pending_invites.delete_many({"email": email.lower()})


# ---------- routes: invite links & join ----------
async def _ensure_invite_code(group: dict) -> str:
    code = group.get("invite_code")
    if not code:
        code = secrets.token_urlsafe(8)
        await db.groups.update_one({"id": group["id"]}, {"$set": {"invite_code": code}})
    return code


@api.post("/groups/{group_id}/invite-link")
async def get_invite_link(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    code = await _ensure_invite_code(g)
    return {"code": code, "deep_link": f"expenseloop://join?code={code}"}


@api.post("/groups/join")
async def join_group(body: JoinGroupIn, user=Depends(get_current_user)):
    g = await db.groups.find_one({"invite_code": body.code.strip()})
    if not g:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    if user["id"] in g.get("members", []):
        return await _hydrate_group(strip_mongo(g), user["id"])
    await db.groups.update_one({"id": g["id"]}, {"$addToSet": {"members": user["id"]}})
    await _log_activity(g["id"], user["id"], "member_joined", {"member_id": user["id"], "via": "invite_code"})
    for mid in g.get("members", []):
        await _notify_user(mid, "group_invite",
            f"{user['name']} joined {g['name']}",
            f"{user['name']} joined via an invite link.",
            {"group_id": g["id"]})
    g = await db.groups.find_one({"id": g["id"]}, {"_id": 0})
    return await _hydrate_group(g, user["id"])


@api.get("/invites/pending")
async def my_pending_invites(user=Depends(get_current_user)):
    return await db.pending_invites.find({"email": user["email"].lower()}, {"_id": 0}).to_list(100)


@api.post("/invites/{invite_id}/accept")
async def accept_invite(invite_id: str, user=Depends(get_current_user)):
    inv = await db.pending_invites.find_one({"id": invite_id, "email": user["email"].lower()}, {"_id": 0})
    if not inv:
        raise HTTPException(status_code=404, detail="Invite not found")
    await _accept_invite(user["id"], inv, via="accept")
    await db.pending_invites.delete_one({"id": invite_id})
    return {"ok": True, "group_id": inv["group_id"]}


@api.post("/invites/{invite_id}/decline")
async def decline_invite(invite_id: str, user=Depends(get_current_user)):
    res = await db.pending_invites.delete_one({"id": invite_id, "email": user["email"].lower()})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Invite not found")
    return {"ok": True}


@api.delete("/groups/{group_id}/members/me")
async def leave_group(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    if g.get("created_by") == user["id"]:
        raise HTTPException(status_code=400, detail="Owner cannot leave — delete the group instead")
    await db.groups.update_one({"id": group_id}, {"$pull": {"members": user["id"]}})
    await _log_activity(group_id, user["id"], "member_left", {"member_id": user["id"], "member_name": user["name"]})
    return {"ok": True}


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


def _build_expense_doc(body: ExpenseIn, group: dict, created_by: str, date: datetime | None = None) -> dict:
    """Construct a stored expense document. Caller validates membership/payer."""
    splits = _build_splits(body, group["members"])
    eff_date = date or body.date or now_utc()
    return {
        "id": new_id(),
        "group_id": body.group_id,
        "description": body.description.strip(),
        "amount": round(body.amount, 2),
        "currency": body.currency.upper(),
        "category": body.category or "general",
        "paid_by": body.paid_by,
        "split_method": body.split_method,
        "splits": splits,
        "notes": body.notes,
        "date": eff_date.isoformat(),
        "created_at": now_utc().isoformat(),
        "created_by": created_by,
    }


@api.post("/expenses")
async def create_expense(body: ExpenseIn, user=Depends(get_current_user)):
    group = await db.groups.find_one({"id": body.group_id, "members": user["id"]})
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    if body.paid_by not in group["members"]:
        raise HTTPException(status_code=400, detail="paid_by must be a group member")
    doc = _build_expense_doc(body, group, user["id"])
    eid = doc["id"]
    await db.expenses.insert_one(doc)
    await _log_activity(body.group_id, user["id"], "expense_created", {
        "expense_id": eid, "description": body.description, "amount": body.amount, "currency": body.currency,
    })
    # Notify all OTHER group members
    for mid in group["members"]:
        if mid != user["id"]:
            await _notify_user(mid, "expense_added",
                f"New expense in {group['name']}",
                f"{user['name']} added {body.description} ({body.currency} {body.amount:.2f}).",
                {"group_id": body.group_id, "expense_id": eid})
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


@api.patch("/expenses/{expense_id}")
async def update_expense(expense_id: str, body: ExpenseUpdate, user=Depends(get_current_user)):
    e = await db.expenses.find_one({"id": expense_id}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": e["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    update: dict[str, Any] = {}
    if body.description is not None:
        update["description"] = body.description.strip()
    if body.category is not None:
        update["category"] = body.category
    if body.notes is not None:
        update["notes"] = body.notes
    # If amount or split fields changed, recompute splits
    needs_split_recalc = body.amount is not None or body.split_method is not None or body.shares is not None or body.participants is not None
    if needs_split_recalc:
        new_amount = body.amount if body.amount is not None else e["amount"]
        new_method = body.split_method if body.split_method is not None else e["split_method"]
        tmp = ExpenseIn(
            group_id=e["group_id"],
            description=update.get("description", e["description"]),
            amount=new_amount,
            currency=e["currency"],
            paid_by=e["paid_by"],
            split_method=new_method,
            participants=body.participants,
            shares=body.shares,
        )
        update["amount"] = round(new_amount, 2)
        update["split_method"] = new_method
        update["splits"] = _build_splits(tmp, g["members"])
    if update:
        await db.expenses.update_one({"id": expense_id}, {"$set": update})
        await _log_activity(e["group_id"], user["id"], "expense_updated", {"expense_id": expense_id, "description": e["description"]})
    return await db.expenses.find_one({"id": expense_id}, {"_id": 0})


@api.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str, user=Depends(get_current_user)):
    e = await db.expenses.find_one({"id": expense_id})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": e["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.expenses.delete_one({"id": expense_id})
    await db.expense_comments.delete_many({"expense_id": expense_id})
    await _log_activity(e["group_id"], user["id"], "expense_deleted", {"description": e["description"]})
    return {"ok": True}


# ---------- routes: expense comments ----------
@api.get("/expenses/{expense_id}/comments")
async def list_comments(expense_id: str, user=Depends(get_current_user)):
    e = await db.expenses.find_one({"id": expense_id}, {"_id": 0, "group_id": 1})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": e["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    comments = await db.expense_comments.find({"expense_id": expense_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
    return comments


@api.post("/expenses/{expense_id}/comments")
async def add_comment(expense_id: str, body: CommentIn, user=Depends(get_current_user)):
    e = await db.expenses.find_one({"id": expense_id}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": e["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    doc = {
        "id": new_id(),
        "expense_id": expense_id,
        "group_id": e["group_id"],
        "user_id": user["id"],
        "user_name": user["name"],
        "avatar_color": user.get("avatar_color"),
        "body": body.body.strip(),
        "created_at": now_utc().isoformat(),
    }
    await db.expense_comments.insert_one(doc)
    # Notify other members who participated in the expense
    notified = {user["id"]}
    for sp in e.get("splits", []):
        mid = sp["user_id"]
        if mid not in notified and mid in g["members"]:
            notified.add(mid)
            await _notify_user(mid, "expense_added",
                f"Comment on {e['description']}",
                f"{user['name']}: {body.body.strip()[:80]}",
                {"group_id": e["group_id"], "expense_id": expense_id})
    doc.pop("_id", None)
    return doc


# ---------- routes: settle-all ----------
@api.post("/groups/{group_id}/settle-all")
async def settle_all(group_id: str, user=Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id, "members": user["id"]}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    balances = await _compute_group_balances(group_id)
    simplified = _simplify_debts(balances)
    created = []
    for d in simplified:
        if user["id"] not in (d["from_user"], d["to_user"]):
            continue
        sid = new_id()
        doc = {
            "id": sid,
            "group_id": group_id,
            "from_user": d["from_user"],
            "to_user": d["to_user"],
            "amount": round(d["amount"], 2),
            "currency": g["currency"],
            "notes": "Settled via Settle all",
            "created_by": user["id"],
            "created_at": now_utc().isoformat(),
        }
        await db.settlements.insert_one(doc)
        doc.pop("_id", None)
        created.append(doc)
        await _log_activity(group_id, user["id"], "settlement", doc)
        other = d["to_user"] if d["from_user"] == user["id"] else d["from_user"]
        if other != user["id"]:
            await _notify_user(other, "settled_up",
                "Balance settled",
                f"{user['name']} settled {g['currency']} {d['amount']:.2f} with you.",
                {"group_id": group_id})
    return {"ok": True, "settlements": created}


# ---------- routes: recurring expenses ----------
def _advance_date(dt: datetime, cadence: str) -> datetime:
    if cadence == "weekly":
        return dt + timedelta(days=7)
    # monthly: add roughly one month, clamping the day
    month = dt.month + 1
    year = dt.year + (month - 1) // 12
    month = (month - 1) % 12 + 1
    day = min(dt.day, 28)
    return dt.replace(year=year, month=month, day=day)


async def _materialize_due_recurring(user_id: str) -> int:
    """Lazily create expenses for any due recurring templates in the user's groups.

    No cron is available, so this runs opportunistically when an active user loads
    the dashboard or a group. Materialized expenses are dated at their computed due
    date to keep history accurate.
    """
    groups = await db.groups.find({"members": user_id}, {"_id": 0, "id": 1, "members": 1}).to_list(500)
    gmap = {g["id"]: g for g in groups}
    if not gmap:
        return 0
    now_iso = now_utc().isoformat()
    due = await db.recurring_expenses.find(
        {"group_id": {"$in": list(gmap.keys())}, "next_run": {"$lte": now_iso}}, {"_id": 0}
    ).to_list(500)
    count = 0
    for r in due:
        group = gmap.get(r["group_id"])
        if not group or r["paid_by"] not in group["members"]:
            continue
        next_run = datetime.fromisoformat(r["next_run"])
        # Catch up on any missed cycles, capped to avoid runaway loops
        guard = 0
        while next_run <= now_utc() and guard < 24:
            body = ExpenseIn(
                group_id=r["group_id"],
                description=r["description"],
                amount=r["amount"],
                currency=r["currency"],
                category=r.get("category"),
                paid_by=r["paid_by"],
                split_method=r["split_method"],
                participants=r.get("participants"),
                shares=[SplitShare(**s) for s in r["shares"]] if r.get("shares") else None,
            )
            doc = _build_expense_doc(body, group, r["created_by"], date=next_run)
            doc["recurring_id"] = r["id"]
            await db.expenses.insert_one(doc)
            await _log_activity(r["group_id"], r["created_by"], "expense_created", {
                "expense_id": doc["id"], "description": r["description"], "amount": r["amount"],
                "currency": r["currency"], "recurring": True,
            })
            count += 1
            next_run = _advance_date(next_run, r["cadence"])
            guard += 1
        await db.recurring_expenses.update_one({"id": r["id"]}, {"$set": {"next_run": next_run.isoformat()}})
    return count


@api.post("/recurring")
async def create_recurring(body: RecurringIn, user=Depends(get_current_user)):
    group = await db.groups.find_one({"id": body.group_id, "members": user["id"]})
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    if body.paid_by not in group["members"]:
        raise HTTPException(status_code=400, detail="paid_by must be a group member")
    # Validate splits build cleanly now so we fail fast
    _build_splits(ExpenseIn(**body.model_dump()), group["members"])
    rid = new_id()
    first_run = _advance_date(now_utc(), body.cadence)
    doc = {
        "id": rid,
        "group_id": body.group_id,
        "description": body.description.strip(),
        "amount": round(body.amount, 2),
        "currency": body.currency.upper(),
        "category": body.category or "general",
        "paid_by": body.paid_by,
        "split_method": body.split_method,
        "participants": body.participants,
        "shares": [s.model_dump() for s in body.shares] if body.shares else None,
        "cadence": body.cadence,
        "next_run": first_run.isoformat(),
        "created_by": user["id"],
        "created_at": now_utc().isoformat(),
    }
    await db.recurring_expenses.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/recurring")
async def list_recurring(group_id: str | None = None, user=Depends(get_current_user)):
    groups = await db.groups.find({"members": user["id"]}, {"_id": 0, "id": 1}).to_list(500)
    gids = [g["id"] for g in groups]
    q: dict[str, Any] = {"group_id": {"$in": gids}}
    if group_id:
        q["group_id"] = group_id
    return await db.recurring_expenses.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.delete("/recurring/{recurring_id}")
async def delete_recurring(recurring_id: str, user=Depends(get_current_user)):
    r = await db.recurring_expenses.find_one({"id": recurring_id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Not found")
    g = await db.groups.find_one({"id": r["group_id"], "members": user["id"]})
    if not g:
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.recurring_expenses.delete_one({"id": recurring_id})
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
    # Notify the payee
    if body.to_user != user["id"]:
        await _notify_user(body.to_user, "settled_up",
            "You've been paid",
            f"{user['name']} settled {body.currency} {body.amount:.2f} with you.",
            {"group_id": body.group_id})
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
async def _maybe_remind_settle(uid, gmap, group_balances, all_expenses) -> None:
    oldest_by_group: dict[str, str] = {}
    for e in all_expenses:
        gid = e["group_id"]
        d = e.get("date", "")
        if d and (gid not in oldest_by_group or d < oldest_by_group[gid]):
            oldest_by_group[gid] = d
    cutoff = (now_utc() - timedelta(days=7)).isoformat()
    dedup_since = (now_utc() - timedelta(days=7)).isoformat()
    for gid, group in gmap.items():
        net = round(group_balances.get(gid, {}).get(uid, 0.0), 2)
        if net >= -0.01:
            continue  # not in debt
        oldest = oldest_by_group.get(gid)
        if not oldest or oldest > cutoff:
            continue  # no debt older than 7 days
        recent = await db.notifications.find_one({
            "user_id": uid, "type": "settle_reminder",
            "data.group_id": gid, "created_at": {"$gte": dedup_since},
        })
        if recent:
            continue
        await _notify_user(uid, "settle_reminder",
            f"Time to settle up in {group['name']}",
            f"You owe {group['currency']} {abs(net):.2f}. Settle up to keep things tidy.",
            {"group_id": gid})


@api.get("/dashboard")
async def dashboard(user=Depends(get_current_user)):
    uid = user["id"]
    await _materialize_due_recurring(uid)
    groups = await db.groups.find({"members": uid}, {"_id": 0}).to_list(500)
    gids = [g["id"] for g in groups]
    gmap = {g["id"]: g for g in groups}

    if not gids:
        return {
            "you_owe": 0.0, "you_are_owed": 0.0, "net": 0.0,
            "monthly_spend": 0.0, "currency": user.get("default_currency", "USD"),
            "groups": [], "activity": [],
        }

    # Aggregate all expenses and settlements in a single pass per collection
    all_expenses = await db.expenses.find({"group_id": {"$in": gids}}, {"_id": 0}).to_list(5000)
    all_settlements = await db.settlements.find({"group_id": {"$in": gids}}, {"_id": 0}).to_list(5000)

    # Build per-group balances from pre-fetched documents
    group_balances: dict[str, dict[str, float]] = {gid: {} for gid in gids}
    month_start = now_utc().replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()
    monthly_spend = 0.0

    for e in all_expenses:
        gid = e["group_id"]
        b = group_balances[gid]
        payer = e["paid_by"]
        b[payer] = b.get(payer, 0.0) + float(e["amount"])
        for sp in e["splits"]:
            su = sp["user_id"]
            b[su] = b.get(su, 0.0) - float(sp["amount"])
            if su == uid and e.get("date", "") >= month_start:
                monthly_spend += float(sp["amount"])

    for s in all_settlements:
        gid = s["group_id"]
        b = group_balances[gid]
        b[s["from_user"]] = b.get(s["from_user"], 0.0) + float(s["amount"])
        b[s["to_user"]] = b.get(s["to_user"], 0.0) - float(s["amount"])

    you_owe = 0.0
    you_are_owed = 0.0
    per_group: list[dict] = []
    for gid in gids:
        b = group_balances[gid]
        net = round(b.get(uid, 0.0), 2)
        if net > 0:
            you_are_owed += net
        else:
            you_owe += -net
        g = gmap[gid]
        per_group.append({"group_id": gid, "name": g["name"], "type": g["type"], "currency": g["currency"], "net": net})

    # Lazy settle-up reminders: if the user owes in a group whose oldest expense is
    # >7 days old, drop a single reminder notification (deduped to once per 7 days).
    await _maybe_remind_settle(uid, gmap, group_balances, all_expenses)

    activity = await db.activity.find(
        {"group_id": {"$in": gids}}, {"_id": 0}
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


@api.post("/ai/ocr-receipt")
async def ai_ocr_receipt(body: OcrReceiptIn, user=Depends(get_current_user)):
    """Extract expense details from a receipt image using Claude Vision."""
    import json, re
    from emergentintegrations.llm.chat import LlmChat, UserMessage

    prompt = (
        "Extract expense details from this receipt image. "
        "Return ONLY a valid JSON object with these exact fields:\n"
        "- description: merchant name or brief item description (string, max 60 chars)\n"
        "- amount: total amount paid (number, no currency symbol)\n"
        "- currency: 3-letter ISO currency code (string, e.g. USD, EUR, GBP; default USD)\n"
        f"- category: one of [{', '.join(CATEGORIES)}]\n"
        "If a field is not visible, use null for optional fields or 0 for amount. "
        "Return ONLY the JSON object, no other text.\n"
        'Example: {"description": "Starbucks Coffee", "amount": 8.50, "currency": "USD", "category": "food"}'
    )

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"expenseloop-ocr-{new_id()}",
            system_message="You are a precise receipt data extractor. Always respond with valid JSON only.",
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")

        # Build multimodal message: image + text prompt
        msg = UserMessage(
            content=[
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": body.mime_type,
                        "data": body.image_base64,
                    },
                },
                {"type": "text", "text": prompt},
            ]
        )
        resp = await chat.send_message(msg)
    except Exception as e:
        log.warning(f"OCR receipt LLM call failed: {e}")
        raise HTTPException(status_code=422, detail="Could not process receipt image. Please fill in the details manually.")

    text = (resp or "").strip()
    m = re.search(r"\{.*?\}", text, re.DOTALL)
    if not m:
        raise HTTPException(status_code=422, detail="Could not extract details from this receipt.")

    try:
        data = json.loads(m.group(0))
        category = str(data.get("category") or "general").lower().strip()
        if category not in CATEGORIES:
            category = "general"
        amount = 0.0
        try:
            amount = round(float(data.get("amount") or 0), 2)
        except (TypeError, ValueError):
            pass
        return {
            "description": str(data.get("description") or "").strip()[:100],
            "amount": amount,
            "currency": str(data.get("currency") or "USD").upper()[:3],
            "category": category,
        }
    except Exception as e:
        log.warning(f"OCR JSON parse failed: {e}; raw: {text[:200]}")
        raise HTTPException(status_code=422, detail="Could not parse receipt data.")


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


def _month_key(iso: str) -> str:
    return (iso or "")[:7]  # YYYY-MM


@api.get("/ai/insights/v2")
async def ai_insights_v2(user=Depends(get_current_user)):
    """Trend-aware insights: month-over-month deltas, 6-month trend, run-rate forecast."""
    uid = user["id"]
    cur = user.get("default_currency", "USD")
    groups = await db.groups.find({"members": uid}, {"_id": 0, "id": 1}).to_list(500)
    gids = [g["id"] for g in groups]
    if not gids:
        return {"currency": cur, "this_month": 0.0, "last_month": 0.0, "delta_pct": None,
                "forecast": 0.0, "by_category": {}, "category_deltas": {}, "trend": [], "insights": []}

    cutoff = (now_utc() - timedelta(days=200)).isoformat()
    expenses = await db.expenses.find(
        {"group_id": {"$in": gids}, "date": {"$gte": cutoff}}, {"_id": 0}
    ).to_list(5000)

    now = now_utc()
    this_key = now.strftime("%Y-%m")
    last_month_dt = (now.replace(day=1) - timedelta(days=1))
    last_key = last_month_dt.strftime("%Y-%m")

    # Build 6-month trend buckets (oldest → newest)
    trend_keys: list[str] = []
    cursor_dt = now.replace(day=1)
    for _ in range(6):
        trend_keys.append(cursor_dt.strftime("%Y-%m"))
        cursor_dt = (cursor_dt - timedelta(days=1)).replace(day=1)
    trend_keys.reverse()
    trend_totals = {k: 0.0 for k in trend_keys}

    this_total = 0.0
    last_total = 0.0
    by_cat_this: dict[str, float] = {}
    by_cat_last: dict[str, float] = {}
    for e in expenses:
        share = 0.0
        for sp in e.get("splits", []):
            if sp["user_id"] == uid:
                share = float(sp["amount"])
                break
        if share <= 0:
            continue
        mk = _month_key(e.get("date", ""))
        cat = e.get("category", "general")
        if mk in trend_totals:
            trend_totals[mk] += share
        if mk == this_key:
            this_total += share
            by_cat_this[cat] = by_cat_this.get(cat, 0.0) + share
        elif mk == last_key:
            last_total += share
            by_cat_last[cat] = by_cat_last.get(cat, 0.0) + share

    delta_pct = round((this_total - last_total) / last_total * 100, 1) if last_total > 0 else None
    # Run-rate forecast for the current month
    day = now.day
    days_in_month = ((now.replace(day=1) + timedelta(days=32)).replace(day=1) - timedelta(days=1)).day
    forecast = round(this_total / day * days_in_month, 2) if day > 0 else this_total

    category_deltas = {}
    for cat in set(by_cat_this) | set(by_cat_last):
        t = by_cat_this.get(cat, 0.0)
        l = by_cat_last.get(cat, 0.0)
        category_deltas[cat] = {
            "this": round(t, 2), "last": round(l, 2),
            "delta_pct": round((t - l) / l * 100, 1) if l > 0 else None,
        }

    summary = {
        "this_month": round(this_total, 2), "last_month": round(last_total, 2),
        "delta_pct": delta_pct, "forecast": forecast, "currency": cur,
        "by_category": {k: round(v, 2) for k, v in by_cat_this.items()},
    }
    try:
        prompt = (
            "Given a user's monthly spend summary, write exactly 3 short insights "
            "(one sentence each, max 18 words, friendly, specific). Output a strict JSON array "
            "of objects with keys title (3-5 words) and body. No markdown.\n\n"
            f"Data: {summary}"
        )
        insights = _parse_insights(await chat_send(prompt))
    except Exception as ex:
        log.warning(f"insights v2 narrative failed: {ex}")
        insights = _fallback_insights(summary)

    return {
        "currency": cur,
        "this_month": round(this_total, 2),
        "last_month": round(last_total, 2),
        "delta_pct": delta_pct,
        "forecast": forecast,
        "by_category": {k: round(v, 2) for k, v in by_cat_this.items()},
        "category_deltas": category_deltas,
        "trend": [{"month": k, "total": round(trend_totals[k], 2)} for k in trend_keys],
        "insights": insights,
    }


@api.get("/expenses/by-category")
async def expenses_by_category(category: str, days: int = 60, user=Depends(get_current_user)):
    groups = await db.groups.find({"members": user["id"]}, {"_id": 0, "id": 1}).to_list(500)
    gids = [g["id"] for g in groups]
    cutoff = (now_utc() - timedelta(days=days)).isoformat()
    expenses = await db.expenses.find(
        {"group_id": {"$in": gids}, "category": category, "date": {"$gte": cutoff}}, {"_id": 0}
    ).sort("date", -1).limit(200).to_list(200)
    # attach the user's own share for clarity
    for e in expenses:
        e["your_share"] = next((float(sp["amount"]) for sp in e.get("splits", []) if sp["user_id"] == user["id"]), 0.0)
    return expenses


# ---------- notifications & push ----------
async def _notify_user(user_id: str, ntype: str, title: str, body: str, data: dict | None = None) -> None:
    doc = {
        "id": new_id(),
        "user_id": user_id,
        "type": ntype,
        "title": title,
        "body": body,
        "data": data or {},
        "read_at": None,
        "created_at": now_utc().isoformat(),
    }
    await db.notifications.insert_one(doc)
    # best-effort push
    try:
        user = await db.users.find_one({"id": user_id}, {"_id": 0, "push_tokens": 1})
        tokens = (user or {}).get("push_tokens") or []
        if tokens:
            import httpx
            messages = [{
                "to": t, "title": title, "body": body, "data": data or {}, "sound": "default",
            } for t in tokens]
            async with httpx.AsyncClient(timeout=8) as client:
                await client.post("https://exp.host/--/api/v2/push/send", json=messages,
                    headers={"Accept": "application/json", "Content-Type": "application/json"})
    except Exception as e:
        log.info(f"Push delivery skipped: {e}")


class PushTokenIn(BaseModel):
    token: str = Field(min_length=4, max_length=200)
    platform: str | None = None


@api.post("/push/register-token")
async def register_push_token(body: PushTokenIn, user=Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$addToSet": {"push_tokens": body.token}})
    return {"ok": True}


@api.post("/push/unregister-token")
async def unregister_push_token(body: PushTokenIn, user=Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$pull": {"push_tokens": body.token}})
    return {"ok": True}


@api.get("/notifications")
async def list_notifications(user=Depends(get_current_user)):
    items = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(200).to_list(200)
    unread = sum(1 for n in items if not n.get("read_at"))
    return {"items": items, "unread": unread}


@api.post("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, user=Depends(get_current_user)):
    await db.notifications.update_one(
        {"id": notification_id, "user_id": user["id"]},
        {"$set": {"read_at": now_utc().isoformat()}},
    )
    return {"ok": True}


@api.post("/notifications/read-all")
async def mark_all_read(user=Depends(get_current_user)):
    await db.notifications.update_many(
        {"user_id": user["id"], "read_at": None},
        {"$set": {"read_at": now_utc().isoformat()}},
    )
    return {"ok": True}


# ---------- FX (open.er-api.com) ----------
_fx_cache: dict[str, Any] = {}


async def _get_rates(base: str = "USD") -> dict[str, float]:
    """Daily rates from open.er-api.com (no key). Cached in-process for 6 hours."""
    import time, httpx
    base = base.upper()
    now_ts = time.time()
    cached = _fx_cache.get(base)
    if cached and now_ts - cached["t"] < 6 * 3600:
        return cached["rates"]
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get(f"https://open.er-api.com/v6/latest/{base}")
            data = r.json()
            rates = data.get("rates") or {}
            if rates:
                _fx_cache[base] = {"t": now_ts, "rates": rates}
                return rates
    except Exception as e:
        log.warning(f"FX fetch failed: {e}")
    return _fx_cache.get(base, {}).get("rates", {base: 1.0})


@api.get("/fx/rates")
async def fx_rates(base: str = "USD"):
    rates = await _get_rates(base)
    return {"base": base.upper(), "rates": rates, "updated_at": now_utc().isoformat()}


@api.get("/fx/convert")
async def fx_convert(amount: float, from_: str = "USD", to: str = "USD"):
    if from_.upper() == to.upper():
        return {"converted": amount, "rate": 1.0}
    rates = await _get_rates(from_)
    rate = float(rates.get(to.upper(), 0))
    if not rate:
        raise HTTPException(status_code=400, detail=f"Rate not available for {from_}->{to}")
    return {"converted": round(amount * rate, 2), "rate": rate}


# alias param name (FastAPI doesn't allow `from` as kwarg)
@api.get("/fx/convert-from")
async def fx_convert_from(amount: float, source: str = "USD", target: str = "USD"):
    return await fx_convert(amount=amount, from_=source, to=target)


# ---------- admin ----------
ADMIN_EMAILS = {"admin@expenseloop.app"}


def _is_admin(user: dict) -> bool:
    return user.get("role") == "admin" or user["email"] in ADMIN_EMAILS


@api.get("/admin/overview")
async def admin_overview(user=Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    users_count = await db.users.count_documents({})
    groups_count = await db.groups.count_documents({})
    exp_count = await db.expenses.count_documents({})
    settle_count = await db.settlements.count_documents({})
    # 30d volume in USD-equivalent (best-effort, raw sum if rates unavailable)
    cutoff = (now_utc() - timedelta(days=30)).isoformat()
    rates_usd = await _get_rates("USD")  # source for any-currency -> USD reciprocal
    total_volume_usd = 0.0
    async for e in db.expenses.find({"date": {"$gte": cutoff}}, {"_id": 0}):
        cur = e.get("currency", "USD").upper()
        if cur == "USD":
            total_volume_usd += float(e["amount"])
        else:
            r = float(rates_usd.get(cur, 0))
            if r > 0:
                total_volume_usd += float(e["amount"]) / r
    # top groups by total spend (last 30d)
    pipeline = [
        {"$match": {"date": {"$gte": cutoff}}},
        {"$group": {"_id": "$group_id", "total": {"$sum": "$amount"}, "count": {"$sum": 1}}},
        {"$sort": {"total": -1}},
        {"$limit": 10},
    ]
    top_raw = await db.expenses.aggregate(pipeline).to_list(20)
    gids = [x["_id"] for x in top_raw]
    gmap = {g["id"]: g async for g in db.groups.find({"id": {"$in": gids}}, {"_id": 0})}
    top_groups = [
        {"group_id": x["_id"], "name": gmap.get(x["_id"], {}).get("name", "—"),
         "currency": gmap.get(x["_id"], {}).get("currency", "USD"),
         "total": round(x["total"], 2), "count": x["count"]}
        for x in top_raw
    ]
    # user growth: new users per day (last 14d)
    growth: dict[str, int] = {}
    async for u in db.users.find({}, {"_id": 0, "created_at": 1}):
        day = (u.get("created_at") or "")[:10]
        growth[day] = growth.get(day, 0) + 1
    growth_list = [{"date": k, "count": v} for k, v in sorted(growth.items())][-14:]
    return {
        "users": users_count,
        "groups": groups_count,
        "expenses": exp_count,
        "settlements": settle_count,
        "volume_30d_usd": round(total_volume_usd, 2),
        "top_groups": top_groups,
        "user_growth": growth_list,
    }


@api.get("/admin/users")
async def admin_users(user=Depends(get_current_user), limit: int = 200):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    items = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    return items


# Serve a tiny static admin web app at /api/admin (separate from data routes).
from fastapi.responses import HTMLResponse
ADMIN_HTML_PATH = ROOT_DIR / "admin.html"


@api.get("/admin", response_class=HTMLResponse)
async def admin_panel(user=Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    try:
        return HTMLResponse(ADMIN_HTML_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return HTMLResponse("<h1>Admin panel missing</h1>", status_code=500)


@app.get("/admin", response_class=HTMLResponse)
async def admin_panel_alias(user=Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    return await admin_panel(user=user)


# ---------- app wiring ----------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.groups.create_index("members")
    await db.expenses.create_index("group_id")
    await db.expenses.create_index("date")
    await db.expenses.create_index([("group_id", 1), ("date", -1)])
    await db.settlements.create_index("group_id")
    await db.activity.create_index("group_id")
    await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
    await db.pending_invites.create_index("email")
    await db.pending_invites.create_index("group_id")
    await db.password_resets.create_index("token_hash", unique=True)
    await db.password_resets.create_index("user_id")
    await db.groups.create_index("invite_code")
    await db.expense_comments.create_index([("expense_id", 1), ("created_at", 1)])
    await db.recurring_expenses.create_index("group_id")
    await db.recurring_expenses.create_index("next_run")
    # Seed admin if not present
    if not await db.users.find_one({"email": "admin@expenseloop.app"}):
        await db.users.insert_one({
            "id": new_id(),
            "email": "admin@expenseloop.app",
            "name": "ExpenseLoop Admin",
            "default_currency": "USD",
            "password_hash": hash_password("AdminPass123!"),
            "role": "admin",
            "created_at": now_utc().isoformat(),
            "avatar_color": "#1E3A2B",
        })
        log.info("Seeded admin user admin@expenseloop.app / AdminPass123!")
    log.info("ExpenseLoop API ready")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
