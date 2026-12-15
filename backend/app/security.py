"""Compatibility exports for existing integrations."""

from .core.security import hasher

hash_password = hasher.hash
verify_password = hasher.verify

__all__ = ["hash_password", "verify_password"]
