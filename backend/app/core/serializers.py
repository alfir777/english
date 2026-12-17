from .entities import Lesson, User


def public_user(user: User | None) -> dict | None:
    if user is None:
        return None
    return {
        "id": user.id,
        "name": user.name,
        "role": user.role,
        "is_superuser": user.is_superuser,
        "is_blocked": user.is_blocked,
        "level": user.level,
        "username": user.username,
        "must_change_password": user.must_change_password,
    }


def lesson_data(lesson: Lesson, *, include_answers: bool = False) -> dict:
    return {
        "id": lesson.id,
        "level": lesson.level,
        "position": lesson.position,
        "title": lesson.title,
        "objective": lesson.objective,
        "theory": lesson.theory,
        "adult_examples": lesson.adult_examples,
        "child_examples": lesson.child_examples,
        "homework": lesson.homework,
        "published": lesson.published,
        "archived": lesson.archived,
        "exercises": [
            {
                "id": ex.id,
                "position": ex.position,
                "kind": ex.kind,
                "prompt": ex.prompt,
                "options": ex.options,
                "explanation": ex.explanation if include_answers else None,
                "answer": ex.answer if include_answers else None,
            }
            for ex in lesson.exercises
        ],
    }
