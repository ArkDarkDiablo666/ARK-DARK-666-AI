#!/usr/bin/env python3
"""Manage/verify Piston on its dedicated Linux runner host, using loopback only.
Never called by the ARK installer. Do not expose the package-management API.
"""
import argparse,json,sys,re
from urllib.request import Request,build_opener,ProxyHandler,HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
opener=build_opener(ProxyHandler({}),NoRedirect())

def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--port',type=int,default=2000)
 p.add_argument('--packages',action='store_true',help='List available packages')
 p.add_argument('--install',nargs='+',metavar='LANGUAGE=VERSION',help='Install explicit package versions only')
 p.add_argument('--smoke',action='store_true',help='Run trusted hello-world fixtures on installed runtimes')
 a=p.parse_args()
 if not 1<=a.port<=65535:p.error('Invalid port')
 def api(path,data=None,timeout=20):
  r=Request(f'http://127.0.0.1:{a.port}/api/v2/{path}',data=None if data is None else json.dumps(data).encode(),headers={'Content-Type':'application/json'})
  with opener.open(r,timeout=timeout) as res:return json.loads(res.read(4*1024*1024))
 if a.packages or a.install:
  pkgs=api('packages');assert isinstance(pkgs,list)
  if a.packages:
   for row in pkgs:print(row.get('language'),row.get('language_version',row.get('version')), 'installed' if row.get('installed') else '')
  for spec in a.install or []:
   if not re.fullmatch(r'[a-zA-Z0-9_.+\-]+=[a-zA-Z0-9_.+\-]+',spec):p.error('Use exact LANGUAGE=VERSION from --packages')
   name,version=spec.split('=',1);rows=[x for x in pkgs if x.get('language')==name and x.get('language_version',x.get('version'))==version]
   if len(rows)!=1:raise RuntimeError('Package not found: '+spec)
   if rows[0].get('installed'):print('Already installed:',spec);continue
   print('Installing',spec,flush=True);print(api('packages',{'language':name,'version':version},timeout=900))
 runtimes=api('runtimes');assert isinstance(runtimes,list)
 print('Installed runtime versions:')
 for r in runtimes:print(r['language'],r['version'],','.join(r.get('aliases') or []))
 if a.smoke:
  cases=[(['c'],'main.c','#include <stdio.h>\nint main(void){puts("ARK94_OK");return 0;}'),(['c++','cpp'],'main.cpp','#include <iostream>\nint main(){std::cout<<"ARK94_OK"<<std::endl;}'),(['csharp','mono','c#'],'Program.cs','using System; class Program { static void Main(){Console.WriteLine("ARK94_OK");}}'),(['csharp.net','dotnet'],'Program.cs','using System; class Program { static void Main(){Console.WriteLine("ARK94_OK");}}'),(['python','python3'],'main.py','print("ARK94_OK")'),(['javascript','node','nodejs'],'main.js','console.log("ARK94_OK")'),(['rust'],'main.rs','fn main(){println!("ARK94_OK");}'),(['java'],'Main.java','public class Main {public static void main(String[] args){System.out.println("ARK94_OK");}}'),(['go'],'main.go','package main\nimport "fmt"\nfunc main(){fmt.Println("ARK94_OK")}')]
  failed=0
  for names,name,code in cases:
   rt=next((r for r in runtimes if r['language'] in names),None)
   if not rt:print('NOT INSTALLED:',names[0]);continue
   d=api('execute',{'language':rt['language'],'version':rt['version'],'files':[{'name':name,'content':code}],'compile_timeout':20000,'run_timeout':15000},timeout=45)
   ok=d.get('run',{}).get('code')==0 and 'ARK94_OK' in d.get('run',{}).get('output','') and (not d.get('compile') or d['compile'].get('code')==0)
   print('PASS' if ok else 'FAIL',rt['language'],rt['version']);failed+=not ok
  if failed:return 1
 return 0
if __name__=='__main__':
 try:sys.exit(main())
 except Exception as e:print('Runner check failed:',e,file=sys.stderr);sys.exit(1)
