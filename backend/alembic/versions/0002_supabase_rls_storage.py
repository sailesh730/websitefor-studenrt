"""Enable user-scoped RLS and provision private Supabase Storage.

Revision ID: 0002_supabase_rls_storage
Revises: 0001_initial
"""
from alembic import op


revision = "0002_supabase_rls_storage"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


OWNERSHIP_POLICIES = {
    "users": ("id = auth.uid()::text",),
    "documents": ("owner_id = auth.uid()::text",),
    "refresh_tokens": ("user_id = auth.uid()::text",),
    "revoked_access_tokens": ("user_id = auth.uid()::text",),
    "study_tasks": ("owner_id = auth.uid()::text",),
    "subscriptions": ("user_id = auth.uid()::text",),
    "usage_records": ("user_id = auth.uid()::text",),
    "document_chunks": (
        "EXISTS (SELECT 1 FROM public.documents d "
        "WHERE d.id = document_chunks.document_id AND d.owner_id = auth.uid()::text)",
    ),
    "embeddings": (
        "EXISTS (SELECT 1 FROM public.document_chunks c "
        "JOIN public.documents d ON d.id = c.document_id "
        "WHERE c.id = embeddings.chunk_id AND d.owner_id = auth.uid()::text)",
    ),
    "conversations": (
        "EXISTS (SELECT 1 FROM public.documents d "
        "WHERE d.id = conversations.document_id AND d.owner_id = auth.uid()::text)",
    ),
    "messages": (
        "EXISTS (SELECT 1 FROM public.conversations c "
        "JOIN public.documents d ON d.id = c.document_id "
        "WHERE c.id = messages.conversation_id AND d.owner_id = auth.uid()::text)",
    ),
    "summaries": (
        "EXISTS (SELECT 1 FROM public.documents d "
        "WHERE d.id = summaries.document_id AND d.owner_id = auth.uid()::text)",
    ),
    "quizzes": (
        "EXISTS (SELECT 1 FROM public.documents d "
        "WHERE d.id = quizzes.document_id AND d.owner_id = auth.uid()::text)",
    ),
    "questions": (
        "EXISTS (SELECT 1 FROM public.quizzes q "
        "JOIN public.documents d ON d.id = q.document_id "
        "WHERE q.id = questions.quiz_id AND d.owner_id = auth.uid()::text)",
    ),
    "quiz_attempts": (
        "user_id = auth.uid()::text AND EXISTS (SELECT 1 FROM public.quizzes q "
        "JOIN public.documents d ON d.id = q.document_id "
        "WHERE q.id = quiz_attempts.quiz_id AND d.owner_id = auth.uid()::text)",
    ),
    "flashcards": (
        "EXISTS (SELECT 1 FROM public.documents d "
        "WHERE d.id = flashcards.document_id AND d.owner_id = auth.uid()::text)",
    ),
}

INDEXES = (
    ("ix_documents_owner_created", "documents", "owner_id, created_at"),
    ("ix_conversations_document_created", "conversations", "document_id, created_at"),
    ("ix_messages_conversation_created", "messages", "conversation_id, created_at"),
    ("ix_quiz_attempts_user_quiz_created", "quiz_attempts", "user_id, quiz_id, created_at"),
    ("ix_study_tasks_owner_due_date", "study_tasks", "owner_id, due_date"),
    ("ix_usage_records_user_feature_created", "usage_records", "user_id, feature, created_at"),
)


def _literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def upgrade() -> None:
    from app.config import get_settings

    for index_name, table_name, columns in INDEXES:
        op.execute(f"CREATE INDEX IF NOT EXISTS {index_name} ON public.{table_name} ({columns})")

    tables = ", ".join(f"public.{table_name}" for table_name in OWNERSHIP_POLICIES)
    op.execute("GRANT USAGE ON SCHEMA public TO authenticated")
    op.execute("GRANT USAGE ON SCHEMA auth TO authenticated")
    op.execute("GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated")
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON {tables} TO authenticated")
    for table_name, (predicate,) in OWNERSHIP_POLICIES.items():
        op.execute(f"ALTER TABLE public.{table_name} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE public.{table_name} FORCE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY studymind_user_ownership ON public.{table_name} "
            f"FOR ALL TO authenticated USING ({predicate}) WITH CHECK ({predicate})"
        )

    bucket = get_settings().supabase_storage_bucket
    bucket_sql = _literal(bucket)
    op.execute(
        "INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) "
        f"VALUES ({bucket_sql}, {bucket_sql}, FALSE, 20971520, "
        "ARRAY['application/pdf', "
        "'application/vnd.openxmlformats-officedocument.wordprocessingml.document', "
        "'text/plain']::text[]) "
        "ON CONFLICT (id) DO UPDATE SET public = FALSE, file_size_limit = 20971520, "
        "allowed_mime_types = EXCLUDED.allowed_mime_types"
    )
    op.execute(
        "CREATE POLICY studymind_private_documents_service_role ON storage.objects "
        f"FOR ALL TO service_role USING (bucket_id = {bucket_sql}) "
        f"WITH CHECK (bucket_id = {bucket_sql})"
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS studymind_private_documents_service_role ON storage.objects")
    for table_name in OWNERSHIP_POLICIES:
        op.execute(f"DROP POLICY IF EXISTS studymind_user_ownership ON public.{table_name}")
    tables = ", ".join(f"public.{table_name}" for table_name in OWNERSHIP_POLICIES)
    op.execute(f"REVOKE SELECT, INSERT, UPDATE, DELETE ON {tables} FROM authenticated")
    for index_name, _, _ in INDEXES:
        op.execute(f"DROP INDEX IF EXISTS public.{index_name}")
