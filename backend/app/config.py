from functools import lru_cache
from pathlib import Path
import re

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "StudyMind AI API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://studymind:studymind@localhost:5432/studymind"
    migration_database_url: str = ""
    supabase_url: str = ""
    supabase_secret_key: str = ""
    supabase_service_role_key: str = ""  # Compatibility with existing deployments.
    supabase_storage_bucket: str = "studymind-documents"
    secret_key: str = ""
    access_token_minutes: int = 30
    refresh_token_days: int = 30
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    max_upload_bytes: int = 20 * 1024 * 1024
    ai_provider: str = "auto"
    lovable_api_key: str = ""
    ai_base_url: str = "https://ai.gateway.lovable.dev/v1"
    ai_model: str = "google/gemini-2.5-flash"
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    gemini_model: str = "gemini-2.5-flash"
    google_client_id: str = ""
    ollama_base_url: str = "http://localhost:11434/v1"
    ollama_model: str = "qwen3.5:4b"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dimensions: int = 384

    @field_validator("ai_provider")
    @classmethod
    def validate_ai_provider(cls, value: str) -> str:
        value = value.strip().lower()
        if value not in {"auto", "gemini", "lovable", "ollama"}:
            raise ValueError("AI_PROVIDER must be auto, gemini, lovable, or ollama.")
        return value

    @field_validator("embedding_dimensions")
    @classmethod
    def validate_embedding_dimensions(cls, value: int) -> int:
        if value != 384:
            raise ValueError("The configured embedding model must produce 384-dimensional vectors.")
        return value

    @field_validator("supabase_storage_bucket")
    @classmethod
    def validate_storage_bucket(cls, value: str) -> str:
        if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]", value):
            raise ValueError("SUPABASE_STORAGE_BUCKET must be a valid lowercase bucket name.")
        return value

    @property
    def supabase_storage_key(self) -> str:
        return self.supabase_secret_key or self.supabase_service_role_key

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
