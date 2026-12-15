from app.core.schemas import CsrfBody


class AttemptBody(CsrfBody):
    response: str


class HomeworkBody(CsrfBody):
    text: str
