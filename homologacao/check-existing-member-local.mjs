import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes,pbkdf2Sync} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const pull=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const c = runInNewContext(
  pull('function randomToken(', '/* DEPOIS */') +
  pull('async function derivar(', '/* ─────────────────────────────────────────────────────────────') +
  pull('async function memberLogin(', '/* ─────────── membros: recuperação de senha') +
  '({homoMemberAccess,homoMemberAccessConfigured,memberLogin,lerSessao,homoAccessVersion})',
  {crypto,TextEncoder,Response,SESSION_TTL:600},
);
const email='contract@example.invalid'; // Test parameter only: no member record or database is created.
const password=randomBytes(18).toString('hex'), salt=randomBytes(16).toString('hex'), version=randomBytes(16).toString('hex');
const params={email,pass_salt:salt,pass_hash:'homo-v1:'+pbkdf2Sync(password,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex'),version};
const runLogin=(env,input=email,pass=password)=>c.memberLogin(new Request('https://test.invalid',{method:'POST',body:JSON.stringify({email:input,password:pass})}),env);
const env={AMBIENTE:'homologacao',HOMO_MEMBER_ACCESS:JSON.stringify(params)};
assert.equal(c.homoMemberAccess({...env,AMBIENTE:'producao'}),null);
assert.equal(c.homoMemberAccess({AMBIENTE:'homologacao'}),null);
assert.equal(c.homoMemberAccess({...env,HOMO_MEMBER_ACCESS:'{"invalid":true}'}),null);
assert.equal(c.homoMemberAccess({...env,HOMO_MEMBER_ACCESS:JSON.stringify([params])}),null);
assert.equal(c.homoMemberAccess({...env,HOMO_MEMBER_ACCESS:JSON.stringify({...params,email:'qa-excluida@example.invalid'})}),null);
assert.equal(c.homoMemberAccess(env).email,email);
for (const [e,p] of [['outra@example.invalid',password],[email,'senha-errada']]) {
  const r=await runLogin(env,e,p); // No D1/KV is available; any access would fail the test.
  assert.equal(r.status,401);assert.equal(r.headers.has('Set-Cookie'),false);
}
const malformed=await runLogin({...env,HOMO_MEMBER_ACCESS:''});
assert.equal(malformed.status,401);assert.equal(malformed.headers.has('Set-Cookie'),false);
let calls=0;
const noRecord={...env,DB:{prepare(sql){
  calls++; assert.equal(sql,'SELECT email, status, type FROM members WHERE email = ?');
  return {bind(x){assert.equal(x,email);return {async first(){return null;}};}};
}}};
assert.equal((await runLogin(noRecord)).status,401);
assert.equal(calls,1);
const sessionInMemory={email,role:'member',homoExistingVersion:await c.homoAccessVersion(params)};
const kv={async get(){return JSON.stringify(sessionInMemory);}};
const session=await c.lerSessao({...env,KV:kv},'msess','test-session-id');
assert.equal(session.email,email);assert.equal(Object.hasOwn(session,'homoExistingVersion'),false);
assert.equal(await c.lerSessao({...env,KV:kv},'asess','test-session-id'),null);
assert.equal(await c.lerSessao({AMBIENTE:'homologacao',KV:kv},'msess','test-session-id'),null);
const rotated={...env,KV:kv,HOMO_MEMBER_ACCESS:JSON.stringify({...params,version:randomBytes(16).toString('hex')})};
assert.equal(await c.lerSessao(rotated,'msess','test-session-id'),null);
const credentialChanged={...env,KV:kv,HOMO_MEMBER_ACCESS:JSON.stringify({...params,pass_hash:'homo-v1:'+randomBytes(32).toString('hex')})};
assert.equal(await c.lerSessao(credentialChanged,'msess','test-session-id'),null);
console.log('Contratos passaram: recusa sem consulta, consulta sem hashes copiados, isolamento e revogação. Nenhum D1 ou KV real nem registro de aluno utilizado.');
