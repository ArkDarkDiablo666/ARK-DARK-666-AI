#!/usr/bin/env python3
"""Validate names and presence only. Never print values, source env files, or update cloud secrets."""
from __future__ import annotations
import argparse, os, re, sys
from pathlib import Path
GROUPS={
 'upgrade':(['ARK102_GITHUB_REPOSITORY','ARK102_GITHUB_BASE_BRANCH','ARK102_CODE_API_URL','ARK102_CODE_API_KEY','ARK102_CODE_MODEL','ARK102_REVIEW_MODEL','ARK105_SOURCE_CONSENT','ARK103_CI_WORKFLOW_ID','ARK103_CI_WORKFLOW_PATH','ARK103_CI_WORKFLOW_SHA256','ARK103_CI_REQUIRED_JOBS','ARK103_CI_REQUIRED_STEPS','ARK105_STAGING_BRANCH','ARK105_STAGING_WORKFLOW_ID','ARK105_STAGING_WORKFLOW_PATH','ARK105_STAGING_WORKFLOW_SHA256','ARK105_STAGING_JOB'],['ARK105_SOURCE_READ_TOKEN','ARK103_CI_READ_TOKEN','ARK102_GITHUB_TOKEN','ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE','ARK105_ALLOW_DRAFT','ARK105_AUTO_DRAFT','ARK105_STATUS_ORIGIN','ARK105_STATUS_TOKEN','ARK105_SEND_CI_RECEIPT','ARK104_RECEIPT_ORIGIN','ARK104_CI_RECEIPT_TOKEN']),
 'upgrade-monitor':(['ARK105_MONITOR_ENABLED','ARK105_MONITOR_TASKS','ARK103_FEED_URL','ARK103_FEED_TOKEN'],['ARK105_STATUS_ENABLED','ARK101_MONITOR_OWNER','ADMIN_EMAILS','ARK103_FEED_ENABLED','ARK103_AUTO_SCAN','ARK102_AUTO_DAG','ARK102_MODEL_HEALTH']),
 'upgrade-release':(['ARK105_CF_ACCOUNT_ID','ARK105_CF_WORKER','ARK105_CF_WORKER_TOKEN'],['ARK104_CF_ACCOUNT_ID','ARK104_CF_PAGES_PROJECT','ARK104_CF_ROLLBACK_TOKEN','ARK104_ALLOW_PAGES_ROLLBACK','ARK105_CF_D1_ID','ARK105_CF_D1_TOKEN','ARK105_ALLOW_RELEASE','ARK105_ALLOW_D1_RESTORE']),
 'upgrade-staging':(['ARK105_STAGING_ORIGIN','ARK105_PRODUCTION_ORIGIN','ARK105_ALLOW_LIVE_SMOKE','ARK_STAGING_CF_TOKEN','ARK_STAGING_CF_ACCOUNT_ID','ARK_STAGING_PAGES_PROJECT','ARK105_SECURITY_RULES'],[]),
 'upgrade-quality':([],['ARK105_CREDENTIAL_FREE_CI','ARK105_ALLOW_DEPENDENCY_RESEARCH','ARK101_AUDIT_TOKEN','ARK105_ALLOW_AUDIT_HEAL']),
 'core':(['ADMIN_EMAILS','ARK66_SERVICE_SECRET'],['ANTHROPIC_API_KEY','API_BASE_URL','MODEL_LIST']),
 'monitor':(['ARK101_MONITOR_OWNER','ADMIN_EMAILS'],['ARK102_AUTO_DAG','ARK101_AUTO_MONITOR','ARK102_MODEL_HEALTH']),
 'audit':(['ARK101_AUDIT_URL','ARK101_AUDIT_TOKEN'],[]),
 'data':(['ARK74_DATA_SERVICE_URL','ARK74_DATA_SERVICE_TOKEN'],[]),
 'runner':(['ARK102_RUNNER_URL','ARK102_RUNNER_TOKEN'],[]),
 'runner-host':(['ARK102_RUNNER_TOKEN'],['ARK102_RUNNER_PORT','ARK102_RUNNER_STATE','ARK102_RUNNER_PROFILES']),
 'code':(['ARK102_CODE_API_URL','ARK102_CODE_API_KEY','ARK102_CODE_MODEL'],['ARK102_REVIEW_MODEL','ARK102_ALLOW_AUTO_PR']),
 'platform':(['ADMIN_EMAILS'],['ARK103_AUTO_SCAN','ARK101_MONITOR_OWNER','ARK103_FEED_ENABLED','ARK103_FEED_TOKEN']),
 'controller':(['ARK103_FEED_URL','ARK103_FEED_TOKEN','ARK103_ALLOW_AUTO_CYCLE','ARK103_SOURCE_CONSENT','ARK102_CODE_API_URL','ARK102_CODE_API_KEY','ARK102_CODE_MODEL'],['ARK103_AUTO_PR','ARK102_ALLOW_AUTO_PR','ARK102_REVIEW_MODEL','ARK102_GITHUB_REPOSITORY','ARK102_GITHUB_BASE_BRANCH','ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE','ARK102_GITHUB_TOKEN']),
 'release':(['ARK102_GITHUB_REPOSITORY','ARK102_GITHUB_BASE_BRANCH','ARK103_CI_WORKFLOW_ID','ARK103_CI_WORKFLOW_PATH','ARK103_CI_WORKFLOW_SHA256','ARK103_CI_REQUIRED_JOBS','ARK103_CI_REQUIRED_STEPS'],['ARK103_CI_READ_TOKEN','ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE']),
 'rollback-operator':(['ARK104_CF_ACCOUNT_ID','ARK104_CF_PAGES_PROJECT','ARK104_CF_ROLLBACK_TOKEN'],['ARK104_ALLOW_PAGES_ROLLBACK']),
 'operations':(['ARK104_RECEIPT_ORIGIN','ARK104_CI_RECEIPT_TOKEN','ARK104_CI_REPOSITORY','ARK104_CI_WORKFLOW_ID','ARK104_CI_WORKFLOW_SHA256','ARK104_CI_REQUIRED_JOBS','ARK104_CI_REQUIRED_STEPS'],['ARK104_CI_RECEIPT_ENABLED','ARK104_SMOKE_ORIGIN','ARK101_MONITOR_OWNER','ADMIN_EMAILS']),
 'github':(['ARK102_GITHUB_REPOSITORY','ARK102_GITHUB_BASE_BRANCH'],['ARK102_GITHUB_TOKEN','ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE','ARK102_REQUIRED_CHECKS']),
}
def read_env(path):
    result={}
    for line in path.read_text('utf-8-sig').splitlines():
        line=line.strip()
        if not line or line.startswith('#'):continue
        if line.startswith('export '):line=line[7:].strip()
        k,sep,v=line.partition('=');k=k.strip()
        if sep and re.fullmatch(r'[A-Z][A-Z0-9_]+',k):result[k]=v.strip().strip('"\'')
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--group',choices=GROUPS,default='core');p.add_argument('--file',type=Path);p.add_argument('--template',type=Path,help='Create a new placeholder file; refuses overwriting.');a=p.parse_args();required,optional=GROUPS[a.group]
    if a.template:
        with a.template.open('x',encoding='utf-8') as f:
            f.write('# Fill locally. Never commit this file.\n'+''.join(k+'=\n' for k in required+optional));
        try:os.chmod(a.template,0o600)
        except OSError:pass
        print('Created new placeholder template; no secrets written.');return 0
    values={**os.environ,**(read_env(a.file) if a.file else {})};missing=[]
    for k in required+optional:
        v=values.get(k,'');present=bool(v.strip() and not v.startswith(('REPLACE_','<','your-')));valid=present
        if present and k.endswith(('_TOKEN','SERVICE_SECRET')):valid=len(v)>=32
        if present and k.endswith('_URL'):valid=v.startswith('https://')
        if k in required and not valid:missing.append(k)
        print(k+'\t'+('PRESENT' if valid else 'MISSING/INVALID' if k in required else 'OPTIONAL/NOT CONFIGURED'))
    if a.group=='github' and not values.get('ARK102_GITHUB_TOKEN') and not all(values.get(k) for k in ('ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE')):missing.append('GitHub auth');print('GitHub auth\tMISSING')
    if a.group=='release' and not values.get('ARK103_CI_READ_TOKEN') and not all(values.get(k) for k in ('ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE')):missing.append('GitHub CI read auth');print('GitHub CI read auth\tMISSING')
    if a.group=='upgrade':
        app=all(values.get(k) for k in ('ARK102_GITHUB_APP_ID','ARK102_GITHUB_INSTALLATION_ID','ARK102_GITHUB_PRIVATE_KEY_FILE'))
        for k in ('ARK105_SOURCE_READ_TOKEN','ARK103_CI_READ_TOKEN'):
            if not values.get(k) and not app:missing.append(k);print(k+' or GitHub App\tMISSING')
        if values.get('ARK105_SOURCE_CONSENT')!='1':missing.append('ARK105_SOURCE_CONSENT=1');print('Source consent not enabled')
    print('Presence/format only; verify live auth, binding and provider separately.')
    return 1 if missing else 0
if __name__=='__main__':sys.exit(main())
