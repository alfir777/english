"""HTTP input contracts for creating and editing learning library materials."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.schemas import CsrfBody

CEFRLevel = Literal["A0", "A1", "A2", "B1", "B2", "C1", "C2"]
LibraryCategory = Literal[
    "grammar", "vocabulary", "listening", "reading", "speaking", "writing"
]


class LibraryMaterialBody(CsrfBody):
    model_config = ConfigDict(extra="forbid")
    material_uid: str | None = Field(default=None, min_length=1, max_length=120)
    level: CEFRLevel
    category: LibraryCategory
    topic: str = Field(default="", max_length=160)
    topic_position: int = Field(default=0, ge=0, le=10000)
    material_position: int = Field(default=0, ge=0, le=10000)
    title: str = Field(default="", max_length=200)
    objective: str = Field(default="", max_length=4000)
    duration_minutes: int | None = Field(default=None, ge=1, le=600)
    content_schema_version: Literal[1, 2] = 2
    content_blocks: list[dict] = Field(default_factory=list, max_length=200)
    published: bool = False


class LibraryMaterialPatchBody(CsrfBody):
    model_config = ConfigDict(extra="forbid")
    level: CEFRLevel | None = None
    category: LibraryCategory | None = None
    topic: str | None = Field(default=None, max_length=160)
    topic_position: int | None = Field(default=None, ge=0, le=10000)
    material_position: int | None = Field(default=None, ge=0, le=10000)
    title: str | None = Field(default=None, max_length=200)
    objective: str | None = Field(default=None, max_length=4000)
    duration_minutes: int | None = Field(default=None, ge=1, le=600)
    content_blocks: list[dict] | None = Field(default=None, max_length=200)
    published: bool | None = None
    archived: bool | None = None


class ImportMaterial(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    content_schema_version: Literal[1, 2]
    material_uid: str = Field(min_length=1, max_length=120, pattern=r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$")
    level: CEFRLevel
    category: LibraryCategory
    topic: str = Field(min_length=1, max_length=160)
    title: str = Field(min_length=1, max_length=200)
    topic_position: int = Field(default=0, ge=0, le=10000)
    material_position: int = Field(default=0, ge=0, le=10000)
    objective: str = Field(default="", max_length=4000)
    duration_minutes: int | None = Field(default=None, ge=1, le=600)
    content_blocks: list[dict] = Field(max_length=200)


class MaterialImportBody(CsrfBody):
    data: dict | list | None
    overwrite_conflicts: bool = False
    source_filename: str = Field(default="materials.json", max_length=255)


class MaterialExportBody(CsrfBody):
    material_ids: list[int] = Field(min_length=1, max_length=200)
    format: Literal["json", "zip"]
