from pydantic import BaseModel


class CsrfBody(BaseModel):
    csrf: str
