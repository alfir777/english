from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.i18n import message_for, preferred_language


def localized_response(
    request: Request, key: str, payload: dict | None = None
) -> dict:
    language = preferred_language(request.headers.get("accept-language"))
    return {**(payload if payload is not None else {"ok": True}), "message": message_for(key, language)}


def localized_error(request: Request, key: str, status: int) -> JSONResponse:
    language = preferred_language(request.headers.get("accept-language"))
    return JSONResponse(
        {"detail": message_for(key, language)},
        status_code=status,
        headers={"Content-Language": language, "Vary": "Accept-Language"},
    )
