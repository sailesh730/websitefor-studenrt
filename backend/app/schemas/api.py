from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=80)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=20, max_length=8192)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=20, max_length=1000)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    display_name: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProfileUpdate(BaseModel):
    display_name: str = Field(min_length=1, max_length=80)


class DocumentResponse(BaseModel):
    id: str
    name: str
    type: str
    pages: int
    uploaded_at: str
    status: Literal["Uploading", "Processing", "Ready", "Failed"]
    processing_error: str | None = None


class Citation(BaseModel):
    document_id: str
    document_name: str
    page: int | None
    chunk_id: str


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None


class ChatResponse(BaseModel):
    conversation_id: str
    answer: str
    citations: list[Citation]


class SummaryRequest(BaseModel):
    kind: Literal["short", "detailed", "exam", "key_concepts", "definitions"] = "short"


class SummaryResponse(BaseModel):
    id: str
    kind: str
    content: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class QuizGenerateRequest(BaseModel):
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    question_count: int = Field(default=5, ge=1, le=20)
    question_types: list[Literal["mcq", "true_false"]] = Field(default_factory=lambda: ["mcq"], min_length=1, max_length=2)


class GeneratedQuestion(BaseModel):
    prompt: str
    question_type: Literal["mcq", "true_false"]
    options: list[str] = Field(default_factory=list)
    correct_answer: str
    explanation: str


class QuizResponse(BaseModel):
    id: str
    document_id: str
    title: str
    difficulty: str
    questions: list[dict]
    created_at: datetime


class QuizSubmitRequest(BaseModel):
    answers: dict[str, str]


class QuizResultResponse(BaseModel):
    attempt_id: str
    score: float
    correct: int
    total: int
    results: list[dict]


class FlashcardGenerateRequest(BaseModel):
    count: int = Field(default=10, ge=1, le=30)
    difficulty: Literal["easy", "medium", "hard"] = "medium"


class FlashcardResponse(BaseModel):
    id: str
    document_id: str
    question: str
    answer: str
    difficulty: str
    review_count: int
    last_reviewed_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class StudyTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    due_date: date | None = None


class StudyTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    due_date: date | None = None
    completed: bool | None = None


class StudyTaskResponse(BaseModel):
    id: str
    title: str
    description: str | None
    due_date: date | None
    completed: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
