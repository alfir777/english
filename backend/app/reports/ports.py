from typing import Protocol


class ReportRepository(Protocol):
    def add_report(self, user_id: int, message: str) -> None: ...

    def commit(self) -> None: ...
