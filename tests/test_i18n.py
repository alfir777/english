import json

from starlette.requests import Request

from app.core.config import Settings
from app.core.errors import Unauthenticated
from app.core.i18n import message_for, preferred_language
from app.core.locales.en import MESSAGES as EN_MESSAGES
from app.core.locales.ru import MESSAGES as RU_MESSAGES
from app.core.mail import SmtpResetEmailSender
from app.http import localized_response
from app.main import application_error_handler


def request_with_language(header: str) -> Request:
    return Request({"type": "http", "headers": [(b"accept-language", header.encode())]})


def test_language_negotiation_and_catalogs():
    assert set(EN_MESSAGES) == set(RU_MESSAGES)
    assert preferred_language("en-US,en;q=0.9,ru;q=0.8") == "en"
    assert preferred_language("en;q=0.4,ru-RU;q=0.9") == "ru"
    assert preferred_language("en;q=0,fr;q=1") == "ru"
    assert preferred_language(None) == "ru"
    assert message_for("login_required", "en") == "Sign in to your account"


def test_error_and_success_messages_follow_accept_language():
    request = request_with_language("en-US")
    response = application_error_handler(request, Unauthenticated("login_required"))
    assert response.status_code == 401
    assert response.headers["content-language"] == "en"
    assert json.loads(response.body) == {"detail": "Sign in to your account"}
    assert localized_response(request, "saved") == {"ok": True, "message": "Saved"}

    request = request_with_language("ru")
    assert localized_response(request, "saved") == {"ok": True, "message": "Сохранено"}


def test_reset_email_uses_requested_language(monkeypatch):
    sent = []

    class FakeSmtp:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def starttls(self):
            pass

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr("app.core.mail.smtplib.SMTP", FakeSmtp)
    settings = Settings(
        _env_file=None,
        SMTP_HOST="smtp.example.com",
        SMTP_FROM="English JaTu <noreply@example.com>",
        PUBLIC_BASE_URL="https://english.example.com",
    )
    sender = SmtpResetEmailSender(settings)
    sender.send_reset("reader@example.com", "token", "en")
    sender.send_reset("reader@example.com", "token", "ru")
    assert sent[0]["Subject"] == "Reset your password — English JaTu"
    assert "To set a new password" in sent[0].get_content()
    assert sent[1]["Subject"] == "Восстановление доступа — English JaTu"
