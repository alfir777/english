import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_settings_parse_environment_and_validate_production(monkeypatch):
    monkeypatch.setenv("SMTP_PORT", "2525")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_FROM", "English JaTu <noreply@example.com>")
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://english.example.com")
    settings = Settings(_env_file=None, APP_ENV="development")
    assert settings.smtp_port == 2525
    assert settings.app_config.smtp_ready is True

    with pytest.raises(ValidationError):
        Settings(_env_file=None, APP_ENV="production", SESSION_SECRET="short", DATABASE_URL="sqlite:///./test.db")


def test_openapi_exposes_only_versioned_api_paths():
    from app.main import app

    paths = [path for path in app.openapi()["paths"] if path.startswith("/api/")]
    assert "/api/v1/session" in paths
    assert "/api/v1/health" in paths
    assert all(path.startswith("/api/v1/") for path in paths)


def test_sentry_trace_sampling_by_environment():
    development = Settings(_env_file=None, APP_ENV="development")
    production = Settings(
        _env_file=None,
        APP_ENV="production",
        SESSION_SECRET="x" * 32,
        DATABASE_URL="postgresql+psycopg://user:pass@localhost/test",
    )

    assert development.traces_sample_rate == 1.0
    assert production.traces_sample_rate == 0.01
    assert Settings(
        _env_file=None, APP_ENV="development", SENTRY_TRACES_SAMPLE_RATE=0.25
    ).traces_sample_rate == 0.25

    with pytest.raises(ValidationError):
        Settings(_env_file=None, SENTRY_TRACES_SAMPLE_RATE=1.1)
