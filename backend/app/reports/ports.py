from typing import Protocol


class ReportRepository(Protocol):
    def active_link(self, teacher_id: int, learner_id: int) -> bool: ...

    def add_report(
        self, user_id: int, message: str, recipient_tutor_id: int | None
    ) -> None: ...

    def commit(self) -> None: ...
