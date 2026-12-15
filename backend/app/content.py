"""Compatibility entry point for the content seeding command."""

import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.learning.use_cases import seed_lessons as run_seed
from app.repositories import SqlAlchemyRepository


def seed_lessons(db: Session) -> int:
    content = json.loads(
        Path(__file__).with_name("content.json").read_text(encoding="utf-8")
    )
    return run_seed(SqlAlchemyRepository(db), content)
