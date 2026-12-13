from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import func

from app.models.study import (
    Conversation,
    Document,
    Flashcard,
    Message,
    Quiz,
    QuizAttempt,
    StudyTask,
    Summary,
    UsageRecord,
)
from app.schemas.api import (
    ChatRequest,
    ChatResponse,
    FlashcardGenerateRequest,
    FlashcardResponse,
    QuizGenerateRequest,
    QuizResponse,
    QuizResultResponse,
    QuizSubmitRequest,
    ProfileUpdate,
    SummaryRequest,
    SummaryResponse,
)
from app.services.access import get_owned_document
from app.services.study_service import (
    ask_document,
    create_flashcards,
    create_quiz,
    create_summary,
    quiz_payload,
    review_flashcard,
    submit_quiz,
)
from app.utils.dependencies import CurrentUser, DbSession
from app.utils.rate_limit import limiter


router = APIRouter(tags=["study tools"])


@router.post("/documents/{document_id}/chat", response_model=ChatResponse)
@limiter.limit("30/minute")
def chat(
    document_id: str,
    payload: ChatRequest,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> dict:
    return ask_document(db, user, document_id, payload.question, payload.conversation_id)


@router.get("/documents/{document_id}/conversations/latest")
def latest_conversation(document_id: str, user: CurrentUser, db: DbSession) -> dict:
    get_owned_document(db, user, document_id)
    conversation = (
        db.query(Conversation)
        .filter(Conversation.document_id == document_id)
        .order_by(Conversation.created_at.desc())
        .first()
    )
    if conversation is None:
        return {"conversation_id": None, "messages": []}
    messages = db.query(Message).filter(
        Message.conversation_id == conversation.id,
    ).order_by(Message.created_at.desc()).limit(50).all()
    return {
        "conversation_id": conversation.id,
        "messages": [
            {
                "id": message.id,
                "role": message.role,
                "content": message.content,
                "citations": message.citations,
                "created_at": message.created_at,
            }
            for message in reversed(messages)
        ],
    }


@router.get("/documents/{document_id}/summaries", response_model=list[SummaryResponse])
def list_summaries(document_id: str, user: CurrentUser, db: DbSession) -> list[Summary]:
    get_owned_document(db, user, document_id)
    return db.query(Summary).filter(Summary.document_id == document_id).order_by(Summary.created_at.desc()).all()


@router.post(
    "/documents/{document_id}/summaries",
    response_model=SummaryResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute")
def generate_summary(
    document_id: str,
    payload: SummaryRequest,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> Summary:
    return create_summary(db, user, document_id, payload.kind)


@router.get("/quizzes")
def list_quizzes(user: CurrentUser, db: DbSession) -> list[dict]:
    quizzes = (
        db.query(Quiz)
        .join(Document, Document.id == Quiz.document_id)
        .filter(Document.owner_id == user.id)
        .order_by(Quiz.created_at.desc())
        .all()
    )
    return [quiz_payload(quiz) for quiz in quizzes]


@router.post(
    "/documents/{document_id}/quizzes",
    response_model=QuizResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute")
def generate_quiz(
    document_id: str,
    payload: QuizGenerateRequest,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> dict:
    quiz = create_quiz(
        db,
        user,
        document_id,
        payload.difficulty,
        payload.question_count,
        payload.question_types,
    )
    return quiz_payload(quiz)


@router.post("/quizzes/{quiz_id}/submit", response_model=QuizResultResponse)
@limiter.limit("30/minute")
def submit_quiz_answers(
    quiz_id: str,
    payload: QuizSubmitRequest,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> dict:
    return submit_quiz(db, user, quiz_id, payload.answers)


@router.get("/flashcards", response_model=list[FlashcardResponse])
def list_flashcards(user: CurrentUser, db: DbSession, document_id: str | None = None) -> list[Flashcard]:
    query = (
        db.query(Flashcard)
        .join(Document, Document.id == Flashcard.document_id)
        .filter(Document.owner_id == user.id)
    )
    if document_id:
        query = query.filter(Flashcard.document_id == document_id)
    return query.order_by(Flashcard.created_at.desc()).all()


@router.post(
    "/documents/{document_id}/flashcards",
    response_model=list[FlashcardResponse],
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute")
def generate_flashcards(
    document_id: str,
    payload: FlashcardGenerateRequest,
    request: Request,
    user: CurrentUser,
    db: DbSession,
) -> list[Flashcard]:
    return create_flashcards(db, user, document_id, payload.count, payload.difficulty)


@router.patch("/flashcards/{flashcard_id}/review", response_model=FlashcardResponse)
def review_card(flashcard_id: str, user: CurrentUser, db: DbSession) -> Flashcard:
    return review_flashcard(db, user, flashcard_id)


@router.get("/dashboard")
def dashboard(user: CurrentUser, db: DbSession) -> dict:
    documents = db.query(Document).filter(Document.owner_id == user.id).order_by(Document.created_at.desc()).all()
    attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == user.id).all()
    sessions = db.query(Conversation).join(Document).filter(Document.owner_id == user.id).count()
    completed_quizzes = len(attempts)
    average_score = round(sum(attempt.score for attempt in attempts) / completed_quizzes) if completed_quizzes else 0
    usage = db.query(UsageRecord).filter(UsageRecord.user_id == user.id).order_by(UsageRecord.created_at.desc()).limit(5).all()
    activity = [
        {"title": record.feature.replace("_", " ").capitalize(), "time": record.created_at.isoformat()}
        for record in usage
    ]
    now = datetime.now(timezone.utc)
    activity_days = {
        row[0].date()
        for row in db.query(UsageRecord.created_at).filter(
            UsageRecord.user_id == user.id,
            UsageRecord.created_at >= now - timedelta(days=30),
        ).all()
        if row[0] is not None
    }
    streak = 0
    today = now.date()
    current_day = today if today in activity_days else today - timedelta(days=1)
    while current_day in activity_days:
        streak += 1
        current_day -= timedelta(days=1)
    week_start = today - timedelta(days=6)
    week_start_datetime = datetime.combine(week_start, datetime.min.time(), tzinfo=timezone.utc)
    week_usage = db.query(UsageRecord.created_at).filter(
        UsageRecord.user_id == user.id,
        UsageRecord.created_at >= week_start_datetime,
    ).all()
    counts_by_day: dict[object, int] = {}
    for (created_at,) in week_usage:
        day = created_at.date()
        counts_by_day[day] = counts_by_day.get(day, 0) + 1
    weekly_activity = [
        {
            "day": (week_start + timedelta(days=index)).strftime("%a"),
            "actions": counts_by_day.get(week_start + timedelta(days=index), 0),
        }
        for index in range(7)
    ]
    upcoming_tasks = (
        db.query(StudyTask)
        .filter(
            StudyTask.owner_id == user.id,
            StudyTask.completed.is_(False),
            StudyTask.due_date.is_not(None),
            StudyTask.due_date <= today + timedelta(days=7),
        )
        .order_by(StudyTask.due_date.asc())
        .limit(5)
        .all()
    )
    return {
        "total_documents": len(documents),
        "study_sessions": sessions + completed_quizzes,
        "quizzes_completed": completed_quizzes,
        "average_score": average_score,
        "streak": streak,
        "weekly_activity": weekly_activity,
        "upcoming_tasks": [
            {"id": task.id, "title": task.title, "due_date": task.due_date.isoformat()}
            for task in upcoming_tasks
        ],
        "recent_documents": [
            {
                "id": document.id,
                "name": document.name,
                "type": document.file_type.upper(),
                "pages": document.page_count,
                "uploaded_at": document.created_at.isoformat(),
                "status": document.status,
            }
            for document in documents[:5]
        ],
        "recent_activity": activity,
    }


@router.get("/analytics")
def analytics(user: CurrentUser, db: DbSession) -> dict:
    quiz_attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == user.id).all()
    documents = db.query(Document).filter(Document.owner_id == user.id).count()
    flashcards = (
        db.query(Flashcard)
        .join(Document, Document.id == Flashcard.document_id)
        .filter(Document.owner_id == user.id)
        .count()
    )
    sessions = db.query(Conversation).join(Document).filter(Document.owner_id == user.id).count()
    return {
        "documents": documents,
        "study_sessions": sessions + len(quiz_attempts),
        "quizzes_completed": len(quiz_attempts),
        "average_score": round(sum(item.score for item in quiz_attempts) / len(quiz_attempts), 2)
        if quiz_attempts
        else 0,
        "flashcards_created": flashcards,
        "flashcards_reviewed": (
            db.query(func.coalesce(func.sum(Flashcard.review_count), 0))
            .join(Document, Document.id == Flashcard.document_id)
            .filter(Document.owner_id == user.id)
            .scalar()
        ),
    }


@router.get("/settings")
def settings(user: CurrentUser) -> dict:
    return {"id": user.id, "email": user.email, "display_name": user.display_name, "created_at": user.created_at}


@router.patch("/settings")
def update_settings(payload: ProfileUpdate, user: CurrentUser, db: DbSession) -> dict:
    normalized = payload.display_name.strip()
    if not normalized or len(normalized) > 80:
        raise HTTPException(status_code=422, detail="Display name must be between 1 and 80 characters.")
    user.display_name = normalized
    db.commit()
    return {"id": user.id, "email": user.email, "display_name": user.display_name, "created_at": user.created_at}
