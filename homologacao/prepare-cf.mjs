import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveAndParseConfig, bindings } from '@cloudflare/config';
import { writeRootConfig, writeWorkerConfig, writeAssets, getWorkerBundleDir, readBuildOutput } from '@cloudflare/build-output-utils';
import assert from 'node:assert/strict';
const here=path.dirname(new URL(import.meta.url).pathname);
const root=path.resolve(here,'..');
const bundle=root;
const raw=JSON.parse(execFileSync('python3',['-c','import sys,tomllib,json; print(json.dumps(tomllib.load(open(sys.argv[1],"rb"))))',path.join(bundle,'wrangler.toml')],{encoding:'utf8'}));
assert.equal(raw.name,'academy-homologacao');
assert.equal(raw.account_id,'1ebad46853ef9cc9e8e29890ae1f5862');
assert.deepEqual(raw.d1_databases.map(x=>[x.binding,x.database_id]),[['DB','f6d74657-8585-42eb-96b0-97956fcf977a']]);
assert.deepEqual(raw.kv_namespaces.map(x=>[x.binding,x.id]),[['KV','c4545395adac4db6856083a0f9895c93']]);
assert.equal(raw.vars.HOMO_MAIL_MODE,'captura');
assert.equal(raw.assets.run_worker_first,true);
assert.equal(raw.workers_dev,false);
assert.equal(raw.preview_urls,false);
const ctx={mode:'homologacao',isPreview:false};
const config=await resolveAndParseConfig({accountId:raw.account_id,worker:{
 name:raw.name,compatibilityDate:raw.compatibility_date,compatibilityFlags:raw.compatibility_flags,
 entrypoint:'worker.mjs',workersDev:false,previewUrls:false,
 assets:{runWorkerFirst:true,htmlHandling:raw.assets.html_handling,notFoundHandling:raw.assets.not_found_handling},
 env:{...Object.fromEntries(Object.entries(raw.vars).map(([k,v])=>[k,bindings.text(v)])),ASSETS:{type:'assets'},DB:{type:'d1',id:raw.d1_databases[0].database_id},
 KV:{type:'kv',id:raw.kv_namespaces[0].id},HOMO_ACESSO:bindings.secret(),HOMO_MEMBER_ACCESS:bindings.secret()},
 observability:{enabled:false},
}},ctx);
if(!config.success) throw new Error(JSON.stringify(config.error.issues));
await writeRootConfig({root,settings:{accountId:raw.account_id},buildContext:ctx,producer:{name:'udx-academy-manual',version:'1.0.0'}});
const out=getWorkerBundleDir(root);
await fs.mkdir(out,{recursive:true});
await fs.copyFile(path.join(root,'.academy-build','worker.mjs'),path.join(out,'worker.mjs'));
await writeWorkerConfig({root,config:config.data.worker,manifest:{type:'complete',mainModule:'worker.mjs',modules:{'worker.mjs':{type:'esm'}}}});
await writeAssets({root,sourceDirectory:path.join(bundle,'dist'),filter:p=>p.split('/').every(part=>!part.startsWith('.'))});
const result=await readBuildOutput(root);
assert.deepEqual(Object.keys(result.workers),['default']);
assert.equal(result.workers.default.config.name,raw.name);
assert.equal(result.workers.default.config.assets.runWorkerFirst,true);
console.log('Artefato pré-compilado aceito; Worker-only:',result.workers.default.config.name);
