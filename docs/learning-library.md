# Learning library content format

Library metadata and typed content are attached to the existing `lessons` and `exercises` records. `material_uid` is the stable, unique import identity. Existing lesson, assignment, exercise, attempt, and homework IDs are preserved by migration `0011_learning_library`.

## JSON import

An administrator can upload one material as a JSON object, or several in a package:

```json
{
  "materials": [
    { "content_schema_version": 1, "material_uid": "a0-grammar-1", "level": "A0", "category": "grammar", "topic": "Basics", "title": "Alphabet", "content_blocks": [{ "type": "explanation", "heading": "Letters", "text": "The English alphabet has 26 letters." }] },
    { "content_schema_version": 2, "material_uid": "a0-reading-1", "level": "A0", "category": "reading", "topic": "Basics", "title": "First words", "content_blocks": [{ "type": "reading", "title": "Words", "text": "Hello!" }] }
  ]
}
```

The package may also be a top-level JSON array. Each entry follows the existing [v1](learning-material-v1.schema.json) or [v2](learning-material-v2.schema.json) schema. The complete [v1 example](learning-material-v1.example.json) can be imported directly. For JSON-only import, replace the [v2 example](learning-material-v2.example.json) `import_path` references with accessible `file_id` values. Import supports levels A0–C2 and all six categories.

`POST /api/v1/admin/library/import/preview` accepts `{ "csrf": "…", "data": <material-or-package> }` and returns per-material `new`, `duplicate`, `conflict`, or `error` statuses, counts, and errors with field paths. It does not write to the database. `POST /api/v1/admin/library/import` accepts the same body and imports all new materials atomically as drafts. Identical duplicates are skipped. Conflicts stop the import unless the administrator explicitly sends `"overwrite_conflicts": true`; a system material with learner activity cannot be replaced. A repeated UID with different content inside one package is always an error. Both endpoints require an administrator session and CSRF token. The database uniqueness constraint on `material_uid` protects against concurrent duplicate creation.

The current JSON Schema is [`learning-material-v2.schema.json`](learning-material-v2.schema.json), with a [v2 example](learning-material-v2.example.json); [`learning-material-v1.schema.json`](learning-material-v1.schema.json) remains available for existing materials. [`learning-material-v1.example.json`](learning-material-v1.example.json) demonstrates the original blocks. The backend Pydantic definitions in `backend/app/learning/content_schema.py` validate editor-authored blocks and provide the new schema for future importers. Increment `content_schema_version` and publish a new schema file when changing the format; do not reinterpret existing block payloads in place.

## ZIP import

Put `materials.json` at the archive root. It contains one v2 material object, an array of materials, or `{ "materials": [ ... ] }` exactly as in JSON import. Put media at the relative paths referenced by `content_blocks[].import_path`. For example:

```text
materials.json
audio/dialogue.mp3
images/illustration.webp
worksheets/exercise.pdf
```

An image block may contain `{ "type": "image", "import_path": "images/illustration.webp", "alt": "Illustration" }`. Multiple blocks and materials may reference the same path. Paths are case sensitive, use `/`, and must stay inside the archive. Absolute paths, `.` and `..` segments, backslashes, symlinks, encrypted entries and duplicate names are rejected. The manifest is UTF-8 JSON. Supported media extensions are MP3, WAV, OGG, M4A, JPEG, PNG, WebP, PDF, DOCX, PPTX and XLSX. Actual content must match the extension and block type; worksheets require PDF. Audio is limited to 50 MiB per file, other media to 25 MiB. The ZIP is limited to 100 MiB compressed, 250 MiB uncompressed, 250 entries and a 10 MiB manifest. Very high compression ratios are rejected.

The existing import dialog accepts JSON and ZIP. ZIP preview and import use multipart form fields `file` and `csrf`; import also accepts `overwrite_conflicts=true`. The endpoints are `POST /api/v1/admin/library/import/zip/preview` and `POST /api/v1/admin/library/import/zip`. Preview reports material statuses, media counts and size, reused files, missing files, unsupported files and unused files. It writes neither database records nor S3 objects. Import resolves `import_path` to `file_id`, creates `stored_files` metadata and `material_files` links, and saves new materials as drafts. SHA-256 identifies identical system files for reuse, including files shared by several materials in one package. Replacing a material does not delete media used by other materials or assignments. If import fails, database writes roll back and objects created by that import are removed.

## External file storage

