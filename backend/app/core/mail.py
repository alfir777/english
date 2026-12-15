import smtplib
from email.message import EmailMessage

from .config import Settings
from .i18n import Language, message_for


class SmtpResetEmailSender:
    def __init__(self, settings: Settings):
        self.settings = settings

    def send_reset(self, email: str, token: str, language: Language) -> None:
        settings = self.settings
        if not settings.smtp_ready:
            raise RuntimeError("SMTP settings are incomplete")
        base_url = settings.public_base_url.rstrip("/")
        message = EmailMessage()
        message["Subject"] = message_for("reset_email_subject", language)
        message["From"] = settings.smtp_from
        message["To"] = email
        message.set_content(
            f"{message_for('reset_email_intro', language)}\n"
            f"{base_url}/reset-password?token={token}\n\n"
            f"{message_for('reset_email_footer', language)}"
        )
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls()
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password or "")
            server.send_message(message)
