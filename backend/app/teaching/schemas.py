from pydantic import Field

from app.core.schemas import CsrfBody


class AssignBody(CsrfBody):
    learner_id: int
    lesson_id: int


class FeedbackBody(CsrfBody):
    feedback: str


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
