from app.core.rules import validate_exercise


def lesson_fields(fields: dict[str, object]) -> dict[str, str]:
    return {
        "title": str(fields["title"]).strip()[:200],
        "objective": str(fields["objective"]).strip(),
        "theory": str(fields["theory"]).strip(),
        "adult_examples": str(fields["adult_examples"]).strip(),
        "child_examples": str(fields["child_examples"]).strip(),
        "homework": str(fields.get("homework", "")).strip(),
    }


def exercise_fields(fields: dict[str, object]) -> dict[str, object]:
    kind = str(fields["kind"])
    prompt = str(fields["prompt"])
    answer = str(fields["answer"])
    return {
        "kind": kind,
        "prompt": prompt.strip(),
        "options": validate_exercise(kind, prompt, list(fields["options"]), answer),
        "answer": answer.strip(),
        "explanation": str(fields["explanation"]).strip(),
    }
