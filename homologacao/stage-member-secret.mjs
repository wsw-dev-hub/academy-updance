import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export function pack(raw) {
  if (typeof raw !== 'string' || raw.length > 1024) throw Error();
  const x = JSON.parse(raw);
  if (!x || Array.isArray(x) || Object.keys(x).sort().join(',') !== 'email,pass_hash,pass_salt,version'
    || typeof x.email !== 'string' || x.email.length > 254 || x.email !== x.email.trim().toLowerCase()
    || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.email)
    || /^qa-[a-z0-9][a-z0-9._-]{0,47}@example\.invalid$/.test(x.email)
    || typeof x.pass_hash !== 'string' || !/^homo-v1:[a-f0-9]{64}$/.test(x.pass_hash)
    || typeof x.pass_salt !== 'string' || !/^[a-f0-9]{32}$/.test(x.pass_salt)
    || typeof x.version !== 'string' || !/^[a-f0-9]{32}$/.test(x.version)) throw Error();
  return JSON.stringify({HOMO_MEMBER_ACCESS: JSON.stringify(x)});
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    writeFileSync(process.argv[2], pack(process.env.HOMO_MEMBER_ACCESS), { mode: 0o600, flag: 'wx' });
  } catch {
    console.error('Configuração exclusiva do membro ausente ou inválida; nenhum envio iniciado.');
    process.exitCode = 1;
  }
}
