"""API stateless: file do user chọn, tệp tạm theo request, xử lý bằng process có timeout."""
import asyncio
import importlib.metadata
import importlib.util
import json
import os
import secrets
import signal
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.datastructures import UploadFile

MAX_FILE = 20 * 1024 * 1024
MAX_RESPONSE = 4 * 1024 * 1024
TIMEOUT = 90
SLOTS = asyncio.Semaphore(2)
app = FastAPI(title="ARK Data V74", docs_url=None, redoc_url=None, openapi_url=None)


class ServiceError(Exception):
    def __init__(self, message, status=400):
        self.message, self.status = message, status


@app.exception_handler(ServiceError)
async def service_error(_request, error):
    return JSONResponse({"error": error.message}, status_code=error.status,
                        headers={"Cache-Control": "no-store"})


def authenticate(request):
    token = os.environ.get("ARK74_DATA_SERVICE_TOKEN", "")
    if len(token) < 32:
        raise ServiceError("Service chưa được cấu hình token bảo vệ.", 503)
    supplied = request.headers.get("authorization", "")
    if not secrets.compare_digest(supplied.encode(), ("Bearer " + token).encode()):
        raise ServiceError("Không có quyền truy cập service.", 401)


def package_version(name):
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return None


@app.get("/health")
async def health(request: Request):
    authenticate(request)
    versions = {name: package_version(name) for name in ("polars", "docling")}
    models = Path(os.environ.get("ARK74_DOCLING_MODELS", "/models"))
    cache_present = models.is_dir() and any(models.iterdir())
    ocr_languages = []
    if shutil.which("tesseract"):
        try:
            langs = subprocess.run(["tesseract", "--list-langs"], capture_output=True, text=True, timeout=5, check=False)
            ocr_languages = [line.strip() for line in langs.stdout.splitlines() if line.strip() in ("eng", "vie")]
        except (OSError, subprocess.TimeoutExpired):
            pass
    return {"ocr": all(lang in ocr_languages for lang in ("eng", "vie")), "ocrLanguages": ocr_languages,
            "polars": versions["polars"] is not None, "docling": versions["docling"] is not None,
            "versions": versions, "modelCachePresent": cache_present,
            "pdfNote": "PDF/ảnh cần model cache đầy đủ; OCR bật riêng bằng Tesseract CLI eng/vie.",
            "maxBytes": MAX_FILE, "maxRows": 100000, "maxPages": 50,
            "timeoutSeconds": TIMEOUT, "storage": "request-temporary"}


async def read_upload(request):
    authenticate(request)
    if not request.headers.get("content-type", "").startswith("multipart/form-data;"):
        raise ServiceError("Cần gửi multipart/form-data chứa một file.")
    chunks, size = [], 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_FILE + 65536:
            raise ServiceError("Tối đa 20 MB/file.", 413)
        chunks.append(chunk)
    raw = b"".join(chunks)
    delivered = False

    async def receive():
        nonlocal delivered
        if delivered:
            return {"type": "http.request", "body": b"", "more_body": False}
        delivered = True
        return {"type": "http.request", "body": raw, "more_body": False}

    parsed = Request(request.scope, receive)
    try:
        async with parsed.form(max_files=1, max_fields=6, max_part_size=MAX_FILE) as form:
            upload = form.get("file")
            if not isinstance(upload, UploadFile):
                raise ServiceError("Chọn một file dữ liệu.")
            content = await upload.read(MAX_FILE + 1)
            if not content or len(content) > MAX_FILE:
                raise ServiceError("Cần file không rỗng, tối đa 20 MB.", 413)
            suffix = Path(str(upload.filename).replace("\\", "/")).suffix.lower()
            options = {}
            for name in ("group_by", "value_column", "aggregate", "separator", "ocr"):
                value = form.get(name, "")
                if not isinstance(value, str) or len(value) > 160:
                    raise ServiceError("Tùy chọn phân tích không hợp lệ.")
                options[name] = value
            return suffix, content, options
    except ServiceError:
        raise
    except Exception:
        raise ServiceError("Form upload không hợp lệ.") from None


async def stop_process(proc):
    if proc.returncode is not None:
        return
    try:
        # Tesseract là process con: dừng cả nhóm để OCR không chạy mồ côi sau timeout.
        if os.name == "posix":
            os.killpg(proc.pid, signal.SIGKILL)
        else:
            proc.kill()
    except ProcessLookupError:
        pass
    await proc.wait()


async def process_file(action, suffix, content, options):
    allowed = {"analyze": {".csv", ".tsv", ".json", ".jsonl", ".ndjson", ".parquet"},
               "document": {".pdf", ".docx", ".pptx", ".xlsx", ".png", ".jpg", ".jpeg", ".tif", ".tiff"}}
    if suffix not in allowed[action]:
        raise ServiceError("Định dạng file chưa hỗ trợ.")
    package = "polars" if action == "analyze" else "docling"
    if importlib.util.find_spec(package) is None:
        raise ServiceError(f"Chưa cài {package} trong service.", 503)
    proc = None
    try:
        with tempfile.TemporaryDirectory(prefix="ark-data-") as work:
            root = Path(work)
            source, output, settings = root / ("input" + suffix), root / "result.json", root / "options.json"
            source.write_bytes(content)
            settings.write_text(json.dumps(options), encoding="utf-8")
            env = {key: value for key, value in os.environ.items() if key != "ARK74_DATA_SERVICE_TOKEN"}
            proc = await asyncio.create_subprocess_exec(
                sys.executable, str(Path(__file__).with_name("worker.py")), action,
                str(source), str(output), str(settings),
                stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL, env=env, start_new_session=(os.name == "posix"))
            try:
                await asyncio.wait_for(proc.wait(), timeout=TIMEOUT)
            except (TimeoutError, asyncio.CancelledError):
                await stop_process(proc)
                raise ServiceError("Hết thời gian xử lý; hãy giảm số trang/dòng.", 504) from None
            if not output.is_file() or output.stat().st_size > MAX_RESPONSE:
                raise ServiceError("Không tạo được kết quả trong giới hạn 4 MB.", 422)
            result = json.loads(output.read_text(encoding="utf-8"))
            if proc.returncode != 0 or "error" in result:
                raise ServiceError(str(result.get("error", "Không xử lý được file."))[:400], int(result.get("status", 422)))
            return result
    finally:
        if proc is not None:
            await stop_process(proc)


async def execute_request(request, action):
    authenticate(request)
    # Giới hạn cả upload và xử lý; không giữ nhiều file 20 MB trong RAM trước hàng đợi.
    try:
        await asyncio.wait_for(SLOTS.acquire(), timeout=0.01)
    except TimeoutError:
        raise ServiceError("Service đang xử lý đủ hai file. Hãy thử lại sau.", 429) from None
    try:
        suffix, content, options = await read_upload(request)
        return await process_file(action, suffix, content, options)
    finally:
        SLOTS.release()


@app.post("/v1/analyze")
async def analyze(request: Request):
    return await execute_request(request, "analyze")


@app.post("/v1/document")
async def document(request: Request):
    return await execute_request(request, "document")
