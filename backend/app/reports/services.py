from app.core.errors import InvalidInput


def report_message(value: str) -> str:
    value = value.strip()
    if not 10 <= len(value) <= 2000:
        raise InvalidInput("invalid_report")
    return value
