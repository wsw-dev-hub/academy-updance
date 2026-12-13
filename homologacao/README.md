# Academy Up Dance: guia de homologação por Worker Preview

**Escopo:** `wsw-dev-hub/academy-updance`, branch `homologacao`, com um **Worker Preview** sob o Worker existente `academy`. A branch `main`, o GitHub Pages e a versão, rotas, vínculos e tráfego de produção ficam fora do escopo. O fluxo anterior de envio de versão inativa ao Worker `academy-homologacao` não é o caminho desta etapa. Não reative seus agendamentos.

## 1. Preparar e testar sem publicar

Use um checkout limpo da mudança de Preview do [PR #10](https://github.com/wsw-dev-hub/academy-updance/pull/10), com Node.js, npm, Bash e Python 3.11 ou posterior. Na raiz:

```bash
npm ci --ignore-scripts --no-audit --no-fund
bash homologacao/preview/check-offline.sh
```

O teste monta o pacote em diretório temporário, verifica que ele é exclusivo de Preview e confirma que a operação de criação de uma versão normal recusa esse pacote. Verifica também D1/KV de teste, portaria para arquivos estáticos e e-mail em captura. O endereço `.invalid` é só para a simulação. Resultado local não confirma acesso remoto, execução no Worker ou publicação. `wrangler.toml` é declarativo; não instale nem execute o programa Wrangler.

## 2. Confirmar as condições do Preview

- Confira o nome do Preview, a origem exata e o vínculo GitHub–Cloudflare existente. Verifique se há um disparo restrito ao Preview escolhido, sem reativar builds para todas as branches. Não solicite, crie ou reutilize tokens para este fluxo. Se a integração existente não atender, registre o bloqueio e continue as verificações locais.
- Reaproveite D1 e KV de teste já existentes. Não repita a importação nem associe D1, KV, R2, SSO ou rotas de produção. Antes de ligar o clone com dados reais, confirme que a proteção vale só para o Preview e bloqueia acesso não autorizado também em arquivos e APIs. Um link diferente ou `noindex` não restringe acesso. Não exponha dados de alunos neste repositório.
- Deixe o e-mail em captura. SMTP real e integração com App não são parte desta primeira validação do Preview. Não inclua valores de senhas, chaves, cookies ou dados pessoais em código, PR, logs ou artefatos.
- Registre a versão ativa de produção e confira antes e depois de qualquer publicação autorizada que versão, rotas, vínculos e tráfego de produção continuam intactos. Uma publicação de Preview não autoriza promoção.

## 3. Validar no navegador depois de publicar

Em acesso restrito, valide primeiro a negação sem sessão (página, arquivos e APIs). Depois confira login, trilha Free, progresso, saída e nova negação após logout. Use dados fictícios nas verificações gerais. Um piloto restrito com registros existentes segue a autorização específica do responsável; não identifique contas, e-mails ou progresso no PR. E-mail em captura não comprova entrega externa.

Meça linhas lidas e escritas no D1 e operações de KV separadamente, conforme o orçamento descrito no [AGENTS.md](../AGENTS.md). Evite varreduras, cargas globais e polling. Se o Preview falhar, não corrija em produção: suspenda o teste e use a reversão do próprio Preview, preservando a versão ativa.

## Coordenação e registro

- Coordenação confirma escopo, responsáveis, dependências, aprovações e próximos passos. Arquitetura e desenvolvimento verificam vínculos e consequências da mudança; design confere a jornada; QA e release conferem evidências, acesso e reversão. Informe início, conclusão e bloqueio de cada frente delegada.
- Antes de alterar, confira arquivos pertinentes, riscos e testes de consistência. Se faltar um insumo ou houver ambiguidade que mude a execução, explicite o ponto e avance só nas etapas independentes. Compare propostas com os mesmos critérios e versões; valide as divergências com a menor verificação segura.
- No PR, registre commit, ambiente, impacto, medidas tomadas, testes executados e não executados, reversão e a próxima decisão. Continue sem pedir nova aprovação para etapas já autorizadas; não altere regras nem promova para produção sem aprovação expressa. Acione intervenção manual somente na falta de uma alternativa segura e autorizada.
- As referências ao Worker isolado e ao deploy antigo ainda presentes na seção de liberação do `AGENTS.md` são do fluxo anterior. A revisão desse arquivo é separada desta guia; nenhuma dessas referências deve ser usada para disparar a publicação do Preview.
