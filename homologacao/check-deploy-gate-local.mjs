import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const w=JSON.parse(readFileSync('.cloudflare/output/v1/workers/default/worker.config.json'));
const bundle=readFileSync('.academy-build/worker.mjs','utf8');
assert.equal(w.previewUrls,false); assert.equal(w.assets.runWorkerFirst,true);
const origin=w.env.HOMO_ORIGIN.value, key=randomBytes(24).toString('hex');
const auth='Basic '+Buffer.from('homologacao:'+key).toString('base64');
let calls=0;
const forbid=()=>{calls++;return new Response(null,{status:418});};
const worker={name:'gate-test',script:bundle,modules:true,compatibilityDate:w.compatibilityDate,compatibilityFlags:w.compatibilityFlags,
bindings:{AMBIENTE:'homologacao',HOMO_ORIGIN:origin,HOMO_ACESSO:key},serviceBindings:{ASSETS:forbid,DB:forbid,KV:forbid},outboundService:forbid};
const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,workers:[worker,{...worker,name:'gate-no-secret',bindings:{AMBIENTE:'homologacao',HOMO_ORIGIN:origin}}]}));
try{
const f=await mf.getWorker('gate-test');
for(const [path,method] of [['/','GET'],['/entrar/','GET'],['/membros/','GET'],['/js/loader.js','GET'],['/images/icons/udx-icon.png','HEAD'],['/api/member/login','POST'],['/api/me','GET'],['/api/trilha/estado','GET'],['/admin/','GET']]){
 for(const headers of [{},{Authorization:'Basic ZmFsc286ZmFsc28='}]){
  const r=await f.fetch(origin+path,{method,headers,redirect:'manual'});
  assert.equal(r.status,401,path);assert.match(r.headers.get('Cache-Control'),/no-store/);
 }
}
const n=await mf.getWorker('gate-no-secret');
assert.equal((await n.fetch(origin+'/entrar/',{redirect:'manual'})).status,503);
assert.equal((await f.fetch('https://example.invalid/entrar/',{redirect:'manual',headers:{Authorization:auth}})).status,503);
const v=await f.fetch(origin+'/',{redirect:'manual',headers:{Authorization:auth}});
assert.equal(v.status,302);assert.equal(v.headers.get('Location'),'/entrar/');
assert.equal(calls,0,'nenhuma chamada a arquivos, DB, KV ou rede antes da autenticação');
console.log('21 verificações passaram, sem chamadas a D1, KV, arquivos ou rede.');
}finally{await mf.dispose();}
