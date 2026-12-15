from app.core.schemas import CsrfBody


class ChildPasswordBody(CsrfBody):
    password: str


class ChildBody(CsrfBody):
    name: str
    username: str
    password: str
    parent_confirmed: bool
