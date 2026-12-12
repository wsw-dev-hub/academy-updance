/*
 * Up Dance Xperience — cópia pontual, executada pela pessoa autorizada.
 * Node.js >= 22. Não é um deploy e não é workflow do GitHub.
 * node homologacao/importar-recursos.mjs --self-test
 * node homologacao/importar-recursos.mjs kv --plan
 * node homologacao/importar-recursos.mjs kv --apply
 * node homologacao/importar-recursos.mjs r2 --plan   # AWS CLI v2, credencial R2
 *
 * CLOUDFLARE_API_TOKEN vem do armazenamento seguro do executor. Não passe
 * valores na linha de comando, não use secrets de Actions nem exponha logs.
 * KV: permissões de KV Write e scripts Read. R2: leitura de buckets e
 * scripts, mais credencial R2 limitada a ler a origem e gravar no destino.
 * O destino R2 precisa existir, ser privado e não estar vinculado. Nunca
 * cria buckets, vincula Workers, envia e-mails ou grava segredos.
 * SMTP: GMAIL_PASSWORD original não é exportável do painel; cadastre a
 * credencial em canal seguro. Mantenha a captura até os testes autorizados.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify, isDeepStrictEqual } from 'node:util';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const run=promisify(execFile);
const account='1ebad46853ef9cc9e8e29890ae1f5862';
const kvFrom='10d76ce53a5049fbab9cab01b68936e2', kvTo='c4545395adac4db6856083a0f9895c93';
const rFrom='updance-videos',rTo='updance-videos-homologacao';
const host='https://api.cloudflare.com/client/v4/accounts/'+account;
const kroute=id=>'/storage/kv/namespaces/'+id;
const pair=(id,key)=>kroute(id)+'/values/'+encodeURIComponent(key);
const s3host='https://'+account+'.r2.cloudflarestorage.com';
const maxKeys=20, maxSize=1024*1024;
const reservedAuth='udx:homologacao:auth:v1:';
function check(ok,message){if(!ok)throw Error(message);}
function controls(token, fetcher, aws){
 async function api(method,path,body){
  check(method==='GET'||(method==='PUT'&&path.startsWith(kroute(kvTo)+'/values/')), 'Fora do escopo de escrita.');
  const response=await fetcher(host+path,{method,headers:{Authorization:'Bearer '+token},body,redirect:'error',signal:AbortSignal.timeout(20000)});
  check(response.ok,'Cloudflare respondeu HTTP '+response.status+'; verifique a permissão e o destino.');
  return response;
 }
 async function json(method,path,body){
  const r=await (await api(method,path,body)).json();
  check(r.success===true,'Cloudflare não confirmou a operação.');
  return r;
 }
 async function isolated(kind,id){
  // Sem prova positiva do inventário de Workers, o script não escreve.
  const l=await json('GET','/workers/scripts?per_page=50');
  check(Array.isArray(l.result)&&l.result.length<50&&(l.result_info?.total_pages??1)<=1,'Inventário de Workers incompleto.');
  for(const s of l.result){
   check(typeof s.id==='string'&&s.id.length>0,'Worker sem identificação.');
   const b=(await json('GET','/workers/scripts/'+encodeURIComponent(s.id)+'/settings')).result?.bindings;
   check(Array.isArray(b),'Não foi possível verificar todos os vínculos.');
   check(!b.some(x=>x.type===kind&&(x.namespace_id===id||x.bucket_name===id)),'Destino tem vínculo com Worker; cópia bloqueada.');
  }
 }
 const kl=async id=>{
  const r=await json('GET',kroute(id)+'/keys?limit='+maxKeys);
  check(Array.isArray(r.result)&&r.result.length<maxKeys&&!r.result_info?.cursor,'Inventário KV incompleto ou acima do limite desta operação.');
  return r.result;
 };
 const bytes=async(id,key)=>Buffer.from(await (await api('GET',pair(id,key))).arrayBuffer());
 async function copyKV(apply, now=()=>Math.floor(Date.now()/1000)){
  await isolated('kv_namespace',kvTo);
  const ns=(await json('GET','/storage/kv/namespaces?per_page=100')).result;
  check(Array.isArray(ns)&&ns.some(x=>x.id===kvFrom&&x.title==='updx_mails')&&ns.some(x=>x.id===kvTo&&x.title==='updance-academy-homologacao'),'Namespaces esperados não confirmados.');
  const [source,dest]=await Promise.all([kl(kvFrom),kl(kvTo)]);
  check(dest.length===0,'KV de destino não está vazio; nenhuma chave será sobrescrita.');
  for(const k of source){
   check(typeof k.name==='string'&&Buffer.byteLength(k.name)<=512,'Chave inválida.');
   check(!k.name.startsWith(reservedAuth),'Origem contém o prefixo reservado de autenticação da homologação.');
   if(/^(?:msess|sess|session|reset|confirm|token):/i.test(k.name))check(Number.isSafeInteger(k.expiration),'Chave de autenticação sem expiração; cópia bloqueada.');
   if(k.expiration!=null)check(Number.isSafeInteger(k.expiration)&&k.expiration>now()+120,'Uma chave expira em breve; nenhuma validade será estendida.');
  }
  if(!apply)return {mode:'plan',keys:source.length};
  const snapshot=[];
  for(const k of source){
   const payload=await bytes(kvFrom,k.name);
   check(payload.length<=maxSize,'Valor acima do limite desta operação.');
   snapshot.push({k,payload});
  }
  await isolated('kv_namespace',kvTo);
  check((await kl(kvTo)).length===0,'O destino mudou durante a preparação.');
  for(const {k,payload} of snapshot){
   if(k.expiration!=null)check(k.expiration>now()+60,'Uma chave se aproximou da expiração; pare e verifique se houve carga parcial.');
   const form=new FormData();form.append('value',new Blob([payload]),'value.bin');
   if(k.metadata!==undefined&&k.metadata!==null)form.append('metadata',JSON.stringify(k.metadata));
   await json('PUT',pair(kvTo,k.name)+(k.expiration!=null?'?expiration='+k.expiration:''),form);
  }
  const listed=await kl(kvTo);
  check(listed.length===snapshot.length,'Não foi possível verificar todos os registros do destino. Não repita automaticamente.');
  for(const {k,payload} of snapshot){
   const got=listed.find(x=>x.name===k.name);
   check(!!got,'Chave gravada ainda não visível. Não repita automaticamente.');
   assert.equal(got.expiration??null,k.expiration??null,'Expiração diferente.');
   assert.deepEqual(got.metadata??null,k.metadata??null,'Metadados diferentes.');
   check(payload.equals(await bytes(kvTo,k.name)),'Conteúdo do destino divergiu.');
  }
  return {mode:'applied',keys:listed.length};
 }
 async function privateR2(){
  await isolated('r2_bucket',rTo);
  const managed=(await json('GET','/r2/buckets/'+rTo+'/domains/managed')).result;
  const custom=(await json('GET','/r2/buckets/'+rTo+'/domains/custom')).result?.domains;
  check(managed?.enabled===false&&Array.isArray(custom)&&custom.length===0,'Bucket privado de destino não confirmado. Não será criado automaticamente.');
 }
 async function copyR2(apply){
  await privateR2();
  const list=async b=>{
   const l=await aws('list-objects-v2',['--bucket',b,'--max-keys','10','--no-paginate']);
   check(l.IsTruncated===false&&Array.isArray(l.Contents??[]),'Inventário R2 incompleto.');
   return l.Contents??[];
  };
  const [source,dest]=await Promise.all([list(rFrom),list(rTo)]);
  check(!dest.length,'Bucket de destino não está vazio.');
  check(source.length<=3&&source.every(o=>o.Key&&Number.isSafeInteger(o.Size)&&o.Size>=0&&o.ETag)&&source.reduce((a,x)=>a+x.Size,0)<=maxSize,'Lote R2 acima do escopo planejado.');
  if(!apply)return {mode:'plan',objects:source.length};
  const attributes=['CacheControl','ContentDisposition','ContentEncoding','ContentLanguage','ContentType','Expires'];
  const description=o=>({
   ...Object.fromEntries(attributes.filter(k=>o[k]!=null).map(k=>[k,o[k]])),
   Metadata:o.Metadata??{},
   StorageClass:o.StorageClass??'STANDARD',
  });
  // São arquivos transitórios em pasta local privada (mkdtemp), não logs nem artefatos.
  // O lote já é limitado a 1 MiB e cada download da origem é condicionado ao ETag listado.
  const scratch=await mkdtemp(join(tmpdir(),'udx-r2-'));
  try{
   const staged=[];
   for(const [i,o] of source.entries()){
    const file=join(scratch,'source-'+i);
    const info=await aws('get-object',['--bucket',rFrom,'--key',o.Key,'--if-match',o.ETag,file]);
    const payload=await readFile(file);
    check((info.MissingMeta??0)===0,'Lote contém metadados que a interface S3 não consegue preservar.');
    check(info.ContentLength===o.Size&&payload.length===o.Size&&info.ETag===o.ETag,'Tamanho ou ETag da origem divergiu; nenhuma cópia foi iniciada.');
    const fields=description(info);
    check(fields.StorageClass==='STANDARD','Lote fora da classe Standard; nenhuma cópia foi iniciada.');
    const input=join(scratch,'put-'+i+'.json');
    await writeFile(input,JSON.stringify({Bucket:rTo,Key:o.Key,IfNoneMatch:'*',...fields}),{mode:0o600});
    staged.push({o,file,fields,input,payload});
   }
   await privateR2();
   check(!(await list(rTo)).length,'O destino R2 mudou durante a preparação.');
   for(const [i,{o,file,fields,input,payload}] of staged.entries()){
    // A condição é avaliada pelo R2 ao gravar; a listagem anterior não substitui a trava.
    const put=await aws('put-object',['--cli-input-json','file://'+input,'--body',file]);
    check(typeof put.ETag==='string'&&put.ETag.length>0,'Não foi possível confirmar o ETag gravado.');
    const out=join(scratch,'verify-'+i);
    const actual=await aws('get-object',['--bucket',rTo,'--key',o.Key,'--if-match',put.ETag,out]);
    check((actual.MissingMeta??0)===0&&actual.ContentLength===o.Size&&actual.ETag===put.ETag&&payload.equals(await readFile(out))&&isDeepStrictEqual(description(actual),fields),'Conteúdo ou metadados do destino R2 divergiram. Não repita automaticamente.');
   }
  }finally{
   await rm(scratch,{recursive:true,force:true});
  }
  return {mode:'applied',objects:source.length};
 }
 return {copyKV,copyR2};
}
if(process.argv.includes('--self-test')){
 let writes=0;
 let stored=false;
 let block=false, hasReserved=false;
 const key={name:'msess:fixture',expiration:700,metadata:{test:true}};
 const fake=async(url,init)=>{
  const u=new URL(url), p=u.pathname, ok=(result)=>Response.json({success:true,result});
  if(p.endsWith('/workers/scripts'))return ok([{id:'worker'}]);
  if(p.endsWith('/settings'))return ok({bindings:block?[{type:'kv_namespace',namespace_id:kvTo},{type:'r2_bucket',bucket_name:rTo}]:[]});
  if(p.endsWith('/namespaces'))return ok([{id:kvFrom,title:'updx_mails'},{id:kvTo,title:'updance-academy-homologacao'}]);
  if(p.endsWith('/keys'))return ok(p.includes(kvFrom)||stored?(hasReserved?[{...key,name:reservedAuth+key.name}]:[key]):[]);
  if(p.includes('/values/')){
   if(init.method==='GET')return new Response('test');
   assert(p.includes(kvTo));assert.equal(u.searchParams.get('expiration'),'700');
   assert.equal(init.body.get('metadata'),'{"test":true}');assert.equal(await init.body.get('value').text(),'test');
   writes++;stored=true;return ok({});
  }
  if(p.endsWith('/domains/managed'))return ok({enabled:r2Blocked});
  if(p.endsWith('/domains/custom'))return ok({domains:[]});
  throw Error('Rota de teste não prevista');
 };
 let nAws=0,r2Blocked=false,race=false,alterMetadata=false,alterBytes=false,invisibleMetadata=false;
 const fixture={ContentLength:43,ETag:'"mock1"',ContentType:'video/mp4',Metadata:{purpose:'fixture'}};
 const aws=async(cmd,args)=>{
  const isSource=args.includes(rFrom);
  if(cmd==='list-objects-v2')return {IsTruncated:false,Contents:isSource?[{Key:'sample',Size:43,ETag:fixture.ETag}]:[]};
  if(cmd==='put-object'){
   const input=JSON.parse(await readFile(args[args.indexOf('--cli-input-json')+1].slice(7),'utf8'));
   assert.equal(input.Bucket,rTo);assert.equal(input.Key,'sample');assert.equal(input.IfNoneMatch,'*');
   assert.deepEqual(input.Metadata,fixture.Metadata);assert.equal(input.StorageClass,'STANDARD');
   if(race)throw Error('Simulação R2 412: objeto criado entre a lista e o PUT');
   nAws++;return {ETag:'"destination"'};
  }
  if(cmd==='get-object'){
   assert(args.includes(isSource?fixture.ETag:'"destination"'));
   await writeFile(args.at(-1),Buffer.alloc(43,!isSource&&alterBytes?2:1));
   return isSource?{...fixture,MissingMeta:invisibleMetadata?1:0}:{...fixture,ETag:'"destination"',Metadata:alterMetadata?{unexpected:'metadata'}:fixture.Metadata};
  }
  throw Error('Comando de teste não previsto');
 };
 const s=controls('fictitious',fake,aws);
 assert.deepEqual(await s.copyKV(false,()=>400),{mode:'plan',keys:1});assert.equal(writes,0);
 await assert.rejects(s.copyKV(true,()=>620),/expira em breve/);assert.equal(writes,0);
 hasReserved=true;await assert.rejects(s.copyKV(true,()=>400),/prefixo reservado/);hasReserved=false;assert.equal(writes,0);
 block=true;await assert.rejects(s.copyKV(true,()=>400),/vínculo/);block=false;assert.equal(writes,0);
 assert.deepEqual(await s.copyKV(true,()=>400),{mode:'applied',keys:1});assert.equal(writes,1);
 await assert.rejects(s.copyKV(true,()=>400),/não está vazio/);assert.equal(writes,1);
 block=true;await assert.rejects(s.copyR2(true),/vínculo/);block=false;
 r2Blocked=true;await assert.rejects(s.copyR2(true),/Bucket privado/);r2Blocked=false;
 assert.equal((await s.copyR2(false)).objects,1);assert.equal(nAws,0);
 invisibleMetadata=true;await assert.rejects(s.copyR2(true),/preservar/);invisibleMetadata=false;assert.equal(nAws,0);
 race=true;await assert.rejects(s.copyR2(true),/412/);race=false;assert.equal(nAws,0);
 assert.equal((await s.copyR2(true)).objects,1);assert.equal(nAws,1);
 alterMetadata=true;await assert.rejects(s.copyR2(true),/metadados/);alterMetadata=false;
 alterBytes=true;await assert.rejects(s.copyR2(true),/Conteúdo/);alterBytes=false;
 console.log('PASS: KV (TTL, metadados, bytes, sem sobrescrita, bloqueio de vínculo); R2 (planejamento, destino privado, verificação).');
}else{
 const [kind,mode]=process.argv.slice(2);
 const token=process.env.CLOUDFLARE_API_TOKEN?.trim();delete process.env.CLOUDFLARE_API_TOKEN;
 if(!['kv','r2'].includes(kind)||!['--plan','--apply'].includes(mode)||!token){
  console.error('Use kv|r2 --plan|--apply com CLOUDFLARE_API_TOKEN no ambiente seguro, ou --self-test.');process.exitCode=2;
 }else try{
  const aws=async(op,args)=>{
   try{
    const x=await run('aws',['s3api',op,...args,'--endpoint-url',s3host,'--region','auto','--output','json','--no-cli-pager'],{timeout:30000,maxBuffer:256*1024,env:{...process.env,AWS_MAX_ATTEMPTS:'1'}});
    return JSON.parse(x.stdout);
   }catch{throw Error('A operação R2 não foi confirmada. Confira credenciais e destino sem repetir automaticamente.');}
  };
  const s=controls(token,fetch,aws);
  const result=await (kind==='kv'?s.copyKV(mode==='--apply'):s.copyR2(mode==='--apply'));
  console.log(JSON.stringify(result));
 }catch(e){
  const m=e.message??'';
  console.error(/^(Cloudflare |Fora do escopo|Inventário|Não foi|Destino |Namespaces |KV de |Chave de |Uma chave|Valor |O destino |Conteúdo |Bucket |Lote |Tamanho |A operação )/.test(m)?m.split('\n')[0]:'Operação não confirmada. Verifique o destino antes de qualquer nova tentativa.');
  process.exitCode=1;
 }
}
