"""Kiểm tra cuộn chat bằng Chromium với mã UI thật, không gọi API bên ngoài."""
import argparse
import json
import os
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright


def fixture(root):
    def script(path):
        source = (root / path).read_text(encoding="utf-8").replace("</script", "<\\/script")
        return "<script>" + source + "</script>"

    styles = "".join("<style>" + (root / path).read_text(encoding="utf-8") + "</style>"
                     for path in ["css/misc.css", "css/format.css", "css/motion.css"])
    dom = """<!doctype html><html><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">""" + styles + """
      <style>
      *{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;background:#111;color:#eee}
      #workspace{height:620px;overflow:auto;padding:24px;max-width:900px;margin:auto}
      #chatLog{max-height:420px;overflow:auto}#chatEmpty{height:100px}.fixture-tools{display:none}
      #footer{height:220px}.md{color:inherit}.msg.assistant{content-visibility:auto}
      @media(max-width:600px){#workspace{height:560px;padding:12px}#chatLog{max-height:360px}}
      </style></head><body>
      <div class="fixture-tools"><input id="memKeep"><input id="autoSum" type="checkbox">
      <select id="model"><option value="test">test</option></select>
      <select id="model2"><option value=""></option><option value="test2">test2</option></select>
      <textarea id="prompt"></textarea><div id="memInfo"></div><div id="convList"></div>
      <button id="pauseBtn"></button><button id="convNew"></button><button id="chatClear"></button>
      <button id="convRen"></button><button id="convExpJson"></button><button id="convExpMd"></button>
      <button id="convImp"></button><input id="convFile" type="file"></div>
      <main id="workspace"><h1>Cuộc trò chuyện</h1><section id="chatPane">
      <div id="chatLog" tabindex="0"></div><div id="chatEmpty">Chưa có nội dung</div></section>
      <div id="footer"></div></main><script>
      const $ = id => document.getElementById(id);
      const values = new Map();
      Object.defineProperty(window,'localStorage',{value:{
        getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}});
      const Toast={notify(){},busy(){}}, Dlg={confirm:async()=>true,text:async()=>null};
      const post=async()=>{throw Error('Unexpected external API request')};
      let mode='chat',runCtl=null;
      function setStatus(){} function saveBlob(){} function setMode(m){mode=m}
      </script>"""
    for path in ["js/chat-format.js", "js/chat-scroll.js", "js/chat-memory.js", "js/chat-stream.js"]:
        dom += script(path)
    dom += """<script>
      window.fixture={
        seed(count=14){conv=newConv();convs=[conv];for(let i=0;i<count;i++){
          conv.sides[0].h.push({role:'user',text:'Câu hỏi '+i},{role:'assistant',model:'test',
            text:('Đoạn trả lời '+i+' có nội dung dài để kiểm tra vị trí đọc. ').repeat(30)+ '\\n\\n'+('Nội dung tiếp theo. ').repeat(45)});
          }renderChat();},
        start(){const prompt={role:'user',text:'Câu hỏi đang kiểm tra'};this.prompt=prompt;
          const row=document.createElement('div');row.className='msg user';row.textContent=prompt.text;
          $('chatLog').append(row);this.live=liveBubble('test');$('chatLog').append(this.live.el);
          this.text='';ARKChatScroll.toEnd(conv.id);},
        chunk(count){this.text=('Nội dung streaming tiếng Việt. ').repeat(count);this.live.set(this.text);},
        finish(){this.live.stop();conv.sides[0].h.push(this.prompt,{role:'assistant',text:this.text,model:'test'});renderChat();},
        bottom(){ARKChatScroll.toEnd(conv.id)},
        read(top){$('chatLog').scrollTop=top;$('chatLog').dispatchEvent(new Event('scroll'));},
        anchor(){const log=$('chatLog'),top=log.getBoundingClientRect().top+log.clientTop;
          for(const row of log.children){const r=row.getBoundingClientRect();if(r.bottom>top&&row.dataset.chatIndex!==undefined)
            return {index:row.dataset.chatIndex,offset:r.top-top};}return null;},
        state(){const log=$('chatLog');return {top:log.scrollTop,gap:log.scrollHeight-log.clientHeight-log.scrollTop,
          outer:$('workspace').scrollTop,count:log.children.length};},
        grow(){const extra=document.createElement('div');extra.style.height='650px';
          $('chatLog').lastElementChild.append(extra);},
        empty(){conv=newConv();convs.push(conv);renderChat();},
        compare(){conv.sides[1]=JSON.parse(JSON.stringify(conv.sides[0]));$('model2').value='test2';renderChat();}
      };
      </script></body></html>"""
    return dom


