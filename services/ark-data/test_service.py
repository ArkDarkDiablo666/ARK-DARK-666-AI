"""Polars + HTTP API thật với fixture; Docling adapter mock tách biệt, không tải model/AI."""
import importlib.util
import io
import json
import os
import tempfile
import types
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
import polars as pl
import app
import worker

TOKEN = "fixture-only-not-a-production-token-0000"
HEADERS = {"authorization": "Bearer " + TOKEN}


class PolarsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def fixture(self, name, body):
        path = self.root / name
        path.write_text(body, encoding="utf-8")
        return path

    def test_csv_group_and_statistics(self):
        path = self.fixture("data.csv", 'nhom,gia\nA,10\nA,20\nB,5\n')
        result = worker.analyze(path, {"group_by": "nhom", "value_column": "gia", "aggregate": "sum"})
        self.assertEqual(result["sourceRows"], 3)
        self.assertEqual(result["dataset"]["rows"], [["A", "30"], ["B", "5"]])
        self.assertEqual(result["columns"][1]["sum"], 35)

    def test_json_jsonl_parquet(self):
        for name, body in [("data.json", '[{"x":1},{"x":2}]'), ("data.jsonl", '{"x":1}\n{"x":2}')]:
            self.assertEqual(worker.analyze(self.fixture(name, body), {})["sourceRows"], 2)
        path = self.root / "data.parquet"
        pl.DataFrame({"x": [1, 2]}).write_parquet(path)
        self.assertEqual(worker.analyze(path, {})["columns"][0]["sum"], 3)

    def test_preview_is_explicit_and_full_stats(self):
        path = self.fixture("data.csv", 'x\n' + '\n'.join(str(i) for i in range(1100)))
        result = worker.analyze(path, {})
        self.assertEqual(result["previewRows"], 1000)
        self.assertEqual(result["sourceRows"], 1100)
        self.assertTrue(result["truncated"])
        self.assertEqual(result["columns"][0]["sum"], sum(range(1100)))

    def test_invalid_group_and_separator(self):
        path = self.fixture("data.csv", 'x,y\na,3')
        with self.assertRaises(ValueError):
            worker.analyze(path, {"group_by": "missing"})
        with self.assertRaises(ValueError):
            worker.analyze(path, {"separator": "|"})
        with self.assertRaises(ValueError):
            worker.analyze(path, {"group_by": "y", "value_column": "x", "aggregate": "sum"})

    def test_row_limit(self):
        path = self.fixture("data.csv", 'x\n' + '1\n' * 100001)
        with self.assertRaises(ValueError):
            worker.analyze(path, {})

    def test_office_zip_limit(self):
        path = self.root / 'large.docx'
        with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as archive:
            archive.writestr('word/document.xml', b'a' * (31 * 1024 * 1024))
        with self.assertRaises(ValueError):
            worker.validate_office(path)

    def test_docling_adapter_mock_limits_and_partial(self):
        path = self.root / 'fixture.docx'
        with zipfile.ZipFile(path, 'w') as archive:
            archive.writestr('word/document.xml', '<document/>')
        captured = {}
        class Options:
            pass
        class Converter:
            def __init__(self, **kw): captured.update(kw)
            def convert(self, source, **kw):
                captured.update(kw)
                return types.SimpleNamespace(status=types.SimpleNamespace(value='partial_success'), pages=[1],
                    document=types.SimpleNamespace(export_to_markdown=lambda: '# Kiểm thử\nNội dung'))
        formats = types.SimpleNamespace(**{x: x for x in ('PDF', 'DOCX', 'PPTX', 'XLSX', 'IMAGE')})
        modules = {
            'docling': types.ModuleType('docling'), 'docling.datamodel': types.ModuleType('docling.datamodel'),
            'docling.datamodel.base_models': types.SimpleNamespace(InputFormat=formats),
            'docling.datamodel.pipeline_options': types.SimpleNamespace(PdfPipelineOptions=Options, TesseractCliOcrOptions=lambda **kw: kw),
            'docling.document_converter': types.SimpleNamespace(DocumentConverter=Converter, PdfFormatOption=lambda **kw: kw, ImageFormatOption=lambda **kw: kw)}
        with patch.dict('sys.modules', modules):
            result = worker.document(path, {})
        self.assertEqual(captured['max_num_pages'], 50)
        self.assertEqual(captured['max_file_size'], 20 * 1024 * 1024)
        self.assertFalse(captured['format_options']['PDF']['pipeline_options'].do_ocr)
        self.assertFalse(captured['format_options']['PDF']['pipeline_options'].enable_remote_services)
        self.assertEqual(result['markdown'], '# Kiểm thử\nNội dung')
        self.assertTrue(result['warnings'])
        pdf = self.root / 'scan.pdf'
        pdf.write_bytes(b'%PDF-1.7\n')
        cache = self.root / 'models'
        cache.mkdir()
        (cache / 'placeholder').write_text('fixture')
        with patch.dict('sys.modules', modules), patch.dict(os.environ, {'ARK74_DOCLING_MODELS': str(cache)}), \
             patch.object(worker.shutil, 'which', return_value='/fixture/tesseract'), \
             patch.object(worker.subprocess, 'run', return_value=types.SimpleNamespace(stdout='eng\nvie\n')):
            ocr_result = worker.document(pdf, {'ocr': 'true'})
        opts = captured['format_options']['PDF']['pipeline_options']
        self.assertTrue(opts.do_ocr)
        self.assertEqual(opts.ocr_options['lang'], ['eng', 'vie'])
        self.assertTrue(opts.ocr_options['force_full_page_ocr'])
        self.assertTrue(ocr_result['ocr'])
        self.assertEqual(ocr_result['ocrEngine'], 'tesseract-cli')

    def test_image_needs_ocr_and_pixel_bounds(self):
        from PIL import Image
        path = self.root / 'scan.png'
        Image.new('RGB', (16, 9), 'white').save(path)
        with self.assertRaisesRegex(ValueError, 'bật OCR'):
            worker.document(path, {})
        huge=self.root/'huge.png'
        Image.new('L',(4001,4000)).save(huge)
        with self.assertRaisesRegex(ValueError,'16 triệu'):
            worker.document(huge,{'ocr':'true'})
        with patch.object(worker.shutil, 'which', return_value=None):
            with self.assertRaisesRegex(ValueError, 'Tesseract'):
                worker.document(path, {'ocr': 'true'})


