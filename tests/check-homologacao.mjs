import assert from 'node:assert/strict';
import {pbkdf2Sync,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
const req=createRequire(new URL('../package.json',import.meta.url));
const {Miniflare,convertV4MiniflareOptions}=req('miniflare');
const {build}=req('esbuild');
const here=dirname(fileURLToPath(import.meta.url));
const key=randomBytes(5).toString('hex'); // Exatamente 10 caracteres: limite válido em homologação.
const shortKey=key.slice(0,9);
const authFor=value=>'Basic '+Buffer.from('homologacao:'+value).toString('base64');
const gate=authFor(key);
const candidate={academy:fileURLToPath(new URL('../homologacao/entry.mjs',import.meta.url))};
const temp=mkdtempSync(join(tmpdir(),'udx-workerd-'));
const academyOrigin='https://academy-preview.example.invalid';
const id='00000000-0000-4000-8000-000000000001';
const vars={AMBIENTE:'homologacao', HOMO_ORIGIN:academyOrigin, HOMO_ACESSO:key, HOMO_MAIL_MODE:'captura',GMAIL_USER:'remetente@example.invalid'};
const tracking=`
import handler from @ENTRY@;
export default { async fetch(req,env,ctx) {
 const counts={read:0,write:0,calls:0};
 const tally=r=>{counts.read+=r.meta?.rows_read||0;counts.write+=r.meta?.rows_written||0;return r};
 const prepared=s=>({ raw:s, bind(...p){return prepared(s.bind(...p))},
   async all(){counts.calls++;return tally(await s.all())},
   async run(){counts.calls++;return tally(await s.run())},
   async first(column){counts.calls++;const q=tally(await s.all());const row=q.results?.[0]||null;return column===undefined?row:row?.[column]??null},
 });
 const DB={prepare:s=>prepared(env.DB.prepare(s)),async batch(stmts){counts.calls++;const results=await env.DB.batch(stmts.map(x=>x.raw));return results.map(tally)}};
 const r=await handler.fetch(req,{...env,DB,ASSETS:{fetch:async(req)=>new URL(req.url).pathname==='/entrar/' ? new Response('página de entrada') : new Response(null,{status:404})}},ctx);
 const h=new Headers(r.headers);
 for(const [key,value] of Object.entries(counts))h.set('X-UDX-Test-'+key,''+value);
 return new Response(r.body,{status:r.status,headers:h});
}};`;
let mf;
try {
  const workers=[];
  for(const role of ['academy']){
    const f=join(temp,role+'.mjs');
    const b=await build({stdin:{contents:tracking.replace('@ENTRY@',JSON.stringify(candidate[role])),resolveDir:here,sourcefile:'test-udx-'+role+'.mjs'},bundle:true,platform:'neutral',mainFields:['module','main'], format:'esm',external:['cloudflare:*','node:*'],write:false,logLevel:'silent'});
    writeFileSync(f,b.outputFiles[0].text);
    const worker={name:role,compatibilityDate:'2026-06-17',compatibilityFlags:['nodejs_compat'],script:b.outputFiles[0].text,modules:true,bindings:vars,d1Databases:{DB:id},kvNamespaces:{KV:'udx-test-session'},outboundService:()=>new Response('External network disabled', {status:403})};
    workers.push(worker, {...worker,name:'academy-short-secret',bindings:{...vars,HOMO_ACESSO:shortKey}},
      {...worker,name:'academy-no-secret',bindings:Object.fromEntries(Object.entries(vars).filter(([name])=>name!=='HOMO_ACESSO'))});
  }
  mf=new Miniflare(convertV4MiniflareOptions({workers,port:0,host:'127.0.0.1',cf:false}));
  const d=await mf.getD1Database('DB','academy');
  const mb=await mf.getKVNamespace('KV','academy');
  const base=readFileSync(new URL('../sql/homologacao/udx-schema-preview.sql',import.meta.url),'utf8');
  const sso=readFileSync(new URL('../sql/homologacao/2026-12-11-udx-session-handoffs.sql',import.meta.url),'utf8');
  const defs=(base+'\n'+sso).split('\n').filter(x=>!x.startsWith('--')).join('\n').split(';').map(s=>s.trim()).filter(x=>x.startsWith('CREATE '));
  await d.batch(defs.map(x=>d.prepare(x)));
  const tracked={};
  const who={academy:await mf.getWorker('academy')};
  async function call(label,role,url,{body,method,cookie,status=200}={}){
    const headers={'Content-Type':'application/json','Authorization':gate};if(cookie)headers.Cookie=cookie;
    const options={method:method||(body?'POST':'GET'),headers,body:body?JSON.stringify(body):undefined,redirect:'manual'};
    const r=await who[role].fetch(url,options);
    assert.equal(r.status,status,label);
    const m={};
    for(const k of ['read','write','calls']) {const v=r.headers.get('X-UDX-Test-'+k);assert(v!==null,label+' metadata');m[k]=Number(v);}
    tracked[label]=m;return r;
  }
  const noAccess=await who.academy.fetch(academyOrigin+'/entrar/',{redirect:'manual'});
  assert.equal(noAccess.status,401);
  assert.match(noAccess.headers.get('www-authenticate'), /Academy Homologacao/);
  assert.equal((await who.academy.fetch(academyOrigin+'/entrar/',{headers:{Authorization:'Basic ZmFsc286ZmFsc28='}})).status,401);
  for (const variant of ['academy-short-secret','academy-no-secret']) {
    const target=await mf.getWorker(variant);
    const response=await target.fetch(academyOrigin+'/entrar/',{headers:{Authorization:authFor(shortKey)},redirect:'manual'});
    assert.equal(response.status,503,variant);
    assert.equal(response.headers.get('X-UDX-Test-calls'),'0',variant);
  }
  await call('entrada protegida','academy',academyOrigin+'/entrar/');
  await call('configuração admin desabilitada','academy',academyOrigin+'/api/admin/setup',{method:'POST', status:403});
  await call('SSO externo desabilitado','academy',academyOrigin+'/meus-apps/',{status:403});
  assert.equal((await who.academy.fetch('https://other.example.invalid/entrar/',{headers:{Authorization:gate}})).status,503);
  const mail='udx-local@example.invalid', pass=randomBytes(24).toString('hex');
  await call('cadastro','academy',academyOrigin+'/api/member/register',{body:{email:mail,password:pass,name:'Ensaio de Worker'}});
  const confirm=(JSON.parse(await mb.get('homo:mail:'+mail))).html.match(/href="([^"]+\/api\/member\/confirm\?token=[^"]+)"/)[1];
  await call('confirmação','academy',confirm,{status:302});
  const login=await call('login','academy',academyOrigin+'/api/member/login',{body:{email:mail,password:pass}});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert(!login.headers.get('set-cookie').includes('Domain='));
  const me=await (await call('sessão','academy',academyOrigin+'/api/me',{cookie})).json();
  const emailAdmin='admin-fixture@example.invalid', senhaAdmin=randomBytes(24).toString('hex');
  const salt=randomBytes(16).toString('hex');
  const hash=pbkdf2Sync(senhaAdmin,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');
  await d.prepare("INSERT INTO admins(email,pass_hash,pass_salt,created_at) VALUES(?,?,?,'2026-01-01')").bind(emailAdmin,hash,salt).run();
  for (const [role,host] of [['academy',academyOrigin]]) {
    const adminLogin=await call('login admin '+role,role,host+'/api/admin/login',{body:{email:emailAdmin,password:senhaAdmin}});
    const adminCookie=adminLogin.headers.get('set-cookie').split(';')[0];
    assert(adminCookie.startsWith('a_session=')&&!adminLogin.headers.get('set-cookie').includes('Domain='));
    await call('acesso admin '+role,role,host+'/api/admin/data',{cookie:adminCookie});
    await call('membro sem papel admin '+role,role,host+'/api/admin/data',{cookie,status:403});
    await call('saída admin '+role,role,host+'/api/admin/logout',{method:'POST',cookie:adminCookie});
    await call('sessão admin encerrada '+role,role,host+'/api/admin/data',{cookie:adminCookie,status:403});
  }
  assert.equal(me.email,mail);assert.deepEqual(me.types,['Free']);
  await d.batch([
    d.prepare("INSERT INTO access_rules(resource_key,member_type,created_at) VALUES('nivel-free','Free','2026-01-01')"),
    d.prepare("INSERT INTO trilha_niveis(id,nome,nivel_alvo,resource_key,insignia_id) VALUES('fundamentos','Teste','Free','nivel-free','teste')"),
    d.prepare("INSERT INTO trilha_cards(id,nivel_id,nome) VALUES('c','fundamentos','Teste')"),
    d.prepare("INSERT INTO trilha_tiers(card_id,n,nome) VALUES('c',1,'Teste')"),
    d.prepare("INSERT INTO trilha_habilidades(id,nivel_id,card_id,tier,nome) VALUES('h','fundamentos','c',1,'Teste')"),
    d.prepare("INSERT INTO trilha_desafios(id,habilidade_id,nivel_id,nome,xp) VALUES('d','h','fundamentos','Teste',8)"),
    d.prepare("INSERT INTO trilha_progresso(email,desafio_id,nivel_id,xp,status) VALUES(?,'d','fundamentos',8,'aprovado')").bind(mail),
  ]);
  const estado=await (await call('progresso','academy',academyOrigin+'/api/trilha/estado?perfil=fundamentos',{cookie})).json();
  assert.equal(estado.xpe,8);
  await d.prepare("INSERT INTO trilha_desafios(id,habilidade_id,nivel_id,nome,xp) VALUES('d2','h','fundamentos','Teste 2',5),('d3','h','fundamentos','Teste 3',7)").run();
  for (const [id,decision] of [['d2','aprovado'],['d3','recusado']]) {
    const r=await (await call('enviar '+decision,'academy',academyOrigin+'/api/trilha/desafio',{cookie,body:{perfil:'fundamentos',desafio:id,comprovacao:'exemplo fictício'}})).json();
    assert.equal(r.status,'pendente');
    const idRow=await d.prepare('SELECT id FROM trilha_progresso WHERE desafio_id=?').bind(id).first('id');
    const login=await call('login revisão '+decision,'academy',academyOrigin+'/api/admin/login',{body:{email:emailAdmin,password:senhaAdmin}});
    const adminCookie=login.headers.get('set-cookie').split(';')[0];
    const fila=await (await call('fila '+decision,'academy',academyOrigin+'/api/admin/trilhas/fila',{cookie:adminCookie})).json();
    assert(fila.fila.some(x=>x.progresso_id===idRow));
    const review=await (await call('revisar '+decision,'academy',academyOrigin+'/api/admin/trilhas/avaliar',{cookie:adminCookie,body:{id:idRow,decisao:decision,parecer:'Parecer fictício'}})).json();
    assert.equal(review.decisao,decision);
  }
  const fim=await (await call('progresso final','academy',academyOrigin+'/api/trilha/estado?perfil=fundamentos',{cookie})).json();
  assert.equal(fim.xpe,13);
  assert(!fim.desafios.includes('d3'));

  await call('pedido de recuperação','academy',academyOrigin+'/api/member/forgot',{body:{email:mail}});
  const reset=(JSON.parse(await mb.get('homo:mail:'+mail))).html.match(/href="([^"]+\/reset-senha\/\?token=[^"]+)"/)[1];
  const newPass=randomBytes(24).toString('hex');
  await call('recuperação','academy',academyOrigin+'/api/member/reset',{body:{token:new URL(reset).searchParams.get('token'),password:newPass}});
  await call('login após recuperação','academy',academyOrigin+'/api/member/login',{body:{email:mail,password:newPass}});
  const loginFinal=await call('login final','academy',academyOrigin+'/api/member/login',{body:{email:mail,password:newPass}});
  await call('saída de membro','academy',academyOrigin+'/api/member/logout',{method:'POST',cookie:loginFinal.headers.get('set-cookie').split(';')[0]});
  console.log(JSON.stringify({runtime:'workerd local',accessSimulado:true,checksAdicionais: 5,jornadas:tracked},null,2));
} finally {
  if(mf) await mf.dispose();
  rmSync(temp,{force:true,recursive:true});
}
