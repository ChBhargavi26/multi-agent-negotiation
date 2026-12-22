"""Authentication router and JWT/password utilities for Pactora."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

import config
from db import db

router = APIRouter(prefix="/auth", tags=["auth"])

TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + padding).encode("ascii"))


def hash_password(password: str) -> str:
    """Hash a password with per-user random salt using scrypt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"{salt.hex()}:{digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify password against salted scrypt hash in constant time."""
    try:
        salt_hex, digest_hex = stored_hash.split(":", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_access_token(user: Dict[str, Any], ttl_seconds: int = TOKEN_TTL_SECONDS) -> str:
    """Create a signed HS256 JWT token."""
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    payload = {
        "sub": user["id"],
        "email": user["email"],
        "name": user["name"],
        "is_guest": bool(user.get("is_guest", False)),
        "iat": now,
        "exp": now + ttl_seconds,
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(config.JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> Dict[str, Any]:
    """Verify HS256 signature & expiration and return decoded claims."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed token")
        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(config.JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Invalid token signature")
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.") from exc


def public_user(user: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "is_guest": bool(user.get("is_guest", False)),
        "created_at": user.get("created_at"),
    }


def get_current_user_optional(authorization: Optional[str] = Header(default=None)) -> Optional[Dict[str, Any]]:
    """Return user claims if a valid Bearer token is provided; else None."""
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(status_code=401, detail="Invalid authorization header.")
    claims = decode_access_token(token.strip())
    if claims.get("is_guest"):
        return {
            "id": claims["sub"],
            "name": claims.get("name", "Guest Demo"),
            "email": claims.get("email", "guest@pactora.demo"),
            "is_guest": True,
        }
    user = db.find_user_by_id(claims["sub"])
    if not user:
        raise HTTPException(status_code=401, detail="User account no longer exists.")
    return public_user(user)


def get_current_user(user: Optional[Dict[str, Any]] = Depends(get_current_user_optional)) -> Dict[str, Any]:
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


@router.post("/register")
def register(req: RegisterRequest) -> Dict[str, Any]:
    email = req.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Enter a valid email address.")

    if db.find_user_by_email(email):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    created = db.create_user(
        {
            "name": req.name.strip(),
            "email": email,
            "password_hash": hash_password(req.password),
            "is_guest": False,
        }
    )
    user_info = public_user(created)
    return {
        "access_token": create_access_token(user_info),
        "token_type": "bearer",
        "user": user_info,
        "database": db.mode,
    }


@router.post("/login")
def login(req: LoginRequest) -> Dict[str, Any]:
    user = db.find_user_by_email(req.email)
    if not user or not verify_password(req.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    user_info = public_user(user)
    return {
        "access_token": create_access_token(user_info),
        "token_type": "bearer",
        "user": user_info,
        "database": db.mode,
    }


@router.post("/guest")
def guest_login() -> Dict[str, Any]:
    """Instant demo login for reviewers without creating a permanent account."""
    guest_user = {
        "id": "guest-demo",
        "name": "Guest Reviewer",
        "email": "guest@pactora.demo",
        "is_guest": True,
    }
    return {
        "access_token": create_access_token(guest_user),
        "token_type": "bearer",
        "user": guest_user,
        "database": db.mode,
    }


@router.get("/me")
def me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return {"user": user, "database": db.mode}
