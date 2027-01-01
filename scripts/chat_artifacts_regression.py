"""Kiểm tra file thật do Chat tạo trong Chromium; không gọi nhà cung cấp AI."""
import argparse
import base64
import io
import json
import os
import shutil
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright


def run(root, report):
    checks = []

    def passed(name):
        checks.append(name)
        print('[PASS]', name, flush=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('ARK_CHROMIUM') or shutil.which('chromium'), headless=True, args=['--no-sandbox'])
        page = browser.new_page(viewport={'width':390, 'height':844})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_content('<!doctype html><html><head><meta charset="utf-8"></head><body><main id="out"></main></body></html>')
        page.add_style_tag(content=(root / 'css/chat-artifacts.css').read_text())
        for name in ['ark-file-export-v64.js', 'chat-artifacts.js']:
            page.add_script_tag(content=(root / 'js' / name).read_text())
        page.evaluate('''() => {
          window.fixture = {role:'assistant', text:'# Bado Retail\n\nQuản lý sản phẩm & doanh thu — tiếng Việt.\n\n```js src/app.js\nconsole.log("Bado Retail");\n```', model:'mock-text', artifacts:[]};
          window.fixturePrompt = 'Viết bài marketing và đóng gói thành ZIP, xuất thêm Word .docx';
        }''')
        requests = page.evaluate('''() => [
          'Viết bài marketing và đóng gói thành ZIP',
          'Đóng gói bài viết và ảnh ở trên thành ZIP',
          'Xuất bài trên ra Word .docx',
          'Không cần đóng gói file',
          'Cách nén file ZIP là gì?',
          'Viết bài marketing giới thiệu Bado Retail'
        ].map(x => ARKChatArtifacts.request(x))''')
        assert [r['requested'] for r in requests] == [True, True, True, False, False, False], requests
        assert requests[1]['contextOnly'] and requests[2]['formats'] == ['docx']
        passed('Detect explicit export requests and preserve plain/informational prompts')
        preserved = page.evaluate('''() => {
          const out={role:'assistant',text:'Đã chuẩn bị file.'};
          ARKChatArtifacts.decorate(out,'Đóng gói bài viết và ảnh ở trên thành ZIP',[fixture]);
          return out.packageSource.text===fixture.text && out.exportRequest.formats.includes('zip');
        }''')
        assert preserved
        passed('Export-only followup uses previous content instead of an acknowledgement')
        rejected = page.evaluate('''async () => {
          const texts=['```js ../secret.js\\nx\\n```','```js same.js\\nx\\n```\\n```js same.js\\ny\\n```'];
          const out=[];for(const text of texts){try{await ARKChatArtifacts.build({text},'zip');out.push(false)}catch{out.push(true)}}return out;
        }''')
        assert rejected == [True, True], rejected
        passed('Unsafe and duplicate code paths fail clearly without a corrupt archive')
        fixture_image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='
        # Pillow creates a valid deterministic fixture if the decoder is strict about PNG CRC.
        from PIL import Image
        png = io.BytesIO()
        Image.new('RGB', (16, 9), (42, 110, 220)).save(png, format='PNG')
        fixture_image = base64.b64encode(png.getvalue()).decode()
        page.evaluate('''(png) => {
          window.ARKChatImages={readBlob:async artifact => {
            if(artifact.missing) throw Error('Ảnh không còn dữ liệu');
            return new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:'image/png'});
          }};
          fixture.artifacts=[{kind:'image',name:'anh.png',model:'mock-image'}];
        }''', fixture_image)

        def generated(fmt):
            result = page.evaluate('''async format => {
              const result=await ARKChatArtifacts.build(fixture,format);
              const raw=new Uint8Array(await result.blob.arrayBuffer());let binary='';
              for(let i=0;i<raw.length;i+=8192)binary+=String.fromCharCode(...raw.subarray(i,i+8192));
              return {name:result.name,type:result.blob.type,base64:btoa(binary)};
            }''', fmt)
            return result, base64.b64decode(result['base64'])

        result, raw = generated('zip')
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            assert archive.testzip() is None
            expected = {'noi_dung.md','noi_dung.html','files/src/app.js','images/anh_01.png','manifest.json','README.txt'}
            assert set(archive.namelist()) == expected, archive.namelist()
            assert 'Quản lý sản phẩm' in archive.read('noi_dung.md').decode()
            assert archive.read('files/src/app.js').decode() == 'console.log("Bado Retail");\n'
            assert archive.read('images/anh_01.png') == png.getvalue()
            assert b'images/anh_01.png' in archive.read('noi_dung.html')
            manifest = json.loads(archive.read('manifest.json'))
            assert manifest['images'][0]['model'] == 'mock-image'
            for file in manifest['files']:
                assert len(archive.read(file['name'])) == file['bytes']
        passed('ZIP bytes, UTF-8, CRC, original image, code paths and manifest verified independently')
        result, raw = generated('docx')
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            assert archive.testzip() is None
            for name in archive.namelist():
                if name.endswith(('.xml','.rels')):
                    ElementTree.fromstring(archive.read(name))
            assert archive.read('word/media/image1.png') == png.getvalue()
        from docx import Document
        document = Document(io.BytesIO(raw))
        assert 'Bado Retail' in '\n'.join(p.text for p in document.paragraphs)
        assert len(document.inline_shapes) == 1
        passed('Real DOCX opens in python-docx with Vietnamese text and embedded image')
        result, raw = generated('html')
        assert b'data:image/png;base64,' in raw and b'Content-Security-Policy' in raw
        page.evaluate('''() => {fixture.text='<script>window.pwned=true</script>';fixture.artifacts=[]}''')
        result, raw = generated('html')
        assert b'&lt;script&gt;' in raw and b'<script>window.pwned' not in raw
        passed('Standalone HTML embeds images and escapes executable model output')
        failed = page.evaluate('''async () => {
          try {await ARKChatArtifacts.build({text:'Bài viết',artifacts:[{kind:'image',missing:true}]},'zip');return false}
          catch(error){return error.message.includes('Ảnh không còn dữ liệu')}
        }''')
        assert failed
        passed('Missing image fails packaging instead of silently omitting requested bytes')
        page.evaluate('''() => {
          fixture.text='Nội dung bài viết tiếng Việt';
          ARKChatArtifacts.decorate(fixture,fixturePrompt,[]);
          ARKChatArtifacts.render(document.getElementById('out'),fixture);
        }''')
        page.locator('a[download$=".zip"]').wait_for()
        page.locator('a[download$=".docx"]').wait_for()
        with page.expect_download() as info:
            page.locator('a[download$=".zip"]').click()
        download = info.value
        assert download.failure() is None
        with zipfile.ZipFile(download.path()) as archive:
            assert archive.testzip() is None
            assert 'Nội dung bài viết tiếng Việt' in archive.read('noi_dung.md').decode()
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        assert not errors, errors
        passed('Requested downloads become real clickable files; 390px layout and console are clean')
        browser.close()
    payload = {'scope':'Chromium with local fixtures; no live AI or production deployment', 'passed':len(checks), 'checks':checks}
    if report:
        Path(report).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
    return payload


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument('--report')
    args = parser.parse_args()
    run(Path(args.root), args.report)
