from app.core.schemas import CsrfBody


class IssueBody(CsrfBody):
    message: str
    recipient_tutor_id: int | None = None
