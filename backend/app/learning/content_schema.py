"""Versioned, reusable validation for imported and editor-authored material blocks."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator


class Block(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ExplanationBlock(Block):
    type: Literal["explanation"]
    heading: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=12000)


class ExamplesBlock(Block):
    type: Literal["examples"]
    heading: str = Field(default="", max_length=200)
    items: list[dict[str, str]] = Field(min_length=1, max_length=100)


class TableBlock(Block):
    type: Literal["table"]
    columns: list[str] = Field(min_length=1, max_length=12)
    rows: list[list[str]] = Field(min_length=1, max_length=200)


class VocabularyBlock(Block):
    type: Literal["vocabulary"]
    items: list[dict[str, str]] = Field(min_length=1, max_length=300)


class ReadingBlock(Block):
    type: Literal["reading"]
    title: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=20000)


class QuestionsBlock(Block):
    type: Literal["questions"]
    items: list[str] = Field(min_length=1, max_length=50)


class ChoiceBlock(Block):
    type: Literal["choice"]
    prompt: str = Field(min_length=1, max_length=2000)
    options: list[str] = Field(min_length=2, max_length=20)
    answer: str = Field(min_length=1, max_length=1000)
    explanation: str = Field(default="", max_length=4000)


class MultipleChoiceBlock(Block):
    type: Literal["multiple_choice"]
    prompt: str = Field(min_length=1, max_length=2000)
    options: list[str] = Field(min_length=2, max_length=20)
    answers: list[str] = Field(min_length=1, max_length=20)


class FillGapsBlock(Block):
    type: Literal["fill_gaps"]
    prompt: str = Field(min_length=1, max_length=4000)
    answers: list[str] = Field(min_length=1, max_length=50)
    explanation: str = Field(default="", max_length=4000)


class MatchingBlock(Block):
    type: Literal["matching"]
    prompt: str = Field(min_length=1, max_length=2000)
    pairs: list[dict[str, str]] = Field(min_length=2, max_length=50)


class FreeResponseBlock(Block):
    type: Literal["free_response"]
    prompt: str = Field(min_length=1, max_length=4000)
    teacher_notes: str = Field(default="", max_length=4000)


class SpeakingBlock(Block):
    type: Literal["speaking"]
    prompt: str = Field(min_length=1, max_length=4000)
    follow_up: list[str] = Field(default_factory=list, max_length=30)


class MediaBlock(Block):
    type: Literal["media"]
    title: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=1, max_length=2000)
    media_kind: Literal["audio", "image", "pdf", "video", "link"]


class FileBlock(Block):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, json_schema_extra={"anyOf": [
        {"properties": {"file_id": {"type": "string"}}, "required": ["file_id"]},
        {"properties": {"import_path": {"type": "string"}}, "required": ["import_path"]},
    ]})
    file_id: str | None = Field(default=None, min_length=36, max_length=36)
    title: str = Field(default="", max_length=200)
    caption: str = Field(default="", max_length=2000)
    instruction: str = Field(default="", max_length=4000)
    import_path: str | None = Field(default=None, max_length=500, pattern=r"^[A-Za-z0-9_.-][A-Za-z0-9_./ -]*$", json_schema_extra={"not": {"pattern": r"(^|/)\.\.(/|$)"}})

    @model_validator(mode="after")
    def has_source(self):
        if not self.file_id and not self.import_path:
            raise ValueError("A file or relative import path is required")
        if self.import_path and ".." in self.import_path.split("/"):
            raise ValueError("Import path must stay inside the package")
        return self


class AudioBlock(FileBlock):
    type: Literal["audio"]
    transcript: str = Field(default="", max_length=20000)
    transcript_visibility: Literal["immediate", "after_completion"] = "immediate"
    vocabulary: list[dict[str, str]] = Field(default_factory=list, max_length=300)
    teacher_notes: str = Field(default="", max_length=4000)


class ImageBlock(FileBlock):
    type: Literal["image"]
    alt: str = Field(min_length=1, max_length=500)


class WorksheetBlock(FileBlock):
    type: Literal["worksheet"]


class AttachmentBlock(FileBlock):
    type: Literal["attachment"]


ContentBlock = Annotated[
    ExplanationBlock
    | ExamplesBlock
    | TableBlock
    | VocabularyBlock
    | ReadingBlock
    | QuestionsBlock
    | ChoiceBlock
    | MultipleChoiceBlock
    | FillGapsBlock
    | MatchingBlock
    | FreeResponseBlock
    | SpeakingBlock
    | MediaBlock
    | AudioBlock
    | ImageBlock
    | WorksheetBlock
    | AttachmentBlock,
    Field(discriminator="type"),
]

CONTENT_BLOCKS = TypeAdapter(list[ContentBlock])


def validate_content_blocks(value: object) -> list[dict]:
    """Validate the shared v1 block schema and return JSON-safe dictionaries."""
    return [item.model_dump(mode="json") for item in CONTENT_BLOCKS.validate_python(value)]


def content_json_schema() -> dict:
    block_schema = CONTENT_BLOCKS.json_schema()
    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$id": "https://english.jatu.ru/schemas/learning-material-v2.json",
        "title": "English JaTu Learning Material v2",
        "description": "Stable metadata and ordered typed content blocks for a library material.",
        "$defs": block_schema["$defs"],
        "type": "object",
        "additionalProperties": False,
        "required": ["content_schema_version", "material_uid", "level", "category", "topic", "title", "content_blocks"],
        "properties": {
            "content_schema_version": {"const": 2},
            "material_uid": {"type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$"},
            "level": {"enum": ["A0", "A1", "A2", "B1", "B2", "C1", "C2"]},
            "category": {"enum": ["grammar", "vocabulary", "listening", "reading", "speaking", "writing"]},
            "topic": {"type": "string", "minLength": 1, "maxLength": 160},
            "topic_position": {"type": "integer", "minimum": 0},
            "material_position": {"type": "integer", "minimum": 0},
            "title": {"type": "string", "minLength": 1, "maxLength": 200},
            "objective": {"type": "string", "maxLength": 4000},
            "duration_minutes": {"type": ["integer", "null"], "minimum": 1, "maximum": 600},
            "content_blocks": {"type": "array", "maxItems": 200, "items": block_schema["items"]},
        },
    }
