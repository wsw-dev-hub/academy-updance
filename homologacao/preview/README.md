# Verificação offline: Worker Preview da Academy

Esta pasta valida um pacote exclusivo de **Worker Preview** cujo Worker pai é `academy`. Não é um pacote de produção ou um workflow de publicação. A configuração declarativa existente, o runtime da aplicação e os workflows anteriores não são alterados.

Em um checkout limpo da mudança, com Node.js e Python 3.11+, instale somente as dependências do lockfile, sem scripts de instalação:

```bash
npm ci --ignore-scripts --no-audit --no-fund
bash homologacao/preview/check-offline.sh
```

A verificação produz arquivos temporários e os apaga ao sair. Ela compila o código sem credenciais Cloudflare, confirma o manifesto de Preview, exige D1/KV de teste, mantém e-mail em captura e testa que a operação de criação de versão normal é recusada em simulação. Sem Wrangler, sem gatilhos e sem envio remoto. O domínio `.invalid` é intencional e não autoriza acesso real.

## Critérios antes de uma publicação futura

- Aprovar a origem exata e uma proteção restrita **aos Previews** antes de associar dados copiados. Não reaproveitar senha de produção, expor arquivos estáticos sem portaria ou habilitar builds para todas as branches.
- Confirmar D1 e KV de teste, ausência de rotas ou gatilhos de produção e e-mail em captura. Registrar o estado da versão ativa e das rotas do Worker principal antes e depois.
- Usar apenas uma operação própria de Worker Preview, depois de validar o acesso disponível. Esta verificação não autoriza mudar o painel, ativar uma versão, publicar o Preview nem abrir sua URL.
