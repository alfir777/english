from typing import Literal

from app.core.locales.en import MESSAGES as EN_MESSAGES
from app.core.locales.ru import MESSAGES as RU_MESSAGES

Language = Literal["ru", "en"]


def preferred_language(header: str | None) -> Language:
    choices: list[tuple[float, int, Language]] = []
    for index, entry in enumerate((header or "").split(",")):
        parts = entry.strip().lower().split(";")
        language = parts[0].split("-")[0]
        if language not in ("ru", "en"):
            continue
        try:
            quality = next(
                (float(part.strip()[2:]) for part in parts[1:] if part.strip().startswith("q=")),
                1.0,
            )
        except ValueError:
            continue
        if 0 < quality <= 1:
            choices.append((quality, -index, language))
    return max(choices)[2] if choices else "ru"


def message_for(key: str, language: Language) -> str:
    messages = EN_MESSAGES if language == "en" else RU_MESSAGES
    return messages[key]
