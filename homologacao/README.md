# Academy Up Dance: homologação isolada

Este guia vale somente para `wsw-dev-hub/academy-updance`, branch `homologacao`, e o Worker existente `academy-homologacao`. Não publique nesta etapa na `main` ou no Worker de produção. Não crie uma base ou um namespace para cada teste. Use o D1 `updance-academy-homologacao` já migrado e o KV exclusivo de homologação; não repita a importação. Use somente identidades e progresso fictícios nas jornadas.

## Conferir sem publicar

No ambiente de build, use Node.js 24.24.0, npm, Bash e `python3` 3.11 ou mais recente. Execute a partir da raiz de um checkout limpo, sem credenciais Cloudflare no ambiente:

```bash
WORKERS_CI=1 WORKERS_CI_BRANCH=homologacao UDX_HOMO_WORKER=academy-homologacao bash homologacao/workers-build.sh build
```

O script instala as dependências do lockfile, roda os testes de homologação, gera o pacote e faz a conferência offline com `cf deploy --prebuilt --dry-run`. O `wrangler.toml` é somente configuração declarativa do pacote; não se instala nem se executa o programa Wrangler. A mensagem `Dry run: no traffic changes` não valida o token e não confirma publicação.

## Primeira publicação privada

O pacote já foi validado sem publicar; esse teste não confirma um deploy ativo.

Use o pacote pré-compilado aprovado e o publicador local: `cf deploy --prebuilt --no-provision`. Autentique com o token dedicado ao Worker de homologação pelo prompt oculto do publicador. Não inclua segredos no GitHub, em arquivos de configuração, no chat ou nos logs. `HOMO_ACESSO` é um segredo de execução separado, gerenciado no painel; o pacote contém apenas a referência. Não publique se conta, Worker, D1 ou KV divergirem.

Mantenha `workers.dev`, URLs de prévia e builds automáticos desligados. Não adicione rota pública, R2 ou integração com o App neste piloto. O GitHub Actions foi usado para uma conferência isolada, sem publicação ou artefato anexado; não há fluxo permanente de deploy pelo GitHub habilitado.

## Depois do deploy

Em **Deployments**, confira a nova versão ativa e registre a versão anterior se houver. Em **Settings**, confira D1/KV de homologação e a presença de `HOMO_ACESSO` sem revelar ou trocar seu valor. Em **Domains**, confira que o Worker continua sem endereço público ou prévias. Isso confirma a implantação, não a jornada do usuário.

Somente com acesso restrito aprovado, execute uma bateria curta: bloqueio sem credencial, cadastro e confirmação fictícios, login, trilha Free, envio, progresso, recuperação e logout. Registre separadamente o que passou e o que ficou indisponível. O modo `captura` guarda temporariamente mensagens de teste no KV; não comprova entrega externa. Não habilite SMTP real nesta etapa.

Meça o consumo agregado da conta no plano Free: linhas lidas/escritas no D1 e operações de KV separadamente, conforme `../AGENTS.md`. Evite varreduras, cargas e polling. Produção só avança com aprovação expressa.
