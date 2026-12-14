# 0027 — Produção com Portainer, domínio próprio e acesso só pelo Tailscale

**Status:** aceita

## Contexto
O ERP é de uso próprio e não deve ficar exposto na internet. O servidor é um Debian acessado por Tailscale. Queremos um endereço no domínio próprio (DNS no Cloudflare) e trocar de versão sem compilar no servidor.

## Decisão
- O Portainer sobe a stack a partir de `infra/compose.yaml` deste repositório. Segredos e versão ficam nas variáveis da stack.
- O CI publica as imagens (API, banco e worker) no GHCR a cada push na `main` e a cada tag `servidor-v*`. No push na `main`, chama o webhook da stack (hoje o CI roda no Mac: ADR 0029).
- A cada subida, um passo da stack copia o banco e a pasta `dados` antes das migrations.
- O domínio tem um registro A, sem proxy do Cloudflare, apontando para o IP do Tailscale do servidor.
- O Traefik escuta só nesse IP e obtém o certificado por desafio DNS no Cloudflare. Substitui o Tailscale Serve para a API.

## Consequências
- Mantém o ADR 0001: nenhuma porta aberta na internet, e cada computador precisa do Tailscale.
- O nome do domínio aparece nos registros públicos de certificados (Certificate Transparency) e o DNS revela o IP do Tailscale, que não é alcançável de fora.
- O Traefik lê o socket do Docker (somente leitura), o que equivale a ver a configuração de todos os contêineres.
- Todo merge na `main` chega à produção, com mudanças de banco incluídas. Voltar atrás pede a imagem `sha-` anterior e, se o banco mudou, o backup.
- O backup automático fica no mesmo disco: não substitui a cópia externa.
- O CI alcança o Portainer pelo Tailscale do executor (ADR 0029).
