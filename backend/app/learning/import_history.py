"""Import audit records, committed after the material transaction has ended."""

from pathlib import PurePath

from sqlalchemy import func, select

from app.core.errors import NotFound
from app.core.time import as_utc

from .models import MaterialImportOperation


def operation_data(item):
    return {
        "id": item.id, "created_at": as_utc(item.created_at).isoformat(),
        "administrator_id": item.administrator_id, "administrator_name": item.administrator_name,
        "source_filename": item.source_filename, "format": item.format, "status": item.status,
        "created_count": item.created_count, "updated_count": item.updated_count,
        "skipped_count": item.skipped_count, "error_count": item.error_count,
        "report": item.report,
    }


def save_operation(repo, actor, filename, format, result=None, preview=None, error=None):
    # The caller must end the material transaction first. In particular, a failed
    # import must be rolled back before this independent commit.
    issues = getattr(error, "errors", []) if error else []
    report = {"preview": preview, "result": result, "errors": issues,
              "failure": str(error) if error else None}
    item = MaterialImportOperation(
        administrator_id=actor.id, administrator_name=actor.name,
        source_filename=PurePath((filename or "materials.json").replace("\\", "/")).name[:255],
        format=format, status="failed" if error else "success",
        created_count=len(result["created_ids"]) if result else 0,
        updated_count=len(result["updated_ids"]) if result else 0,
        skipped_count=result["skipped"] if result else 0,
        error_count=max(len(issues), (preview or {}).get("counts", {}).get("error", 0),
                        len((preview or {}).get("archive_errors", [])), 1) if error else 0,
        report=report,
    )
    repo.db.add(item)
    repo.commit()
    return operation_data(item)


def list_operations(repo, *, offset=0, limit=50):
    total = repo.db.scalar(select(func.count()).select_from(MaterialImportOperation)) or 0
    items = repo.db.scalars(select(MaterialImportOperation).order_by(
        MaterialImportOperation.created_at.desc(), MaterialImportOperation.id.desc(),
    ).offset(offset).limit(limit)).all()
    return {"items": [operation_data(item) for item in items], "total": total}


def get_operation(repo, operation_id):
    item = repo.db.get(MaterialImportOperation, operation_id)
    if item is None:
        raise NotFound("import_operation_not_found")
    return operation_data(item)
