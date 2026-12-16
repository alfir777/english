class ApplicationError(Exception):
    """A business failure translated to HTTP only at the presentation edge."""


class InvalidInput(ApplicationError):
    pass


class Unauthenticated(ApplicationError):
    pass


class Forbidden(ApplicationError):
    pass


class NotFound(ApplicationError):
    pass


class Unavailable(ApplicationError):
    pass
