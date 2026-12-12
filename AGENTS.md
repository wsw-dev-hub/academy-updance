# AGENTS.md | Academy Up Dance

A Academy mantém a área de membros, trilhas, avaliações e administração. Alterações em cadastro, sessão, autorização e progresso devem ser coordenadas com App e Blog. Preserve identidades, papéis, regras de acesso aprovadas, fórmulas de XPE, empates e revisões. Valide que reenvios não duplicam progresso e que uma conta sem papel administrativo não ganha acesso ao painel. Separe sessões administrativas das de membros e não abra rotas de configuração administrativa na homologação pública.

Em mudanças de cadastro, confirmação e redefinição de senha, respeite o provedor já configurado no ambiente, use secrets de runtime e caixa exclusiva de teste. Uma resposta da API não comprova entrega. Ranking e históricos pesados devem ser carregados sob demanda; o perfil não deve recalcular ranking ao abrir.

## Responsabilidades e entrega
- **Coordenação:** confirme escopo, repositório, branch, ambiente e critérios de aceitação. Uma pessoa ou agente coordena a mudança e registra a decisão no PR.
- **Arquitetura:** documente contratos entre Academy, App e Blog, regras de acesso, compatibilidade de dados, dependências e reversão. Não introduza migrações implícitas nem dependência paga sem aprovação.
- **Design:** preserve a identidade visual Up Dance, use os componentes existentes e valide no celular e no desktop. Cubra teclado, foco, contraste e os estados vazio, carregando, sem acesso, erro e sucesso.
- **Desenvolvimento:** faça a menor mudança útil em branch própria, use o lockfile e os scripts reais do projeto, preserve compatibilidade e mantenha a autorização no servidor. Nunca registre senhas, tokens, cookies, dados de alunos ou credenciais em código, prompts, artefatos ou logs.
- **QA:** teste a jornada no navegador, inclusive negação de acesso, erro e regressão. Use somente usuários, admins, e-mails e progresso fictícios na homologação. Registre o que passou, o que não foi executado e os respectivos limites.
- **Infra e release:** valide o pacote sem publicar; na homologação, use D1 e KV isolados e credenciais de teste. Não expor APIs restritas numa URL pública; enquanto Zero Trust estiver fora do escopo, prefira testes locais. Produção só após evidências, aprovação do commit e plano de reversão. Não altere vínculos, rotas, secrets ou permissões no escuro nem rode deploy de produção para testar.

## Protocolo de atuação dos agentes de IA

Aplica-se à coordenação, arquitetura, design, desenvolvimento, QA e infraestrutura.

1. **Não presuma o que não foi confirmado.** Não complete requisitos, regras ou decisões por inferência a partir de semântica ou contexto. Se houver ambiguidade que mude como proceder, aponte o ponto exato e peça esclarecimento antes de executar.
2. **Pare se faltar um arquivo complementar necessário.** Interrompa o processamento da tarefa assim que identificar a falta, informe qual arquivo é necessário e aguarde o envio antes de retomar.
3. **Teste a consistência lógica.** Verifique lacunas, incompatibilidades, ambiguidades e regressões nas soluções propostas e nas alterações feitas. Só dispense a execução por instrução expressa do responsável para aquela tarefa. Registre o que foi testado, o que não foi executado e por quê; não trate verificação pendente como aprovada.
4. **Explique o escopo e os impactos.** Antes das instruções de implementação ou da resposta técnica, apresente um breve contexto do escopo. Para cada inserção ou alteração, identifique o que é afetado, como e com quais impactos positivos e negativos no escopo.
5. **Limite a leitura dos anexos ao escopo.** Use somente os trechos pertinentes para verificar se as implementações sugeridas foram aplicadas corretamente. Não examine ou reproduza conteúdo não necessário à verificação.

## Cloudflare Free e uso de IA
- D1: meça linhas lidas e escritas por jornada; use filtros seletivos, projeção, índice validado com EXPLAIN QUERY PLAN e paginação. Evite polling, leituras duplicadas e ranking carregado por padrão. Batch reduz chamadas, não necessariamente as linhas cobradas.
- KV: contabilize leituras, gravações, exclusões e listagens separadamente. Não varra todo o namespace para revogar as sessões de um usuário. Verifique invalidação entre hosts antes do piloto; cache público só para conteúdo público.
- Some o uso de todos os projetos e ambientes da mesma conta. Limites internos: projeção abaixo de 50% da franquia diária em cada métrica; ao atingir 50%, revise; a 75%, pause rotinas não essenciais; a 90%, suspenda piloto ou novos lotes. Não faça upgrade automático. Informe amostra, antes/depois, projeção e contenção no PR.
- Economize tokens: use o diff, arquivos pertinentes e evidências já registradas. Não releia todo o repositório, não repita as mesmas verificações em vários agentes e não acione ferramentas externas ou IA paga sem necessidade e aprovação. Registre um resumo reutilizável: decisão, testes, impactos e pendências.

## Regra de revisão
Um PR deve indicar escopo, jornada alterada, evidência de testes, efeito em segurança/D1/KV, compatibilidade e reversão. Estes papéis orientam quem executa o trabalho; o arquivo não cria agentes, não concede acesso e não dispara deploy.

## Homologação e liberação
Esta cópia pertence exclusivamente à homologação da Academy na conta original. Antes de alterar configuração, confirme o nome do Worker, a conta e os identificadores exclusivos dos bindings D1/KV. Não vincule R2, SSO, cookies, dados ou segredos de produção. Só publique no Worker isolado. A solicitação de homologação, um teste aprovado ou uma aprovação de PR não autoriza promoção: exija aprovação expressa para produção. Use uma instância por ambiente, não por teste. Execute localmente primeiro; execute em remoto apenas jornadas curtas dirigidas. Mantenha o orçamento agregado de D1 e KV e os limiares de pausa. Use captura de e-mails por padrão, com curto TTL, e SMTP somente com conta e caixa de teste exclusivas.

### Ferramentas de publicação
Não instalar nem executar o programa Wrangler em desenvolvimento, testes, CI ou deploy. O arquivo `wrangler.toml` é declarativo e pode ser lido pelo preparo. O fluxo previsto usa `cf` em modo pré-compilado no Cloudflare Workers Builds, exclusivamente na branch `homologacao`, quando a publicação estiver habilitada e autorizada. Não alterar a `main`, a conta de produção ou os Workers originais.

### Publicação automática da homologação
- A branch `homologacao` não usa GitHub Actions para este fluxo. Os testes e a publicação rodam no Cloudflare Workers Builds do Worker existente `academy-homologacao`.
- O painel usa `bash homologacao/workers-build.sh build` e `bash homologacao/workers-build.sh deploy`, com `UDX_HOMO_WORKER=academy-homologacao`. Previews desativadas. Não usar o programa Wrangler; `wrangler.toml` é apenas entrada declarativa do empacotador.
- `HOMO_ACESSO` é segredo de runtime no Worker de homologação, nunca no código nem nos logs. Mínimo de 10 caracteres neste ambiente; prefira uma senha exclusiva e aleatória. Não reusar credenciais, D1 ou KV reais. Manter endereço externo desligado até validar a proteção, e só abrir a rota desse Worker.
- Build/publicação não aplicam migrações nem inserem dados. Em testes remotos, usar dados fictícios, captura de e-mail e poucas requisições para preservar o plano Free.
