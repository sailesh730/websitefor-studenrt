import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

import jwt
from fastapi import HTTPException, status
from pwdlib import PasswordHash

from app.config import get_settings


password_hasher = PasswordHash.recommended()
ALGORITHM = "HS256"


class AccessTokenClaims(NamedTuple):
    user_id: str
    token_id: str
    expires_at: datetime


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return password_hasher.verify(password, password_hash)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(user_id: str) -> str:
    settings = get_settings()
    if len(settings.secret_key) < 32:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication is not configured. Set a SECRET_KEY of at least 32 characters.",
        )
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": user_id,
            "type": "access",
            "jti": secrets.token_hex(24),
            "iat": now,
            "exp": now + timedelta(minutes=settings.access_token_minutes),
        },
        settings.secret_key,
        algorithm=ALGORITHM,
    )


def create_refresh_token() -> tuple[str, datetime]:
    settings = get_settings()
    if len(settings.secret_key) < 32:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication is not configured. Set a SECRET_KEY of at least 32 characters.",
        )
    return secrets.token_urlsafe(48), datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days)


def decode_access_token(token: str) -> AccessTokenClaims:
    settings = get_settings()
    if len(settings.secret_key) < 32:
        raise HTTPException(status_code=503, detail="Authentication is not configured.")
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail="Session has expired.") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid access token.") from exc
    if payload.get("type") != "access" or not payload.get("sub") or not payload.get("jti"):
        raise HTTPException(status_code=401, detail="Invalid access token.")
    expiry = payload.get("exp")
    if not isinstance(expiry, (int, float)):
        raise HTTPException(status_code=401, detail="Invalid access token.")
    return AccessTokenClaims(
        user_id=str(payload["sub"]),
        token_id=str(payload["jti"]),
        expires_at=datetime.fromtimestamp(expiry, tz=timezone.utc),
    )
