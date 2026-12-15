from typing import Protocol

from app.core.i18n import Language


class PasswordHasher(Protocol):
    def hash(self, password: str) -> str: ...
    def verify(self, password: str, encoded: str) -> bool: ...


class ResetEmailSender(Protocol):
    def send_reset(self, email: str, token: str, language: Language) -> None: ...