def run(root, report=None):
    results = []

    def passed(label):
        results.append(label)
        print("[PASS]", label, flush=True)

    with sync_playwright() as pw:
        bundled = pw.chromium.executable_path
        exe = os.environ.get("ARK_CHROMIUM") or (bundled if Path(bundled).is_file() else shutil.which("chromium"))
        browser = pw.chromium.launch(headless=True, args=["--no-sandbox"],
                                     **({"executable_path": exe} if exe else {}))
        for width in [1440, 390]:
            page = browser.new_page(viewport={"width": width, "height": 850}, reduced_motion="reduce")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/*", lambda route: route.abort())
            page.set_content(fixture(root), wait_until="load")
            page.evaluate("fixture.seed();window.firstRow=$('chatLog').firstElementChild")
            page.wait_for_timeout(250)
            assert page.evaluate("fixture.state().gap") <= 5, page.evaluate("fixture.state()")
            passed(f"{width}px: mở lịch sử dài tại cuối hội thoại")

            page.evaluate("fixture.start();fixture.chunk(150);$('workspace').scrollTop=60")
            page.wait_for_timeout(250)
            assert page.evaluate("fixture.state().gap") <= 5, page.evaluate("fixture.state()")
            page.evaluate("fixture.chunk(250)")
            page.wait_for_timeout(250)
            assert page.evaluate("fixture.state().gap") <= 5, page.evaluate("fixture.state()")
            assert abs(page.evaluate("fixture.state().outer") - 60) <= 1
            passed(f"{width}px: streaming bám cuối và giữ vị trí khung ngoài")

            page.evaluate("fixture.read($('chatLog').scrollTop-40)")
            before = page.evaluate("fixture.state().top")
            page.evaluate("fixture.chunk(330)")
            page.wait_for_timeout(250)
            assert abs(page.evaluate("fixture.state().top") - before) <= 2
            passed(f"{width}px: cuộn lên 40px không bị kéo ngược xuống")

            page.evaluate("fixture.read(600)")
            page.wait_for_timeout(100)
            before = page.evaluate("fixture.anchor()")
            page.evaluate("fixture.finish()")
            page.wait_for_timeout(250)
            after = page.evaluate("fixture.anchor()")
            assert before["index"] == after["index"] and abs(before["offset"] - after["offset"]) <= 3, (before, after)
            assert page.evaluate("window.firstRow===$('chatLog').firstElementChild")
            passed(f"{width}px: trả lời xong giữ đúng đoạn đang đọc và DOM lịch sử")

            page.evaluate("fixture.bottom();fixture.start();fixture.chunk(350)")
            page.wait_for_timeout(250)
            page.evaluate("fixture.finish()")
            page.wait_for_timeout(250)
            assert page.evaluate("fixture.state().gap") <= 5, page.evaluate("fixture.state()")
            passed(f"{width}px: hoàn tất câu trả lời dài không nhảy lên đầu")

            page.evaluate("fixture.grow()")
            page.wait_for_timeout(250)
            assert page.evaluate("fixture.state().gap") <= 5, page.evaluate("fixture.state()")
            page.evaluate("fixture.read(700)")
            page.wait_for_timeout(150)
            before = page.evaluate("fixture.state().top")
            page.evaluate("fixture.grow()")
            page.wait_for_timeout(250)
            assert abs(page.evaluate("fixture.state().top") - before) <= 2
            passed(f"{width}px: nội dung/ảnh tải chậm chỉ bám cuối khi đang ở cuối")

            page.evaluate("fixture.bottom();fixture.compare()")
            page.wait_for_timeout(250)
            assert page.evaluate("fixture.state().gap") <= 5, page.evaluate("fixture.state()")
            passed(f"{width}px: đổi sang so sánh hai model vẫn ở cuối")

            page.evaluate("fixture.empty()")
            page.wait_for_timeout(200)
            assert page.evaluate("fixture.state().top") == 0
            assert page.evaluate("fixture.state().count") == 0
            assert page.evaluate("fixture.state().outer") == 0
            assert not errors, errors
            passed(f"{width}px: cuộc trò chuyện mới trống và không lỗi JavaScript")
            page.close()
        browser.close()
    data = {"scope": "Chromium với mã chat/định dạng/CSS thật, dữ liệu nội bộ giả lập; không gọi Cloudflare hay model",
            "passed": len(results), "checks": results}
    if report:
        Path(report).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument("--report")
    args = parser.parse_args()
    run(Path(args.root), args.report)
