from types import SimpleNamespace

from app.config import Settings
import app.services.storage as storage
import pytest


class RecordingBucket:
    def __init__(self):
        self.calls = []

    def upload(self, path, content, file_options):
        self.calls.append(("upload", path, content, file_options))

    def download(self, path):
        self.calls.append(("download", path))
        return b"private document"

    def remove(self, paths):
        self.calls.append(("remove", paths))


class RecordingStorage:
    def __init__(self, bucket):
        self.bucket = bucket

    def from_(self, name):
        assert name == "study-private"
        return self.bucket


def test_document_storage_uses_private_bucket_and_object_keys(monkeypatch):
    bucket = RecordingBucket()
    monkeypatch.setattr(
        storage,
        "get_settings",
        lambda: SimpleNamespace(supabase_storage_bucket="study-private"),
    )
    monkeypatch.setattr(
        storage,
        "get_supabase_client",
        lambda: SimpleNamespace(storage=RecordingStorage(bucket)),
    )

    storage.upload_private_document("owner-id/document.pdf", b"pdf", "application/pdf")
    assert storage.download_private_document("owner-id/document.pdf") == b"private document"
    storage.delete_private_document("owner-id/document.pdf")

    assert bucket.calls == [
        ("upload", "owner-id/document.pdf", b"pdf", {"content-type": "application/pdf", "upsert": "false"}),
        ("download", "owner-id/document.pdf"),
        ("remove", ["owner-id/document.pdf"]),
    ]


def test_storage_client_requires_server_side_supabase_credentials(monkeypatch):
    storage.get_supabase_client.cache_clear()
    monkeypatch.setattr(
        storage,
        "get_settings",
        lambda: SimpleNamespace(supabase_url="", supabase_storage_key=""),
    )

    with pytest.raises(RuntimeError, match="SUPABASE_URL and SUPABASE_SECRET_KEY"):
        storage.get_supabase_client()


def test_storage_client_uses_the_new_secret_key(monkeypatch):
    observed = []
    monkeypatch.setattr(
        storage,
        "get_settings",
        lambda: SimpleNamespace(
            supabase_url="https://example.supabase.co",
            supabase_storage_key="sb_secret_test",
        ),
    )
    monkeypatch.setattr(storage, "create_client", lambda url, key: observed.append((url, key)) or "client")
    storage.get_supabase_client.cache_clear()

    assert storage.get_supabase_client() == "client"
    assert observed == [("https://example.supabase.co", "sb_secret_test")]


def test_settings_prefers_secret_key_and_keeps_legacy_fallback():
    settings = Settings(
        supabase_secret_key="sb_secret_new",
        supabase_service_role_key="legacy-key",
        _env_file=None,
    )
    legacy_settings = Settings(
        supabase_secret_key="",
        supabase_service_role_key="legacy-key",
        _env_file=None,
    )

    assert settings.supabase_storage_key == "sb_secret_new"
    assert legacy_settings.supabase_storage_key == "legacy-key"
