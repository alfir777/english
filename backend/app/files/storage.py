"""S3-compatible private object operations. Importers can use the same adapter."""

import boto3
from botocore.config import Config

from app.core.config import Settings
from app.core.errors import Unavailable


class ObjectStorage:
    def __init__(self, settings: Settings, client=None):
        if not settings.s3_bucket_name:
            raise Unavailable("file_storage_unavailable")
        self.bucket = settings.s3_bucket_name
        self.expiration = settings.s3_presigned_url_expiration
        self.client = client or boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url or None,
            aws_access_key_id=settings.s3_access_key_id,
            aws_secret_access_key=settings.s3_secret_access_key,
            region_name=settings.s3_region,
            config=Config(signature_version="s3v4", s3={"addressing_style": settings.s3_addressing_style}),
        )

    def put(self, key: str, source, mime_type: str) -> None:
        source.seek(0)
        self.client.upload_fileobj(source, self.bucket, key, ExtraArgs={"ContentType": mime_type})

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def download(self, key: str, destination) -> None:
        self.client.download_fileobj(self.bucket, key, destination)

    def url(self, key: str, name: str, *, download: bool = False) -> str:
        # RFC 5987 filename works for Unicode names and keeps the response private.
        from urllib.parse import quote

        disposition = "attachment" if download else "inline"
        return self.client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self.bucket,
                "Key": key,
                "ResponseContentDisposition": f"{disposition}; filename*=UTF-8''{quote(name)}",
            },
            ExpiresIn=self.expiration,
        )
