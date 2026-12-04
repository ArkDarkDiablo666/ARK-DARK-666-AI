import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const core=await import('data:text/javascript;base64,'+Buffer.from(await readFile(new URL('../js/ark-data-core-v69.js',import.meta.url),'utf8')).toString('base64'));
const d=core.csv('Tháng,Doanh thu\n1,12\n2,15\n3,18');const s=core.stats(d);assert.equal(s[1].sum,45);assert.equal(s[1].median,15);assert.equal(s[1].std,3);const r=core.regression(d.rows,0,1);assert.equal(r.slope,3);assert.equal(r.intercept,9);assert.equal(r.r2,1);
assert.equal(core.csv('a,b\n"x,y","a""b"').rows[0][1],'a"b');assert.throws(()=>core.csv('a,b\n"x,y'));assert.equal(core.num(''),null);assert.equal(core.records([{a:1,b:null},{a:2,b:4}]).rows[0][1],'');assert.equal(core.normalize([['A','a','A_2'],[1,2,3]]).headers.join(','),'A,a_2,A_2_2');assert.ok(core.safeCSV(core.csv('a,b\n=SUM(1),-1')).includes("'=SUM(1)"));console.log('PASS data core: CSV, JSON, stats, regression, header uniqueness, CSV injection.');
