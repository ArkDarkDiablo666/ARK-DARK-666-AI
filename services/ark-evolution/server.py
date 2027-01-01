#!/usr/bin/env python3
"""Optional loopback-only, token-authenticated, read-only source audit service."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import hmac
import json
import os
from pathlib import Path
import threading
import time
from audit import audit, commit_at, AuditError

TOKEN=os.environ.get('ARK101_AUDIT_TOKEN','')
REPO=Path(os.environ.get('ARK101_AUDIT_REPO','/srv/ark-ai/source'))
PORT=int(os.environ.get('ARK101_AUDIT_PORT','8741'))
LOCK=threading.Lock()
CACHE=None
CACHE_AT=0

class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.0'
    def setup(self):
        super().setup()
        self.connection.settimeout(8)
    def log_message(self,*args):
        pass
    def reply(self,status,body):
        data=json.dumps(body,separators=(',',':'),ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Connection','close')
        self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass
    def authorized(self):
        header=self.headers.get('Authorization','')
        return len(TOKEN)>=32 and hmac.compare_digest(header.encode('utf-8'),('Bearer '+TOKEN).encode('utf-8'))
    def do_GET(self):
        if not self.authorized():return self.reply(401,{'error':'Unauthorized'})
        if self.path!='/health':return self.reply(404,{'error':'Not found'})
        try:commit_at(REPO);ready=True
        except (AuditError,OSError,ValueError):ready=False
        return self.reply(200,{'ok':True,'service':'ark-audit-v101','repoReady':ready,'readOnly':True})
    def do_POST(self):
        global CACHE,CACHE_AT
        if not self.authorized():return self.reply(401,{'error':'Unauthorized'})
        if self.path!='/v1/audit':return self.reply(404,{'error':'Not found'})
        if self.headers.get('Transfer-Encoding') or self.headers.get('Content-Length','0')!='0':return self.reply(400,{'error':'No request body accepted'})
        if not LOCK.acquire(blocking=False):return self.reply(429,{'error':'Audit busy'})
        try:
            if CACHE and time.monotonic()-CACHE_AT<30:
                return self.reply(200,CACHE)
            result=audit(REPO);CACHE=result;CACHE_AT=time.monotonic()
            return self.reply(200,result)
        except (AuditError,OSError,ValueError):return self.reply(503,{'error':'Snapshot audit unavailable'})
        finally:LOCK.release()
    def do_OPTIONS(self):return self.reply(405,{'error':'Not allowed'})

if __name__=='__main__':
    if len(TOKEN)<32:raise SystemExit('Set ARK101_AUDIT_TOKEN with >=32 characters.')
    if not 1024<=PORT<=65535:raise SystemExit('Invalid port.')
    server=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
    server.daemon_threads=True
    server.serve_forever()
