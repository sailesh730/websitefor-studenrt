import logging
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, status
from google.auth import exceptions as google_auth_exceptions
from google.auth.transport.requests import Request as GoogleAuthRequest
from google.oauth2 import id_token
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func

from app.config import get_settings
from app.models.study import RefreshToken, RevokedAccessToken, User
from app.schemas.api import (
    GoogleLoginRequest,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)
from app.utils.dependencies import CurrentUser, DbSession
from app.utils.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.utils.rate_limit import limiter


router = APIRouter(prefix="/auth", tags=["authentication"])
logger = logging.getLogger(__name__)


def issue_tokens(db: DbSession, user: User) -> TokenResponse:
    db.query(RevokedAccessToken).filter(
        RevokedAccessToken.expires_at <= datetime.now(timezone.utc)
    ).delete(synchronize_session=False)
    access = create_access_token(user.id)
    refresh, expires_at = create_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=hash_refresh_token(refresh), expires_at=expires_at))
    db.commit()
    return TokenResponse(access_token=access, refresh_token=refresh)


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
def register(payload: RegisterRequest, request: Request, db: DbSession) -> User:
    email = payload.email.lower()
    if db.query(User.id).filter(func.lower(User.email) == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    if len(payload.password.strip()) < 8:
        raise HTTPException(status_code=422, detail="Password must contain at least 8 non-whitespace characters.")
    user = User(email=email, display_name=payload.display_name.strip(), password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
def login(payload: LoginRequest, request: Request, db: DbSession) -> TokenResponse:
    user = db.query(User).filter(func.lower(User.email) == payload.email.lower()).first()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    return issue_tokens(db, user)


@router.post("/google", response_model=TokenResponse)
@limiter.limit("10/minute")
def google_login(payload: GoogleLoginRequest, request: Request, db: DbSession) -> TokenResponse:
    client_id = get_settings().google_client_id.strip()
    if not client_id:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured.")

    try:
        claims = id_token.verify_oauth2_token(
            payload.credential,
            GoogleAuthRequest(),
            audience=client_id,
        )
    except google_auth_exceptions.TransportError as exc:
        logger.warning("Google ID token verification could not reach Google.")
        raise HTTPException(status_code=503, detail="Google sign-in is temporarily unavailable.") from exc
    except (google_auth_exceptions.GoogleAuthError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="Google credential is invalid or expired.") from exc

    email = claims.get("email")
    if (
        not isinstance(email, str)
        or not email.strip()
        or claims.get("email_verified") is not True
        or not isinstance(claims.get("sub"), str)
        or not claims["sub"].strip()
        or "@" not in email
    ):
        raise HTTPException(status_code=401, detail="Google did not provide a verified email address.")

    email = email.strip().lower()
    email_domain = email.rsplit("@", 1)[-1]
    hosted_domain = claims.get("hd")
    if email_domain != "gmail.com" and not (isinstance(hosted_domain, str) and hosted_domain.strip()):
        raise HTTPException(
            status_code=403,
            detail="Use a Gmail or Google Workspace account to sign in.",
        )

    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user is None:
        name = claims.get("name")
        display_name = name.strip()[:80] if isinstance(name, str) and name.strip() else email.split("@", 1)[0][:80]
        user = User(
            email=email,
            display_name=display_name,
            password_hash=hash_password(secrets.token_urlsafe(48)),
        )
        db.add(user)
        try:
            db.flush()
        except IntegrityError as exc:
            db.rollback()
            user = db.query(User).filter(func.lower(User.email) == email).first()
            if user is None:
                raise HTTPException(status_code=409, detail="Unable to create the Google account. Please retry.") from exc

    if not user.is_active:
        raise HTTPException(status_code=401, detail="Account is unavailable.")
    return issue_tokens(db, user)


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit("20/minute")
def refresh(payload: RefreshRequest, request: Request, db: DbSession) -> TokenResponse:
    digest = hash_refresh_token(payload.refresh_token)
    stored = db.query(RefreshToken).filter(RefreshToken.token_hash == digest).with_for_update().first()
    now = datetime.now(timezone.utc)
    if stored is None or stored.revoked_at is not None or stored.expires_at <= now:
        raise HTTPException(status_code=401, detail="Refresh token is invalid or expired.")
    user = db.query(User).filter(User.id == stored.user_id, User.is_active.is_(True)).first()
    if user is None:
        raise HTTPException(status_code=401, detail="Account is unavailable.")
    stored.revoked_at = now
    result = issue_tokens(db, user)
    return result


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    user: CurrentUser,
    db: DbSession,
    payload: RefreshRequest | None = None,
) -> None:
    claims = request.state.access_token_claims
    db.add(
        RevokedAccessToken(
            token_id=claims.token_id,
            user_id=user.id,
            expires_at=claims.expires_at,
        )
    )
    if payload is not None:
        stored = db.query(RefreshToken).filter(
            RefreshToken.user_id == user.id,
            RefreshToken.token_hash == hash_refresh_token(payload.refresh_token),
            RefreshToken.revoked_at.is_(None),
        ).first()
        if stored is not None:
            stored.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return None


@router.get("/me", response_model=UserResponse)
def me(user: CurrentUser) -> User:
    return user
