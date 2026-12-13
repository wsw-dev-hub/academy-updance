import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('../.cloudflare/output/v1/'+name,import.meta.url)));
const root=read('config.json');
const w=read('workers/default/worker.config.json');
assert.deepEqual(readdirSync(new URL('../.cloudflare/output/v1/workers/',import.meta.url)),['default']);
assert.equal((root.settings||root).accountId,'1ebad46853ef9cc9e8e29890ae1f5862');
assert.equal(w.name,'academy-homologacao');
assert.equal(w.workersDev,false);
assert.equal(w.previewUrls,false);
assert.equal(w.assets.runWorkerFirst,true);
assert.deepEqual(w.env.DB,{type:'d1',id:'f6d74657-8585-42eb-96b0-97956fcf977a'});
assert.deepEqual(w.env.KV,{type:'kv',id:'c4545395adac4db6856083a0f9895c93'});
assert.deepEqual(w.env.ASSETS,{type:'assets'});
assert.equal(w.env.AMBIENTE.value,'homologacao');
assert.equal(w.env.HOMO_ORIGIN.value,'https://academy-homologacao.updance.workers.dev');
assert.equal(w.env.HOMO_MAIL_MODE.value,'captura');
assert.deepEqual(w.env.HOMO_ACESSO,{type:'secret'});
assert.deepEqual(w.env.HOMO_MEMBER_ACCESS,{type:'secret'});
const allowed=new Set(['DB','KV','ASSETS','AMBIENTE','HOMO_ORIGIN','HOMO_ACESSO','HOMO_MEMBER_ACCESS','HOMO_MAIL_MODE','GMAIL_USER','PBKDF2_ITERACOES']);
assert(Object.keys(w.env).every(k=>allowed.has(k)),'Binding não autorizado');
for (const key of ['triggers','routes','customDomains','cronTriggers','queues','workflows']) {
  assert(w[key]===undefined||Array.isArray(w[key])&&w[key].length===0,'Gatilho não autorizado');
}
console.log('Configuração validada: versão de homologação sem rota ou prévia; e-mail em captura.');
