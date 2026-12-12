import {writeFileSync} from 'node:fs';
const root = new URL('../',import.meta.url);
const mode = process.argv[2];
const [dbId,kvId] = mode==='local'
  ? ['00000000-0000-4000-8000-000000000001','00000000000040008000000000000002']
  : process.argv.slice(3);
if(!['local','remoto'].includes(mode)
 || !/^[a-f0-9-]{36}$/.test(dbId) || !/^[a-f0-9]{32}$/.test(kvId)
 || dbId==='191b7031-3739-449b-9d19-ba12c3c12b25'
 || kvId==='10d76ce53a5049fbab9cab01b68936e2'
 || (mode==='remoto' && [dbId,kvId].some(x=>x.startsWith('00000000'))))
  throw new Error('Informe somente IDs novos do D1/KV de homologação da conta original.');
const config = {name:'academy-homologacao', account_id:'1ebad46853ef9cc9e8e29890ae1f5862',
 compatibility_date:'2026-06-17', compatibility_flags:['nodejs_compat'], main:'./homologacao/entry.mjs',
 workers_dev:true,preview_urls:false,
 assets:{directory:'./dist',binding:'ASSETS',html_handling:'auto-trailing-slash',not_found_handling:'404-page', run_worker_first:true},
 vars:{ AMBIENTE:'homologacao', HOMO_ORIGIN:mode==='local'?'http://127.0.0.1:8792':'https://academy-homologacao.updance.workers.dev',
 HOMO_MAIL_MODE:'captura', GMAIL_USER:'remetente@example.invalid', PBKDF2_ITERACOES:'100000' },
 kv_namespaces:[{binding:'KV',id:kvId}],
 d1_databases:[{binding:'DB',database_name:'updance-academy-homologacao',database_id:dbId}],
 observability:{enabled:false}};
writeFileSync(new URL('wrangler.homologacao.generated.json',root),JSON.stringify(config,null,2)+'\n',{mode:0o600});
