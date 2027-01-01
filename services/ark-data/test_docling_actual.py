"""Docling Office thật, không tải model; OCR contract riêng ở test_service.py."""
import os
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
os.environ['OMP_NUM_THREADS'] = '2'
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from docx import Document
from pptx import Presentation
from openpyxl import Workbook
from fastapi.testclient import TestClient
import app
import worker

class ActualDoclingTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
    def tearDown(self):
        self.tmp.cleanup()
    def docx(self):
        doc=Document();doc.add_heading('Bado Retail',0);doc.add_paragraph('Quản lý sản phẩm bằng tiếng Việt.')
        table=doc.add_table(rows=2,cols=2)
        for row,items in zip(table.rows,[['Sản phẩm','Giá'],['Bàn phím','350000']]):
            for cell,text in zip(row.cells,items):cell.text=text
        path=self.root/'fixture.docx';doc.save(path);return path
    def test_docx(self):
        result=worker.document(self.docx(),{})
        self.assertEqual(result['status'],'success')
        for text in ['Bado Retail','Quản lý sản phẩm','Bàn phím','350000']:self.assertIn(text,result['markdown'])
    def test_pptx(self):
        deck=Presentation();slide=deck.slides.add_slide(deck.slide_layouts[1]);slide.shapes.title.text='Bado Retail';slide.placeholders[1].text='Quản lý tồn kho và doanh thu'
        path=self.root/'fixture.pptx';deck.save(path);result=worker.document(path,{})
        self.assertIn('Bado Retail',result['markdown']);self.assertIn('Quản lý tồn kho',result['markdown'])
    def test_xlsx(self):
        book=Workbook();sheet=book.active;sheet.append(['Mã','Giá']);sheet.append(['SP001',123]);path=self.root/'fixture.xlsx';book.save(path)
        result=worker.document(path,{});self.assertIn('SP001',result['markdown']);self.assertIn('123',result['markdown'])
    def test_pdf_no_model_download(self):
        path=self.root/'fixture.pdf';path.write_bytes(b'%PDF-1.7\n')
        with patch.dict(os.environ,{'ARK74_DOCLING_MODELS':str(self.root/'no-models')}):
            with self.assertRaisesRegex(ValueError,'model cache'):worker.document(path,{})
    def test_api_docx(self):
        token='fixture-only-not-real-secret-00000000'
        with patch.dict(os.environ,{'ARK74_DATA_SERVICE_TOKEN':token}):
            with TestClient(app.app) as client:
                response=client.post('/v1/document',headers={'authorization':'Bearer '+token},files={'file':('fixture.docx',self.docx().read_bytes())})
        self.assertEqual(response.status_code,200,response.text);self.assertIn('Bado Retail',response.json()['markdown'])
if __name__=='__main__':unittest.main(verbosity=2)
