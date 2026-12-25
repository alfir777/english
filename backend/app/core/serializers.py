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


def lesson_data(lesson: Lesson, *, include_answers: bool = False, transcript_released: bool = False) -> dict:
    blocks = [dict(block) for block in lesson.content_blocks]
    exercise_ids = {
        exercise.source_block_position: exercise.id
        for exercise in lesson.exercises
        if exercise.source_block_position is not None
    }
    if not include_answers:
        for index, block in enumerate(blocks):
            if block.get("type") in {"choice", "fill_gaps"} and index in exercise_ids:
                block["exercise_id"] = exercise_ids[index]
    if not include_answers:
        for block in blocks:
            if block.get("type") == "choice":
                block.pop("answer", None)
                block.pop("explanation", None)
            if block.get("type") == "multiple_choice" or block.get("type") == "fill_gaps":
                block.pop("answers", None)
            if block.get("type") == "fill_gaps":
                block.pop("explanation", None)
            if block.get("type") == "matching":
                pairs = block.pop("pairs", [])
                block["left_items"] = [pair.get("left", "") for pair in pairs]
                block["right_items"] = sorted(
                    (pair.get("right", "") for pair in pairs), key=str.casefold
                )
            if block.get("type") == "free_response":
                block.pop("teacher_notes", None)
            if block.get("type") == "audio":
                block.pop("teacher_notes", None)
                if block.get("transcript_visibility") == "after_completion" and not transcript_released:
                    block.pop("transcript", None)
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
        "material_uid": lesson.material_uid,
        "library_type": "personal" if lesson.owner_id is not None else "system",
        "category": lesson.category,
        "topic": lesson.topic,
        "topic_position": lesson.topic_position,
        "material_position": lesson.material_position,
        "duration_minutes": lesson.duration_minutes,
        "content_schema_version": lesson.content_schema_version,
        "content_blocks": blocks,
        "exercises": [
            {
                "id": ex.id,
                "position": ex.position,
                "source_block_position": ex.source_block_position,
                "kind": ex.kind,
                "prompt": ex.prompt,
                "options": ex.options,
                "explanation": ex.explanation if include_answers else None,
                "answer": ex.answer if include_answers else None,
            }
            for ex in lesson.exercises
        ],
    }
