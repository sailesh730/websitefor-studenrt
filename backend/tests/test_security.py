from app.utils.security import hash_password, hash_refresh_token, verify_password


def test_password_hash_verifies_without_storing_plaintext():
    password = "StudyMind-test-password"
    password_hash = hash_password(password)

    assert password_hash != password
    assert verify_password(password, password_hash)
    assert not verify_password("wrong-password", password_hash)


def test_refresh_tokens_are_stored_as_one_way_hashes():
    token = "opaque-refresh-token-value"

    assert hash_refresh_token(token) != token
    assert hash_refresh_token(token) == hash_refresh_token(token)
