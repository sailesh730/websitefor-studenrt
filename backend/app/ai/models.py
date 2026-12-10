import logging
from functools import lru_cache

from fastapi import HTTPException
import httpx
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_openai import ChatOpenAI
from openai import APIError

from app.config import get_settings


logger = logging.getLogger(__name__)

@lru_cache(maxsize=1)
def get_embeddings() -> HuggingFaceEmbeddings:
    settings = get_settings()
    return HuggingFaceEmbeddings(
        model_name=settings.embedding_model,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )


def embed_documents(texts: list[str]) -> list[list[float]]:
    try:
        return get_embeddings().embed_documents(texts)
    except Exception as exc:
        raise RuntimeError(
            "The local embedding model could not be loaded. Check model access and backend logs."
        ) from exc


def embed_query(text: str) -> list[float]:
    try:
        return get_embeddings().embed_query(text)
    except (OSError, RuntimeError, ImportError) as exc:
        logger.exception("Could not load or run the local embedding model.")
        raise HTTPException(
            status_code=503,
            detail="The local embedding model is unavailable. Check backend setup and logs.",
        ) from exc


def get_chat_model() -> ChatOpenAI:
    settings = get_settings()
    provider = settings.ai_provider
    if provider == "auto":
        if settings.gemini_api_key:
            provider = "gemini"
        elif settings.lovable_api_key:
            provider = "lovable"
        else:
            provider = "ollama"

    if provider == "gemini":
        if not settings.gemini_api_key:
            raise HTTPException(
                status_code=503,
                detail="Gemini AI is not configured. Set GEMINI_API_KEY in the backend environment.",
            )
        api_key = settings.gemini_api_key
        base_url = settings.gemini_base_url
        model = settings.gemini_model
    elif provider == "ollama":
        api_key = "ollama"
        base_url = settings.ollama_base_url
        model = settings.ollama_model
    else:
        if not settings.lovable_api_key:
            raise HTTPException(
                status_code=503,
                detail="Lovable AI is not configured. Set LOVABLE_API_KEY in the backend environment.",
            )
        api_key = settings.lovable_api_key
        base_url = settings.ai_base_url
        model = settings.ai_model

    return ChatOpenAI(
        model=model,
        api_key=api_key,
        base_url=base_url,
        temperature=0.1,
        timeout=60,
        max_retries=1,
    )


def invoke_text(prompt: str, system_prompt: str) -> str:
    try:
        response = get_chat_model().invoke(
            [
                SystemMessage(content=system_prompt),
                HumanMessage(content=prompt),
            ]
        )
    except (APIError, httpx.HTTPError) as exc:
        logger.exception("AI provider request failed.")
        raise HTTPException(status_code=502, detail="The AI service could not complete this request.") from exc
    content = response.content
    if not isinstance(content, str) or not content.strip():
        raise HTTPException(status_code=502, detail="The AI service returned an empty response.")
    return content.strip()
