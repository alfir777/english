class ApplicationError(Exception):
    """A business failure translated to HTTP only at the presentation edge."""


class InvalidInput(ApplicationError):
    def __init__(self, key: str, *, errors: list[dict] | None = None):
        self.errors = errors or []
        super().__init__(key)


class ScheduleConflict(InvalidInput):
    def __init__(self, conflicts: list[dict]):
        self.conflicts = conflicts
        super().__init__("schedule_conflict")


class Unauthenticated(ApplicationError):
    pass


class Forbidden(ApplicationError):
    pass


class NotFound(ApplicationError):
    pass


class Unavailable(ApplicationError):
    pass
