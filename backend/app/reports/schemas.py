from app.core.schemas import CsrfBody


class IssueBody(CsrfBody):
    message: str
