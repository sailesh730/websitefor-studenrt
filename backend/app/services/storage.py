from functools import lru_cache

from supabase import Client, create_client

from app.config import get_settings


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_storage_key:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY are required for private document storage.")
    return create_client(settings.supabase_url, settings.supabase_storage_key)


def upload_private_document(path: str, content: bytes, content_type: str) -> None:
    bucket = get_settings().supabase_storage_bucket
    get_supabase_client().storage.from_(bucket).upload(
        path,
        content,
        file_options={"content-type": content_type, "upsert": "false"},
    )


def download_private_document(path: str) -> bytes:
    bucket = get_settings().supabase_storage_bucket
    return get_supabase_client().storage.from_(bucket).download(path)


def delete_private_document(path: str) -> None:
    bucket = get_settings().supabase_storage_bucket
    get_supabase_client().storage.from_(bucket).remove([path])
