from pydantic import Field

from app.core.schemas import CsrfBody


class AssignBody(CsrfBody):
    learner_id: int
    lesson_id: int


class FeedbackBody(CsrfBody):
    feedback: str


class StudentProfileBody(CsrfBody):
    name: str
    level: str = "A1"
    notes: str = ""


class StudentNoteBody(CsrfBody):
    text: str


class ArchiveStudentBody(CsrfBody):
    archived: bool


class AcceptInvitationBody(CsrfBody):
    child_id: int | None = None


class ProvisionStudentBody(CsrfBody):
    username: str


class RegisterInvitedStudentBody(CsrfBody):
    name: str
    username: str
    password: str
    email: str | None = None
    confirm_connection: bool


class ActivateStudentBody(CsrfBody):
    password: str
    confirm_connection: bool


class SignupBody(CsrfBody):
    open: bool


class LessonBody(CsrfBody):
    title: str
    objective: str
    theory: str
    adult_examples: str
    child_examples: str
    homework: str = ""
    published: bool = False


class NewLessonBody(LessonBody):
    level: str
    position: int


class ExerciseBody(CsrfBody):
    kind: str = "text"
    prompt: str
    options: list[str] = Field(default_factory=list)
    answer: str
    explanation: str
