class ApplicationError(Exception):
    """A business failure translated to HTTP only at the presentation edge."""


class InvalidInput(ApplicationError):
    pass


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
