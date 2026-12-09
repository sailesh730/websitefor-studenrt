from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.study import RevokedAccessToken, User
from app.utils.security import decode_access_token


bearer = HTTPBearer(auto_error=False)
DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: DbSession,
    request: Request,
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to continue.")
    claims = decode_access_token(credentials.credentials)
    db.info["supabase_user_id"] = claims.user_id
    if db.query(RevokedAccessToken.token_id).filter(RevokedAccessToken.token_id == claims.token_id).first():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="This session has been signed out.")
    user = db.query(User).filter(User.id == claims.user_id, User.is_active.is_(True)).first()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is unavailable.")
    request.state.access_token_claims = claims
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
