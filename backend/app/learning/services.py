from app.core.entities import Attempt, Exercise
from app.core.errors import InvalidInput
from app.core.rules import normalize_answer


def grade_answer(exercise: Exercise, answer: str) -> tuple[str, bool]:
    answer = answer.strip()[:500]
    if exercise.kind == "choice" and answer not in exercise.options:
        raise InvalidInput("choose_option")
    return answer, normalize_answer(answer) == normalize_answer(exercise.answer)


def homework_text(value: str) -> str:
    value = value.strip()
    if not 1 <= len(value) <= 5000:
        raise InvalidInput("invalid_homework")
    return value


def transcript_unlocked(exercises: tuple[Exercise, ...], attempts: list[Attempt]) -> bool:
    return bool(exercises and {exercise.id for exercise in exercises}.issubset({attempt.exercise_id for attempt in attempts}))
