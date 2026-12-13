#!/usr/bin/env bash
# Builds and verifies in an isolated temporary directory. No remote operation.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
root="$(pwd -P)"
test -x ./node_modules/.bin/cf
node -e 'if (Object.keys(require("./package-lock.json").packages).some(k => /(?:^|\/)wrangler$/.test(k))) process.exit(1)'
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
mkdir -p "$tmp/output" "$tmp/home"

clean() { env -i PATH="$PATH" HOME="$tmp/home" CI=1 WORKERS_CI=1 WORKERS_CI_BRANCH=homologacao UDX_HOMO_WORKER=academy-homologacao "$@"; }
if ! clean npm run build -- --outDir "$tmp/assets" >"$tmp/build.log" 2>&1; then
  echo 'Falha na compilação local; nenhum envio.' >&2; exit 1
fi
test -f "$tmp/assets/index.html"
if ! clean "$root/node_modules/.bin/esbuild" homologacao/entry.mjs --bundle --format=esm --platform=neutral --main-fields=module,main --conditions=workerd,worker,browser '--external:cloudflare:*' '--external:node:*' --outfile="$tmp/worker.mjs" >"$tmp/bundle.log" 2>&1; then
  echo 'Falha no empacotamento local do Worker; nenhum envio.' >&2; exit 1
fi
clean node homologacao/preview/prepare-offline.mjs "$tmp/output" "$tmp/assets" "$tmp/worker.mjs"
cd "$tmp/output"
if ! clean "$root/node_modules/.bin/cf" previews deploy --prebuilt --worker academy --preview-name verificacao-offline --dry-run >"$tmp/preview.log" 2>&1; then
  echo 'Simulação exclusiva de Preview recusada; nenhum envio.' >&2; exit 1
fi
if clean "$root/node_modules/.bin/cf" workers versions create --prebuilt --worker academy --dry-run >"$tmp/versions.log" 2>&1; then
  echo 'A simulação de versões não bloqueou este pacote; teste reprovado.' >&2; exit 1
fi
grep -Fqi 'build output is for a Preview' "$tmp/versions.log" || { echo 'A recusa de versões não confirmou o modo Preview.' >&2; exit 1; }
echo 'Simulação de Preview aprovada; criação de versão normal corretamente recusada; nenhum envio.'
