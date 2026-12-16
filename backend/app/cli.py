import argparse

from app.content import seed_lessons
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hasher
from app.repositories import SqlAlchemyRepository
from app.teaching.use_cases import create_teacher


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("seed")
    for command in ("create-teacher", "create-admin"):
        account = sub.add_parser(command)
        account.add_argument("email")
        account.add_argument("name")
    args = parser.parse_args()
    with SessionLocal() as db:
        if args.command == "seed":
            print(f"Created {seed_lessons(db)} draft lessons")
            return
        settings = get_settings()
        password = settings.teacher_password
        if not password or len(password) < 12:
            parser.error("Set TEACHER_PASSWORD to at least 12 characters")
        try:
            create_teacher(
                SqlAlchemyRepository(db),
                hasher,
                args.email,
                args.name,
                password,
                is_superuser=args.command == "create-admin",
            )
        except ValueError as error:
            parser.error(str(error))
        print("Administrator created" if args.command == "create-admin" else "Teacher created")


if __name__ == "__main__":
    main()
