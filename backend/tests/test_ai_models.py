from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import app.ai.models as ai_models


def settings(**overrides):
    values = {
        "ai_provider": "auto",
        "gemini_api_key": "",
        "gemini_base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "gemini_model": "gemini-2.5-flash",
        "lovable_api_key": "",
        "ai_base_url": "https://ai.gateway.lovable.dev/v1",
        "ai_model": "google/gemini-2.5-flash",
        "ollama_base_url": "http://localhost:11434/v1",
        "ollama_model": "qwen3.5:4b",
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def test_get_chat_model_uses_gemini(monkeypatch):
    captured = {}

    def fake_chat_open_ai(**kwargs):
        captured.update(kwargs)
        return object()

    monkeypatch.setattr(
        ai_models,
        "get_settings",
        lambda: settings(ai_provider="gemini", gemini_api_key="test-key"),
    )
    monkeypatch.setattr(ai_models, "ChatOpenAI", fake_chat_open_ai)

    ai_models.get_chat_model()

    assert captured["api_key"] == "test-key"
    assert captured["base_url"] == "https://generativelanguage.googleapis.com/v1beta/openai/"
    assert captured["model"] == "gemini-2.5-flash"


def test_get_chat_model_uses_ollama(monkeypatch):
    captured = {}

    def fake_chat_open_ai(**kwargs):
        captured.update(kwargs)
        return object()

    monkeypatch.setattr(
        ai_models,
        "get_settings",
        lambda: settings(ai_provider="ollama", ollama_model="gemma3:4b"),
    )
    monkeypatch.setattr(ai_models, "ChatOpenAI", fake_chat_open_ai)

    ai_models.get_chat_model()

    assert captured["api_key"] == "ollama"
    assert captured["base_url"] == "http://localhost:11434/v1"
    assert captured["model"] == "gemma3:4b"


def test_get_chat_model_auto_prefers_gemini(monkeypatch):
    captured = {}

    def fake_chat_open_ai(**kwargs):
        captured.update(kwargs)
        return object()

    monkeypatch.setattr(
        ai_models,
        "get_settings",
        lambda: settings(gemini_api_key="test-key", lovable_api_key="lovable-key"),
    )
    monkeypatch.setattr(ai_models, "ChatOpenAI", fake_chat_open_ai)

    ai_models.get_chat_model()

    assert captured["api_key"] == "test-key"


def test_get_chat_model_requires_explicit_gemini_key(monkeypatch):
    monkeypatch.setattr(ai_models, "get_settings", lambda: settings(ai_provider="gemini"))

    with pytest.raises(HTTPException, match="GEMINI_API_KEY"):
        ai_models.get_chat_model()
