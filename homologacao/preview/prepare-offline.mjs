import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {resolveAndParseConfig, bindings} from '@cloudflare/config';
import {writeRootConfig, writeWorkerConfig, writeAssets, getWorkerBundleDir, readBuildOutput} from '@cloudflare/build-output-utils';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const account = '1ebad46853ef9cc9e8e29890ae1f5862';
const target = 'academy';
const origin = 'https://academy-preview-check.invalid'; // Offline only: never an approved live origin.
const context = {mode:'homologacao',isPreview:true};
const approved = {DB:{type:'d1',id:'f6d74657-8585-42eb-96b0-97956fcf977a'},KV:{type:'kv',id:'c4545395adac4db6856083a0f9895c93'}};

const requireSecret = () => bindings.secret();
const bindingSchema = {
  ...approved, ASSETS:{type:'assets'},
  AMBIENTE:bindings.text('homologacao'), HOMO_MAIL_MODE:bindings.text('captura'),
  HOMO_ORIGIN:bindings.text(origin), PBKDF2_ITERACOES:bindings.text('100000'),
  HOMO_ACESSO:requireSecret(), HOMO_MEMBER_ACCESS:requireSecret(),
};
const exactEnv = {
  ...approved, ASSETS:{type:'assets'},
  AMBIENTE:{type:'text',value:'homologacao'}, HOMO_MAIL_MODE:{type:'text',value:'captura'},
  HOMO_ORIGIN:{type:'text',value:origin}, PBKDF2_ITERACOES:{type:'text',value:'100000'},
  HOMO_ACESSO:{type:'secret'}, HOMO_MEMBER_ACCESS:{type:'secret'},
};
function check(root, worker, directories) {
  assert.deepEqual(directories,['default']);
  assert.deepEqual(root.buildContext,context);
  assert.equal(root.settings?.accountId,account);
  assert.equal(worker.name,target);
  assert.equal(worker.workersDev,false);
  assert.equal(worker.previewUrls,false);
  assert.equal(worker.assets?.runWorkerFirst,true);
  assert.deepEqual(worker.env,exactEnv);
  for (const key of ['routes','customDomains','triggers','cronTriggers','queues','workflows']) {
    assert.ok(worker[key] === undefined || Array.isArray(worker[key]) && worker[key].length === 0);
  }
}
function rejectedCases(root, worker) {
  const mutations = [
    (r,w)=>{r.buildContext.isPreview=false;},
    (r,w)=>{r.settings.accountId='wrong-account';},
    (r,w)=>{w.name='academy-homologacao';},
    (r,w)=>{w.env.DB.id='unexpected-database';},
    (r,w)=>{w.env.KV.id='unexpected-namespace';},
    (r,w)=>{w.env.HOMO_MAIL_MODE.value='smtp';},
    (r,w)=>{w.env.HOMO_ACESSO.value='fixture-only';},
    (r,w)=>{w.env.MEDIA={type:'r2',name:'fixture-bucket'};},
    (r,w)=>{w.assets.runWorkerFirst=false;},
    (r,w)=>{w.routes=['fixture-route'];},
    ...['https://academy.updance.workers.dev','https://academy-preview-check.invalid:8443','https://x@academy-preview-check.invalid',
      'https://academy-preview-check.invalid/path','https://academy-preview-check.invalid/?q=x','https://academy-preview-check.invalid.evil.invalid']
      .map(value=>(r,w)=>{w.env.HOMO_ORIGIN.value=value;}),
  ];
  for (const mutate of mutations) {
    const r=structuredClone(root), w=structuredClone(worker);
    mutate(r,w);
    assert.throws(()=>check(r,w,['default']));
  }
  assert.throws(()=>check(root,worker,['default','extra']));
  return mutations.length+1;
}

async function main() {
  const [outputArg, assetsArg, moduleArg, ...extra] = process.argv.slice(2);
  assert.ok(outputArg && assetsArg && moduleArg && extra.length===0,'Use o script de verificação offline.');
  const [output, assetsPath, modulePath] = await Promise.all([outputArg, assetsArg, moduleArg].map(x=>fs.realpath(x)));
  assert.ok(output !== await fs.realpath(repo) && (await fs.readdir(output)).length===0,'A saída deve ser uma pasta temporária vazia.');
  const raw = JSON.parse(execFileSync('python3',['-c','import sys,tomllib,json; print(json.dumps(tomllib.load(open(sys.argv[1],"rb"))))',path.join(repo,'wrangler.toml')],{encoding:'utf8'}));
  assert.equal(raw.name,'academy-homologacao');
  assert.equal(raw.account_id,account);
  assert.deepEqual(raw.d1_databases.map(x=>[x.binding,x.database_id]),[['DB',approved.DB.id]]);
  assert.deepEqual(raw.kv_namespaces.map(x=>[x.binding,x.id]),[['KV',approved.KV.id]]);
  assert.equal(raw.vars.AMBIENTE,'homologacao');
  assert.equal(raw.vars.HOMO_MAIL_MODE,'captura');
  const cfg=await resolveAndParseConfig({accountId:account,worker:{
    name:target, entrypoint:'worker.mjs', workersDev:false, previewUrls:false,
    compatibilityDate:raw.compatibility_date, compatibilityFlags:raw.compatibility_flags,
    assets:{runWorkerFirst:true,htmlHandling:raw.assets.html_handling,notFoundHandling:raw.assets.not_found_handling},
    env:bindingSchema, observability:{enabled:false},
  }},context);
  assert.ok(cfg.success,'Configuração de Preview rejeitada.');
  await writeRootConfig({root:output,settings:{accountId:account},buildContext:context,producer:{name:'academy-preview-offline',version:'1.0.0'}});
  const bundle=getWorkerBundleDir(output);
  await fs.mkdir(bundle,{recursive:true});
  await fs.copyFile(modulePath,path.join(bundle,'worker.mjs'));
  await writeWorkerConfig({root:output,config:cfg.data.worker,manifest:{type:'complete',mainModule:'worker.mjs',modules:{'worker.mjs':{type:'esm'}}}});
  await writeAssets({root:output,sourceDirectory:assetsPath,filter:p=>p.split('/').every(x=>!x.startsWith('.'))});
  const out=path.join(output,'.cloudflare/output/v1');
  const root=JSON.parse(await fs.readFile(path.join(out,'config.json'),'utf8'));
  const worker=JSON.parse(await fs.readFile(path.join(out,'workers/default/worker.config.json'),'utf8'));
  const directories=await fs.readdir(path.join(out,'workers'));
  check(root,worker,directories);
  const roundtrip=await readBuildOutput(output);
  assert.deepEqual(Object.keys(roundtrip.workers),['default']);
  assert.equal(roundtrip.workers.default.config.name,target);
  console.log('Manifesto Preview aceito; '+rejectedCases(root,worker)+' desvios rejeitados.');
}

main().catch(()=>{console.error('Validação offline de Preview rejeitada. Nenhum envio permitido.');process.exitCode=1;});
