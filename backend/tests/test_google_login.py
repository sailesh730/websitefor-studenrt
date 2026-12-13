from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.database import get_db
from app.main import app
from app.models.study import User
from app.routers import auth as auth_router
from app.schemas.api import TokenResponse


class FakeQuery:
    def __init__(self, database):
        self.database = database

    def filter(self, *args, **kwargs):
        return self

    def first(self):
        return self.database.user


class FakeDatabase:
    def __init__(self):
        self.user = None
        self.pending_user = None

    def query(self, model):
        return FakeQuery(self)

    def add(self, user):
        self.pending_user = user

    def flush(self):
        self.pending_user.id = "new-google-user"
        self.pending_user.is_active = True
        self.user = self.pending_user

    def rollback(self):
        self.pending_user = None


@pytest.fixture
def google_client():
    database = FakeDatabase()
    previous_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = lambda: database
    with TestClient(app) as client:
        yield client, database
    if previous_override is None:
        app.dependency_overrides.pop(get_db, None)
    else:
        app.dependency_overrides[get_db] = previous_override


def test_google_login_verifies_audience_and_issues_existing_app_tokens(monkeypatch, google_client):
    client, database = google_client
    database.user = User(
        id="existing-user",
        email="learner@gmail.com",
        display_name="Learner",
        password_hash="existing-hash",
        is_active=True,
    )
    monkeypatch.setattr(auth_router, "get_settings", lambda: SimpleNamespace(google_client_id="web-client-id"))
    verified = {}

    def verify(credential, request, audience):
        verified.update(credential=credential, audience=audience)
        return {
            "email": "learner@gmail.com",
            "email_verified": True,
            "sub": "google-user-id",
            "name": "Learner",
        }

    monkeypatch.setattr(auth_router.id_token, "verify_oauth2_token", verify)
    monkeypatch.setattr(
        auth_router,
        "issue_tokens",
        lambda db, user: TokenResponse(access_token="app-access-token", refresh_token="app-refresh-token"),
    )

    response = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 200, response.text
    assert response.json()["access_token"] == "app-access-token"
    assert verified == {"credential": "valid-google-id-token", "audience": "web-client-id"}


def test_google_login_creates_account_from_verified_workspace_identity(monkeypatch, google_client):
    client, database = google_client
    monkeypatch.setattr(auth_router, "get_settings", lambda: SimpleNamespace(google_client_id="web-client-id"))
    monkeypatch.setattr(
        auth_router.id_token,
        "verify_oauth2_token",
        lambda *args, **kwargs: {
            "email": "student@school-alias.example",
            "email_verified": True,
            "sub": "google-workspace-user",
            "hd": "school.example",
            "name": "Student",
        },
    )
    monkeypatch.setattr(
        auth_router,
        "issue_tokens",
        lambda db, user: TokenResponse(access_token="access", refresh_token="refresh"),
    )

    response = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 200, response.text
    assert database.user.email == "student@school-alias.example"
    assert database.user.display_name == "Student"
    assert database.user.password_hash != "valid-google-id-token"


@pytest.mark.parametrize(
    ("claims", "expected_status"),
    [
        (
            {
                "email": "student@school.example",
                "email_verified": True,
                "sub": "external-email-user",
            },
            403,
        ),
        (
            {
                "email": "learner@gmail.com",
                "email_verified": False,
                "sub": "unverified-user",
            },
            401,
        ),
    ],
)
def test_google_login_rejects_untrusted_email_claims(monkeypatch, google_client, claims, expected_status):
    client, _ = google_client
    monkeypatch.setattr(auth_router, "get_settings", lambda: SimpleNamespace(google_client_id="web-client-id"))
    monkeypatch.setattr(auth_router.id_token, "verify_oauth2_token", lambda *args, **kwargs: claims)

    response = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == expected_status


def test_google_login_requires_configured_client_id(monkeypatch, google_client):
    client, _ = google_client
    monkeypatch.setattr(auth_router, "get_settings", lambda: SimpleNamespace(google_client_id=""))

    response = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 503


def test_google_login_rejects_invalid_id_token(monkeypatch, google_client):
    client, _ = google_client
    monkeypatch.setattr(auth_router, "get_settings", lambda: SimpleNamespace(google_client_id="web-client-id"))

    def reject_token(*args, **kwargs):
        raise ValueError("invalid token")

    monkeypatch.setattr(auth_router.id_token, "verify_oauth2_token", reject_token)

    response = client.post("/api/v1/auth/google", json={"credential": "invalid-google-id-token"})

    assert response.status_code == 401


def test_google_login_reports_google_verification_outage(monkeypatch, google_client):
    client, _ = google_client
    monkeypatch.setattr(auth_router, "get_settings", lambda: SimpleNamespace(google_client_id="web-client-id"))

    def service_unavailable(*args, **kwargs):
        raise auth_router.google_auth_exceptions.TransportError("Google is unreachable")

    monkeypatch.setattr(auth_router.id_token, "verify_oauth2_token", service_unavailable)

    response = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 503
