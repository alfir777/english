from dataclasses import dataclass


@dataclass(frozen=True)
class AppConfig:
    production: bool
    smtp_ready: bool
