"""Chuyển đổi cục bộ bằng Polars/Docling. Không nhận URL, SQL, code hay lệnh từ client."""
import json
import math
import os
import sys
import shutil
import subprocess
import zipfile
from pathlib import Path

MAX_ROWS = 100000
MAX_COLS = 150
PREVIEW_ROWS = 1000
MAX_TEXT = 1000000


def validate_office(path):
    # DOCX/PPTX/XLSX là ZIP: kiểm tra kích thước giải nén trước khi giao cho parser.
    with zipfile.ZipFile(path) as archive:
        entries = archive.infolist()
        if len(entries) > 10000 or sum(item.file_size for item in entries) > 100 * 1024 * 1024:
            raise ValueError("File Office vượt giới hạn 100 MB sau giải nén.")
        if any(item.file_size > 30 * 1024 * 1024 for item in entries):
            raise ValueError("Một thành phần Office vượt 30 MB.")
        if any(item.flag_bits & 1 for item in entries):
            raise ValueError("File Office có mật khẩu chưa được hỗ trợ.")


def json_value(value):
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    if isinstance(value, (list, tuple)):
        return [json_value(item) for item in value]
    if isinstance(value, dict):
        return {str(key): json_value(item) for key, item in value.items()}
    return str(value)


def text_value(value):
    clean = json_value(value)
    if clean is None:
        return ""
    if isinstance(clean, (dict, list)):
        return json.dumps(clean, ensure_ascii=False)
    return str(clean)


def analyze(path, options):
    import polars as pl
    ext = path.suffix.lower()
    if ext in (".csv", ".tsv"):
        sep = "\t" if ext == ".tsv" else options.get("separator") or ","
        if sep == "tab":
            sep = "\t"
        if sep not in (",", ";", "\t"):
            raise ValueError("Dấu phân cách không hợp lệ.")
        frame = pl.read_csv(path, separator=sep, n_rows=MAX_ROWS + 1, infer_schema_length=1000,
                            try_parse_dates=False, raise_if_empty=True)
    elif ext in (".jsonl", ".ndjson"):
        frame = pl.read_ndjson(path, n_rows=MAX_ROWS + 1)
    elif ext == ".json":
        frame = pl.read_json(path)
    elif ext == ".parquet":
        frame = pl.read_parquet(path, n_rows=MAX_ROWS + 1)
    else:
        raise ValueError("Định dạng dữ liệu chưa hỗ trợ.")
    if frame.height > MAX_ROWS or frame.width > MAX_COLS or not frame.width:
        raise ValueError("Giới hạn service: 100.000 dòng và 150 cột.")
    columns = []
    for name, dtype in frame.schema.items():
        series = frame.get_column(name)
        item = {"name": name, "dtype": str(dtype), "count": frame.height - series.null_count(),
                "missing": series.null_count(), "numeric": dtype.is_numeric()}
        if dtype.is_numeric():
            clean = series.cast(pl.Float64).filter(series.cast(pl.Float64).is_finite())
            item.update({"sum": json_value(clean.sum()), "mean": json_value(clean.mean()),
                         "min": json_value(clean.min()), "max": json_value(clean.max()),
                         "median": json_value(clean.median()), "std": json_value(clean.std())})
        columns.append(item)
    group, value = options.get("group_by", ""), options.get("value_column", "")
    aggregate = options.get("aggregate") or "count"
    if aggregate not in ("count", "sum", "mean", "min", "max"):
        raise ValueError("Phép gộp không hợp lệ.")
    result = frame
    if group:
        if group not in frame.columns:
            raise ValueError("Cột nhóm không tồn tại.")
        alias = "so_dong" if aggregate == "count" else aggregate + "_" + value
        if alias == group:
            alias = "ket_qua_" + alias
        if aggregate == "count":
            expression = pl.len().alias(alias)
        else:
            if value not in frame.columns or not frame.schema[value].is_numeric():
                raise ValueError("Chọn cột số hợp lệ để gộp.")
            expression = getattr(pl.col(value), aggregate)().alias(alias)
        result = frame.group_by(group, maintain_order=True).agg(expression)
    preview = result.head(PREVIEW_ROWS)
    rows = [[text_value(item) for item in row] for row in preview.iter_rows()]
    # Trả preview + thống kê toàn bộ; không giả preview là toàn bộ dữ liệu.
    return {"engine": "Polars", "version": pl.__version__, "sourceRows": frame.height,
            "sourceColumns": frame.width, "columns": columns, "resultRows": result.height,
            "previewRows": preview.height, "truncated": result.height > preview.height,
            "groupBy": group, "aggregate": aggregate if group else None,
            "dataset": {"headers": result.columns, "rows": rows}}


