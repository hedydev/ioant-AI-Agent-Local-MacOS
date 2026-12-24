import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseHostSample,validateHostConfig,sampleHosts} from '../scripts/team-host-metrics.mjs';
import {readHostMetrics} from '../console/team-host-metrics.mjs';
import {hostMetricView} from '../console/web/team-provider-host-metrics-ui.js';
const sample='CPU\nCPU usage: 5% user, 2% sys, 93.0% idle\nMEM\nMach Virtual Memory Statistics: (page size of 4096 bytes)\nPages active: 1000.\nPages wired down: 200.\nPages occupied by compressor: 300.\nTOTAL\n17179869184\nDISK\n/dev/disk1s1 976797816 15285664 944890264 2% /System/Volumes/Data\n';
const m=parseHostSample(sample),config={version:1,hosts:[{id:'m1',label:'M1 Pro',kind:'local'},{id:'i7',label:'mac i7',kind:'ssh',target:'test@192.168.1.3'}]};
test('parse real macOS summary with exact bytes, zero CPU valid, malformed or impossible values fail',()=>{
 assert.equal(m.cpuPercent,7);assert.equal(m.memoryUsedBytes,1500*4096);assert.equal(m.memoryTotalBytes,16*2**30);
 assert.equal(m.diskPercent,2);assert.equal(m.diskAvailableBytes,944890264*1024);
 assert.equal(parseHostSample(sample.replace('93.0% idle','100.0% idle')).cpuPercent,0);
 assert.throws(()=>parseHostSample(sample.replace('Pages active:','bad:')));
 assert.throws(()=>parseHostSample(sample.replace('17179869184','10')));
});
test('config enforces unique physical hosts, rejects arbitrary shell or unsafe SSH destinations',()=>{
 assert.equal(validateHostConfig(config).length,2);
 for(const target of ['-oProxyCommand=foo','user@host;rm','user@host other','user@host\nfoo'])assert.throws(()=>validateHostConfig({version:1,hosts:[{...config.hosts[1],target}]}));
 assert.throws(()=>validateHostConfig({version:1,hosts:[config.hosts[0],{...config.hosts[0],id:'other'}]}));
 assert.throws(()=>validateHostConfig({version:1,hosts:[{...config.hosts[0],execute:'arbitrary'}]}));
});
test('per-host failures isolated, failed metrics omitted and previous observed time retained',async()=>{
 const r=await sampleHosts(config,{previous:[{id:'i7',label:'mac i7',observedAt:1000}],sample:async h=>{if(h.id==='i7')throw Error('timeout');return m;},now:()=>2000});
 assert.equal(r.hosts[0].state,'ok');assert.equal(r.hosts[1].state,'unavailable');assert.equal(r.hosts[1].observedAt,1000);assert.equal(r.hosts[1].metrics,null);
 assert.ok(!JSON.stringify(r).includes('test@'));
});
test('private snapshot rejects symlink, world-readable file, stale or future samples; no fabricated zeros',t=>{
 const d=mkdtempSync(join(tmpdir(),'br-hosts-'));t.after(()=>rmSync(d,{recursive:true,force:true}));const f=join(d,'host-metrics.json');
 const payload={version:1,hosts:[{id:'m1',label:'M1 Pro',state:'ok',observedAt:1000,checkedAt:1000,metrics:m,secret:'do not disclose'}]};
 fs.writeFileSync(f,JSON.stringify(payload),{mode:0o600});
 const row=readHostMetrics(d,{now:()=>2000})[0];assert.equal(row.state,'ok');assert.ok(!('secret' in row));assert.equal(readHostMetrics(d,{now:()=>160000})[0].metrics,null);
 assert.equal(readHostMetrics(d,{now:()=>999})[0].state,'stale');
 fs.chmodSync(f,0o644);assert.deepEqual(readHostMetrics(d),[]);
 fs.unlinkSync(f);fs.writeFileSync(join(d,'other'),JSON.stringify(payload),{mode:0o600});fs.symlinkSync(join(d,'other'),f);assert.deepEqual(readHostMetrics(d),[]);
});
test('UI distinguishes zero CPU, unknown, stale, absolute memory/disk and physical sample time',()=>{
 const row={label:'M1 Pro',state:'ok',observedAt:1000,checkedAt:1000,metrics:{...m,cpuPercent:0}};
 assert.equal(hostMetricView(row).items[0].value,'0%');assert.match(hostMetricView(row).items[1].detail,/16.0 GiB/);
 assert.match(hostMetricView(row).items[2].detail,/可用/);
 assert.ok(hostMetricView(row,{stale:true}).items.every(r=>r.value==='--'));
 assert.equal(hostMetricView({...row,state:'unavailable',metrics:null}).status,'暂不可达');
});
