import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const knownStatuses = new Set([400,401,403,404,409,413,422,429,500,502,503,504]);
const knownCodes = new Set([10000,10001,10046,10057]);

export function summarize(text, exit) {
  const clean = text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
  const out = { fase: 'envio-versao-inativa', saida: exit, motivo: 'nao_classificado' };
  const matchStatus = [...clean.matchAll(/\bHTTP(?: status)?[ :]+(\d{3})\b/gi)]
    .map(m => Number(m[1])).filter(x => knownStatuses.has(x));
  const matchCode = [...clean.matchAll(/\[(?:code|código):\s*(\d{4,6})\]/gi)]
    .map(m => Number(m[1])).filter(x => knownCodes.has(x));
  if (matchStatus.length) out.http = matchStatus.at(-1);
  if (matchCode.length) out.api_code = matchCode.at(-1);
  if (/The following required secrets (?:have not been set|are required)/i.test(clean)
      || /inherit binding ['"][A-Z0-9_]+['"] is invalid/i.test(clean)) out.motivo = 'segredo_herdado_ausente';
  else if (/Authentication error|Invalid API Token|No API token found/i.test(clean) || out.http === 401) out.motivo = 'autenticacao';
  else if (/insufficient permissions|permission denied|not authorized/i.test(clean) || out.http === 403) out.motivo = 'permissao';
  else if (out.http === 429) out.motivo = 'limite';
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const status = Number(process.argv[3]);
  if (!Number.isInteger(status) || status < 1 || status > 255) process.exit(2);
  const log = await readFile(process.argv[2], 'utf8');
  console.log(JSON.stringify(summarize(log, status)));
}
