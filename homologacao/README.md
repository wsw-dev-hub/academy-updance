# Academy Up Dance: guia de homologação

Este guia vale para a branch `homologacao` e o Worker de homologação já existente da Academy. Produção, incluindo `main`, GitHub Pages, banco, rotas e tráfego, fica fora do escopo. Antes de propor um novo recurso, verifique se o D1 e o KV dedicados já existentes atendem à tarefa. Não repita a importação de dados sem necessidade.

## Preparar e verificar sem publicar

Na raiz de um checkout limpo, use Node.js 24.24.0, npm, Bash e Python 3.11 ou posterior. Rode a conferência sem credenciais da Cloudflare no ambiente:

```bash
WORKERS_CI=1 WORKERS_CI_BRANCH=homologacao UDX_HOMO_WORKER=academy-homologacao bash homologacao/workers-build.sh build
```

O script instala as dependências do lockfile, executa os testes de homologação, compila o pacote e roda uma simulação de publicação. O `wrangler.toml` é apenas configuração declarativa; não instale nem execute o programa Wrangler. Simulação bem-sucedida não confirma permissão remota, envio de versão ou publicação.

## Usar credenciais somente quando indispensáveis

Antes de solicitar um token ou uma credencial, confirme que a etapa realmente exige esse acesso. Procure primeiro conexões e credenciais existentes nas fontes autorizadas. Verifique projeto, ambiente, validade e permissões pelo meio menos invasivo, sem ler nem expor valores quando os metadados bastarem. Reutilize somente o acesso dedicado e adequado ao escopo.

Se não houver acesso utilizável ou o valor protegido não puder ser recuperado por um canal autorizado, descreva o bloqueio e peça só a ação mínima necessária, por canal seguro. Não coloque valores no repositório, em PRs, no chat ou nos logs. Não repita verificações sem evidência nova e mantenha em andamento as etapas que não dependem desse acesso.

## Enviar uma versão não é ativá-la

Os workflows pontuais da Academy no GitHub Actions separam o diagnóstico da sessão de upload do envio de uma **versão inativa** de homologação. O envio usa a revisão do ambiente protegido. Não há ativação automática nesses workflows. Confira a branch, o commit, o Worker e os vínculos dedicados antes de qualquer envio. A prova da sessão de upload confirma somente a abertura dessa sessão; não comprova a criação da versão.

Se o envio autorizado for concluído, confira a versão no painel da Cloudflare e confirme que a versão servida e o tráfego não mudaram. Não abra rota pública, prévia ou acesso a R2 como parte do envio. Ativação, rota privada e teste no navegador são etapas separadas e não decorrem da aprovação do PR ou do envio.

## Validar a homologação ativa

Somente após autorização e confirmação da rota restrita, valide a negação de acesso sem credencial, o login, a trilha, o progresso e o logout. Use dados fictícios conforme o [AGENTS.md](../AGENTS.md) nas jornadas gerais. Este guia público não autoriza, por si só, testes com contas existentes; pilotos restritos com escopo próprio devem ser tratados separadamente e não devem identificar usuários neste repositório.

Mantenha e-mails em captura. Uma resposta da API não comprova entrega externa. Não habilite SMTP real, R2 privado ou integração com o App nesta etapa.

Registre no PR responsável, commit, ambiente, verificações realizadas, pendências e reversão. Meça linhas lidas e escritas no D1 e operações no KV conforme o orçamento descrito no [AGENTS.md](../AGENTS.md). Evite varreduras, cargas globais e polling. Nenhum teste de homologação autoriza promoção para produção.