class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {'ARK74_DATA_SERVICE_TOKEN': TOKEN})
        self.env.start()
        self.client = TestClient(app.app)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        self.env.stop()

    def test_auth_health_and_no_secret(self):
        self.assertEqual(self.client.get('/health').status_code, 401)
        result = self.client.get('/health', headers=HEADERS)
        self.assertEqual(result.status_code, 200)
        self.assertTrue(result.json()['polars'])
        self.assertNotIn(TOKEN, result.text)
        with patch.dict(os.environ, {'ARK74_DATA_SERVICE_TOKEN': ''}):
            self.assertEqual(self.client.get('/health', headers=HEADERS).status_code, 503)

    def test_api_runs_real_polars_subprocess(self):
        result = self.client.post('/v1/analyze', headers=HEADERS,
            files={'file': ('data.csv', b'nhom,gia\nA,2\nA,3\nB,7\n', 'text/csv')},
            data={'group_by': 'nhom', 'value_column': 'gia', 'aggregate': 'sum'})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()['dataset']['rows'], [['A', '5'], ['B', '7']])

    def test_unsupported_empty_invalid_input(self):
        for name, content in [('unsafe.sh', b'echo hi'), ('empty.csv', b'')]:
            result = self.client.post('/v1/analyze', headers=HEADERS, files={'file': (name, content)})
            self.assertIn(result.status_code, (400, 413))
        self.assertEqual(self.client.post('/v1/analyze', headers=HEADERS, json={'url': 'https://example.invalid'}).status_code, 400)
        result = self.client.post('/v1/analyze', headers=HEADERS, files={'file': ('bad.csv', b'x\n"unclosed')})
        self.assertEqual(result.status_code, 422)
        self.assertNotIn('Traceback', result.text)

    def test_docling_unavailable_is_truthful(self):
        with patch.object(app.importlib.util, 'find_spec', return_value=None):
            response = self.client.post('/v1/document', headers=HEADERS, files={'file': ('test.pdf', b'%PDF-1.7\n')})
        self.assertEqual(response.status_code, 503)
        self.assertIn('docling', response.json()['error'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
