from fastapi.testclient import TestClient

from app.main import app


def test_backend_starts_and_exposes_api_schema():
    with TestClient(app) as client:
        response = client.get("/openapi.json")

    assert response.status_code == 200
    paths = response.json()["paths"]
    assert "/api/v1/auth/register" in paths
    assert "/api/v1/documents/upload" in paths
    assert "/api/v1/documents/{document_id}/chat" in paths
