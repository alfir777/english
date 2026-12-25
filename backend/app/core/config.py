"""Validated application settings loaded from the environment and optional .env file."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from .types import AppConfig


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "production"] = Field(
        "development", validation_alias="APP_ENV"
    )
    database_url: str = Field("sqlite:///./english.db", validation_alias="DATABASE_URL")
    session_secret: str | None = Field(None, validation_alias="SESSION_SECRET")
    sentry_dsn: str | None = Field(None, validation_alias="SENTRY_DSN")
    sentry_traces_sample_rate: float | None = Field(
        None, ge=0, le=1, validation_alias="SENTRY_TRACES_SAMPLE_RATE"
    )
    public_base_url: str | None = Field(None, validation_alias="PUBLIC_BASE_URL")
    smtp_host: str | None = Field(None, validation_alias="SMTP_HOST")
    smtp_port: int = Field(587, ge=1, le=65535, validation_alias="SMTP_PORT")
    smtp_user: str | None = Field(None, validation_alias="SMTP_USER")
    smtp_password: str | None = Field(None, validation_alias="SMTP_PASSWORD")
    smtp_from: str | None = Field(None, validation_alias="SMTP_FROM")
    teacher_password: str | None = Field(None, validation_alias="TEACHER_PASSWORD")
    s3_endpoint_url: str | None = Field(None, validation_alias="S3_ENDPOINT_URL")
    s3_access_key_id: str | None = Field(None, validation_alias="S3_ACCESS_KEY_ID")
    s3_secret_access_key: str | None = Field(None, validation_alias="S3_SECRET_ACCESS_KEY")
    s3_bucket_name: str | None = Field(None, validation_alias="S3_BUCKET_NAME")
    s3_region: str = Field("us-east-1", validation_alias="S3_REGION")
    s3_addressing_style: Literal["auto", "path", "virtual"] = Field("auto", validation_alias="S3_ADDRESSING_STYLE")
    s3_presigned_url_expiration: int = Field(300, ge=30, le=3600, validation_alias="S3_PRESIGNED_URL_EXPIRATION")

    @property
    def s3_ready(self) -> bool:
        return bool(self.s3_access_key_id and self.s3_secret_access_key and self.s3_bucket_name)

    @property
    def production(self) -> bool:
        return self.app_env == "production"

    @property
    def traces_sample_rate(self) -> float:
        if self.sentry_traces_sample_rate is not None:
            return self.sentry_traces_sample_rate
        return 0.01 if self.production else 1.0

    @property
    def smtp_ready(self) -> bool:
        return bool(self.smtp_host and self.smtp_from and self.public_base_url)

    @property
    def app_config(self) -> AppConfig:
        return AppConfig(
            production=self.production,
            smtp_ready=self.smtp_ready,
        )

    @model_validator(mode="after")
    def validate_production(self) -> "Settings":
        if self.production and (
            not self.session_secret
            or len(self.session_secret) < 32
            or not self.database_url.startswith("postgresql")
        ):
            raise ValueError(
                "Production requires SESSION_SECRET (32+ chars) and PostgreSQL DATABASE_URL"
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