def document(path, settings):
    suffix = path.suffix.lower()
    image = suffix in (".png", ".jpg", ".jpeg", ".tif", ".tiff")
    requested = settings.get("ocr", "false") or "false"
    if requested not in ("true", "false"):
        raise ValueError("Tùy chọn OCR không hợp lệ.")
    ocr = requested == "true"
    if image:
        from PIL import Image
        with Image.open(path) as picture:
            if picture.width * picture.height > 16000000 or getattr(picture, "n_frames", 1) != 1:
                raise ValueError("Ảnh tối đa 16 triệu pixel, một khung; TIFF nhiều trang cần chuyển sang PDF.")
            picture.verify()
        if not ocr:
            raise ValueError("Để trích chữ từ ảnh, hãy bật OCR tiếng Việt/Anh.")
    elif suffix != ".pdf":
        validate_office(path)
        if ocr:
            raise ValueError("OCR chỉ dùng cho PDF hoặc ảnh; file Office dùng parser trực tiếp.")
    if ocr:
        if not shutil.which("tesseract"):
            raise ValueError("Service chưa cài Tesseract CLI với ngôn ngữ eng và vie.")
        languages = subprocess.run(["tesseract", "--list-langs"], capture_output=True, text=True, timeout=5, check=False)
        if not {"eng", "vie"}.issubset(set(languages.stdout.splitlines())):
            raise ValueError("Tesseract thiếu eng hoặc vie; Admin cần cài tesseract-ocr-eng và tesseract-ocr-vie.")
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import PdfPipelineOptions, TesseractCliOcrOptions
    from docling.document_converter import DocumentConverter, PdfFormatOption, ImageFormatOption
    options = PdfPipelineOptions()
    options.do_ocr = ocr
    if ocr:
        options.ocr_options = TesseractCliOcrOptions(lang=["eng", "vie"], force_full_page_ocr=True)
    options.do_table_structure = True
    options.document_timeout = 80
    options.enable_remote_services = False
    options.allow_external_plugins = False
    if suffix == ".pdf" or image:
        cache = Path(os.environ.get("ARK74_DOCLING_MODELS", "/models"))
        if not cache.is_dir() or not any(cache.iterdir()):
            raise ValueError("PDF/ảnh cần model cache Docling. Admin chạy docker compose --profile setup run --rm models trước.")
        options.artifacts_path = cache
    converter = DocumentConverter(allowed_formats=[InputFormat.PDF, InputFormat.DOCX, InputFormat.PPTX, InputFormat.XLSX, InputFormat.IMAGE],
                                  format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options),
                                                  InputFormat.IMAGE: ImageFormatOption(pipeline_options=options)})
    result = converter.convert(path, max_num_pages=50, max_file_size=20 * 1024 * 1024, raises_on_error=False)
    status = str(getattr(result.status, "value", result.status))
    if status not in ("success", "partial_success"):
        raise ValueError("Docling không chuyển đổi được file; kiểm tra định dạng/mật khẩu/model cache.")
    markdown = result.document.export_to_markdown()
    if not markdown.strip():
        raise ValueError("Không trích được chữ. Thử bật OCR cho PDF scan/ảnh hoặc kiểm tra chất lượng trang.")
    if len(markdown) > MAX_TEXT:
        raise ValueError("Văn bản vượt 1 triệu ký tự; hãy tách tài liệu.")
    return {"engine": "Docling", "markdown": markdown, "characters": len(markdown),
            "pages": len(getattr(result, "pages", [])), "status": status, "ocr": ocr, "ocrEngine": "tesseract-cli" if ocr else None,
            "warnings": (["Chuyển đổi một phần; kiểm tra tài liệu trước khi lập chỉ mục."] if status == "partial_success" else [])}


def main():
    action, source, output, settings = sys.argv[1:]
    try:
        if action not in ("analyze", "document"):
            raise ValueError("Action không hợp lệ.")
        result = {"analyze": analyze, "document": document}[action](Path(source), json.loads(Path(settings).read_text()))
        body = json.dumps(result, ensure_ascii=False, allow_nan=False)
        if len(body.encode()) > 4 * 1024 * 1024:
            raise ValueError("Kết quả vượt 4 MB; giảm kích thước file/cột.")
        Path(output).write_text(body, encoding="utf-8")
    except Exception as error:
        # Không trả traceback, đường dẫn máy chủ hoặc nội dung log của thư viện ra client.
        message = str(error)[:350] if type(error) is ValueError else "Không đọc được file hoặc thiếu phụ thuộc/model của engine."
        Path(output).write_text(json.dumps({"error": message, "status": 422}, ensure_ascii=False), encoding="utf-8")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
