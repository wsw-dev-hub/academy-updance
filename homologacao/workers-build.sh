#!/usr/bin/env bash
set -euo pipefail

# A única branch permitida no Worker separado de testes.
[[ "${WORKERS_CI_BRANCH:-}" == homologacao && "${UDX_HOMO_WORKER:-}" == academy-homologacao ]] || {
  echo "Workers Builds bloqueado: destino ou branch fora da homologação." >&2
  exit 1
}
case "${1:-}" in
  build)
    node -e 'if (Object.keys(require("./package-lock.json").packages).some(k => /(?:^|\/)wrangler$/.test(k))) process.exit(1)'
    npm ci --ignore-scripts --no-audit --no-fund
    node homologacao/check-existing-member-local.mjs
    npm run test:homologacao
    npm run build
    mkdir -p .academy-build
    ./node_modules/.bin/esbuild homologacao/entry.mjs --bundle --format=esm --platform=neutral --main-fields=module,main --conditions=workerd,worker,browser --external:cloudflare:* --external:node:* --outfile=.academy-build/worker.mjs
    node homologacao/prepare-cf.mjs
    node homologacao/check-deploy-gate-local.mjs
    ./node_modules/.bin/cf deploy --prebuilt --dry-run
    ;;
  deploy)
    node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => JSON.parse(readFileSync('.cloudflare/output/v1/' + name));
const root = read('config.json');
const worker = read('workers/default/worker.config.json');
assert.equal((root.settings || root).accountId,'1ebad46853ef9cc9e8e29890ae1f5862');
assert.equal(worker.name,'academy-homologacao');
assert.equal(worker.workersDev,false);
assert.equal(worker.previewUrls,false);
assert.equal(worker.assets.runWorkerFirst,true);
assert.equal(worker.env.DB.id,'f6d74657-8585-42eb-96b0-97956fcf977a');
assert.equal(worker.env.KV.id,'c4545395adac4db6856083a0f9895c93');
assert.equal(worker.env.HOMO_MAIL_MODE.value,'captura');
assert.equal(worker.env.HOMO_ACESSO.type,'secret');
assert.equal(worker.env.HOMO_MEMBER_ACCESS.type,'secret');
console.log('Destino isolado confirmado; segredo gerido pela Cloudflare.');
JS
    exec ./node_modules/.bin/cf deploy --prebuilt --no-provision
    ;;
  *) echo "Uso interno: workers-build.sh build|deploy" >&2; exit 2 ;;
esac
