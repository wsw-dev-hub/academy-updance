import { pathToFileURL } from 'node:url';

const account = '1ebad46853ef9cc9e8e29890ae1f5862';
const expectedTokenId = 'c37569ba7608f2991b48075c2272da3f';
const api = 'https://api.cloudflare.com/client/v4/accounts/' + account;

async function call(url, options, request) {
  let response;
  try {
    response = await request(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10000) });
  } catch {
    return { issue:'transport' };
  }
  const http = Number.isInteger(response.status) ? response.status : null;
  try {
    const body = await response.json();
    const codes = Array.isArray(body?.errors)
      ? body.errors.map(e => e?.code).filter(Number.isSafeInteger).slice(0,4)
      : [];
    if (!response.ok || body?.success === false) return {issue:'api',http,codes};
    if (body?.success !== true || !body.result) return {issue:'resposta_inesperada',http};
    return { http, result:body.result };
  } catch {
    return {issue:'resposta_inesperada',http};
  }
}

function checkInput(value) {
  if (typeof value !== 'string' || value === '') return {issue:'segredo_ausente',trimmed:false};
  const token = value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
  const trimmed = token !== value;
  if (!token) return {issue:'segredo_ausente',trimmed};
  if (/[^A-Za-z0-9_-]/.test(token)) return {issue:'formato_invalido',trimmed};
  return {token,trimmed};
}

export async function probe(value, request = fetch) {
  const {token,trimmed,issue} = checkInput(value);
  const meta = {espacosExternosAjustados:trimmed};
  if (issue) return {ok:false,etapa:'token',motivo:issue,...meta};
  const headers = {Authorization:'Bearer ' + token, Accept:'application/json'};
  const checked = await call(api+'/tokens/verify',{method:'GET',headers},request);
  if (checked.issue) return {ok:false,etapa:'token',motivo:checked.issue,...meta,http:checked.http,codigos:checked.codes};
  if (checked.result.status !== 'active' || checked.result.id !== expectedTokenId) {
    return {ok:false,etapa:'token',motivo:'identidade_ou_status_nao_confirmado',...meta,http:checked.http};
  }
  const session = await call(api+'/workers/scripts/academy-homologacao/assets-upload-session',
    {method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{"manifest":{}}'},request);
  if (session.issue) return {ok:false,etapa:'sessao',motivo:session.issue,...meta,http:session.http,codigos:session.codes};
  const sessionCreated = typeof session.result.jwt === 'string' && session.result.jwt.length > 0;
  return {ok:sessionCreated,etapa:'sessao',http:session.http,sessaoConfirmada:sessionCreated,...meta};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const token = process.env.ACADEMY_ASSETS_PROBE_TOKEN;
  delete process.env.ACADEMY_ASSETS_PROBE_TOKEN;
  probe(token).then(result => {
    console.log(JSON.stringify(result));
    if (!result.ok) process.exitCode = 1;
  }).catch(() => {
    console.log('{"ok":false,"motivo":"falha_local_inesperada"}');
    process.exitCode = 1;
  });
}