Configure an existing **private** S3-compatible bucket with `S3_ENDPOINT_URL`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`, `S3_REGION`, `S3_ADDRESSING_STYLE` (`path`, `virtual`, or `auto`) and `S3_PRESIGNED_URL_EXPIRATION` (30–3600 seconds). See `.env.example`. Leave `S3_ENDPOINT_URL` blank for AWS S3. The endpoint used to sign URLs must also be reachable by the user's browser. The application does not deploy an object store. The service account needs `PutObject`, `GetObject` and `DeleteObject` on the bucket. Do not enable anonymous object reads. Browser preview of images, audio and PDFs requires bucket CORS to allow `GET` from the application's origin; PDF.js also needs `HEAD` and range requests. Configure CORS on the bucket for the production origin, not `*`.

Files are uploaded through `/api/v1/files` (multipart form with `file` and `csrf`). The server checks the actual signature and, for Office documents, the ZIP structure; images and audio streams are parsed. Audio is limited to 50 MiB, other files to 25 MiB. Metadata lives in `stored_files`; content lives only in S3. Material blocks reference a UUID, never a public object URL. The link endpoint checks the current user's rights before issuing a short-lived signed URL. The `material_files` table tracks references, including copied materials, so a file in use cannot be deleted. An unused upload can be removed via `DELETE /api/v1/files/{id}?csrf=…`. Deletion marks the metadata as pending before touching S3; a failed S3 deletion can be retried through the same endpoint. A failed S3 upload does not create a database record. A failed database write removes the uploaded object.

The editor supports `audio`, `image`, `worksheet` (PDF) and `attachment` blocks. Audio blocks can include a transcript, vocabulary and teacher notes. Set `transcript_visibility` to `after_completion` to hide the transcript from the learner API until every exercise in that lesson has an attempt. Materials without exercises never release a delayed transcript automatically.

Categories are `grammar`, `vocabulary`, `listening`, `reading`, `speaking`, and `writing`; supported material levels are `A0` through `C2`. Materials are system-owned when `owner_id` is null, otherwise they belong to that teacher. Students see published system materials and published personal materials assigned by their owning teacher. Teachers can copy a published system material; the copy receives a new UID and new exercise IDs, leaving the source and existing learner history untouched.

Interactive `choice` blocks are projected onto the existing `ExerciseModel` and answer-checking path; their answers and explanations stay private in learner responses. Other practice prompt blocks remain typed content; the current exercise engine continues to grade the existing choice/text exercise records. `media` blocks hold external links; local files use typed audio, image, worksheet and attachment blocks.

## Import history and export

Every confirmed import attempt records its time, administrator, original filename, format, status, counts and a structured report. Preview requests do not create history. Failed attempts are recorded after the material transaction rolls back, so the history remains available. The source JSON and ZIP files are not stored. Administrators can inspect the compact **Import history** table in the library or use `GET /api/v1/admin/library/import/history?offset=0&limit=50` and `GET /api/v1/admin/library/import/history/{id}`. History requires an administrator session.

Select one or more system materials in the administrative library, then choose **Export JSON** or **Export ZIP** from the menu. Individual materials have the same commands in their row menu. The backend endpoint is `POST /api/v1/admin/library/export` with `{ "csrf": "…", "material_ids": [1, 2], "format": "json" }` (or `"zip"`). It checks administrator rights and returns a downloadable `materials.json` or `materials.zip`. JSON export accepts materials without local file blocks. Use ZIP for materials with audio, images, worksheets or attachments. ZIP contains `materials.json` and the referenced files under `media/`. Its manifest replaces `file_id` with a relative `import_path`; neither export includes database IDs, S3 keys, signed URLs, secrets or storage metadata. Both preserve `material_uid` and use the current v2 schema. Exports obey the ZIP import size and entry limits.

To verify a round trip, import a package as a draft, export it, preview the exported file, then import it again. The preview should mark identical materials as duplicates and the import should skip them. Existing assignments and learner history remain linked to their original database rows. Overwriting a conflicting system material requires explicit confirmation and is blocked when that material has learner activity.

The [demo JSON package](demo-material-package/materials.json) has one text material. The [demo ZIP package](demo-material-package/media-materials.zip) has one material with audio (WAV), image (PNG), worksheet (PDF) and attachment (DOCX) blocks. Each is minimal and can be uploaded directly from the import dialog. They use different UIDs so both can be imported into the same library, exported and imported again.
