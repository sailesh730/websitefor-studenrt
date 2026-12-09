from types import SimpleNamespace

from app.database import apply_supabase_user_context


class RecordingConnection:
    def __init__(self):
        self.statements = []

    def exec_driver_sql(self, statement):
        self.statements.append((statement, None))

    def execute(self, statement, parameters):
        self.statements.append((statement, parameters))


def test_authenticated_session_sets_rls_role_and_user_claim():
    connection = RecordingConnection()
    session = SimpleNamespace(info={"supabase_user_id": "student-uuid"})

    apply_supabase_user_context(session, None, connection)

    assert connection.statements[0] == ("SET LOCAL ROLE authenticated", None)
    assert connection.statements[1][1] == {"user_id": "student-uuid"}


def test_unscoped_session_does_not_change_database_role():
    connection = RecordingConnection()

    apply_supabase_user_context(SimpleNamespace(info={}), None, connection)

    assert connection.statements == []
