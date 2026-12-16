# Colocar em produção

Servidor Debian, gerido pelo Portainer, acessível só pelo Tailscale em `https://erp.seudominio.com.br` ([ADR 0027](adr/0027-producao-portainer-traefik.md)).

## 1. Publicar a primeira versão

```bash
git tag servidor-v0.1.0 && git push origin servidor-v0.1.0
```

O workflow `imagens` publica `clezarerp-api` e `clezarerp-db` no GHCR, e o app desktop como GitHub Release (o worker do WhatsApp tem repositório e stack próprios, [ADR 0031](adr/0031-worker-do-whatsapp-central.md)). O servidor precisa ter a mesma arquitetura do CI (x86-64).

## 2. Servidor

1. Instale o Docker e o Tailscale.
2. Permita que o Docker escute no IP do Tailscale mesmo se subir antes dele:
   `echo 'net.ipv4.ip_nonlocal_bind=1' | sudo tee /etc/sysctl.d/90-tailscale.conf && sudo sysctl --system`
3. Instale o Portainer, só no loopback:
   `docker run -d --name portainer --restart=unless-stopped -p 127.0.0.1:9443:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts`
4. Publique o Portainer na rede do Tailscale (ligue MagicDNS e HTTPS no painel do Tailscale):
   `tailscale serve --bg --https=9443 https+insecure://localhost:9443`
5. Crie logo o administrador do Portainer. Se demorar, ele se bloqueia e é preciso reiniciar o contêiner.
6. Depois que a stack estiver no ar, o Portainer pode responder num domínio próprio pelo Traefik. Crie o registro `A` (passo 3) e recrie o contêiner; os dados ficam no volume `portainer_data`. O `--trusted-origins` exige o `https://`.

```bash
sudo docker rm -f portainer
sudo docker run -d --name portainer --restart=unless-stopped --network clezar-erp_interna \
  -p 127.0.0.1:9443:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data \
  -l 'traefik.enable=true' \
  -l 'traefik.http.routers.portainer.rule=Host(`portainer.exemplo.com.br`)' \
  -l 'traefik.http.routers.portainer.entrypoints=https' \
  -l 'traefik.http.routers.portainer.tls.certresolver=cloudflare' \
  -l 'traefik.http.services.portainer.loadbalancer.server.port=9000' \
  portainer/portainer-ce:lts --http-enabled --trusted-origins=https://portainer.exemplo.com.br
```

## 3. Cloudflare

1. Registro DNS tipo **A**: `erp` → IP do servidor no Tailscale (`tailscale ip -4`), com o proxy **desligado** (nuvem cinza).
2. Token de API com o modelo **Edit zone DNS**, restrito à zona do domínio.

Alguns roteadores descartam respostas de DNS que apontam para faixas privadas. Se o nome não resolver num computador, use o DNS do Cloudflare nele.

## 4. Portainer

1. Em **Registries**, cadastre `ghcr.io` com um token do GitHub com `read:packages`.
2. **Stacks → Add stack → Repository**, com o nome `clezar-erp`, a URL do repositório, um token de leitura, o caminho `infra/compose.yaml` e, em **Repository reference**, `refs/heads/main` (vazio, o Portainer usaria a branch padrão, que é a `develop`).
3. Preencha as variáveis e guarde uma cópia num cofre de senhas:

| Variável | Valor |
|---|---|
| `VERSAO` | versão publicada, por exemplo `0.1.0` |
| `ERP_DOMINIO` | `erp.seudominio.com.br` |
| `TAILSCALE_IP` | `tailscale ip -4` |
| `ACME_EMAIL` | e-mail para avisos do Let's Encrypt |
| `CF_DNS_API_TOKEN` | token do passo 3 |
| `DB_OWNER_PASSWORD`, `DB_APP_PASSWORD` | senhas longas, **sem `;`** (entram na conexão do banco) |
| `JWT_KEY` | mínimo 32 caracteres (`openssl rand -base64 48`) |
| `BOOTSTRAP_LOGIN`, `BOOTSTRAP_SENHA`, `BOOTSTRAP_NOME` | primeiro administrador |

Opcionais, com o padrão entre parênteses:

| Variável | Para quê |
|---|---|
| `DNS_RESOLVERS` (`1.1.1.1:53,1.0.0.1:53`) | DNS que o Traefik consulta ao emitir o certificado |
| `APP_VERSAO_MINIMA` (vazio) | app desktop mais antigo que isto (ex.: `0.2.0`) fica bloqueado |
| `APP_LINK_DOWNLOAD` (vazio) | endereço `https` que o botão de baixar abre |
| `BACKUP_MANTER` (`14`) | quantos backups ficam no servidor (os de antes da subida e os diários, separados) |
| `BACKUP_DIAS` (`30`) | por quantos dias a cópia externa é mantida |
| `PULL_POLICY` (`always`) | `always` baixa as imagens a cada subida |
| `HTTPS_PORTA` (`443`) | porta do ERP; se mudar, o endereço no app leva `:porta` |
| `REGISTRO` (`ghcr.io/clezar-sistemas`) | de onde vêm as imagens |
| `LOG_NIVEL` (`Information`) | `Debug`, `Information`, `Warning` ou `Error` |
| `REDE_DO_WHATSAPP` (`interna`) | rede Docker compartilhada com o worker do WhatsApp |
| `ARMAZENAMENTO_PROVEDOR` e `R2_*` | R2 por variável, em vez de cadastrar na Administração |

Antes de subir a stack, crie a rede compartilhada com o worker do WhatsApp (uma vez, mesmo sem usar o WhatsApp):

```bash
docker network create interna
```

Para ligar o WhatsApp, suba a stack do worker na mesma rede (README do [whatsapp-worker](https://github.com/CharlesClezar/whatsapp-worker)), cadastre o ERP no painel dele com o endereço de retorno `http://clezarerp-api:8080` e preencha aqui `WHATSAPP_WORKER_URL=http://whatsapp-worker:3110` e `WHATSAPP_WORKER_SEGREDO` com a chave que o painel mostrou. Vindo do worker antigo: em cada número, **Desconectar** e depois **Conectar** (o QR é lido de novo), e apague o volume `clezar-erp_whatsapp_sessoes`, que ainda dá acesso às contas.

4. Depois de subir, `https://erp.seudominio.com.br/health/ready` deve responder num computador com Tailscale. O primeiro certificado pode levar um ou dois minutos.

## 5. Backup (antes de lançar o primeiro dado)

A stack já faz um backup por dia (`backup-diario`). Para ele também sair do servidor:

1. No Cloudflare R2, crie um bucket **privado**, só para backup, e um token de leitura e escrita restrito a ele.
2. Preencha na stack e atualize:

| Variável | Valor |
|---|---|
| `BACKUP_SENHA` | frase longa; guarde no cofre, sem ela a cópia não abre |
| `BACKUP_COPIA_PARA` | `r2:nome-do-bucket` |
| `BACKUP_R2_ENDPOINT` | `https://<conta>.r2.cloudflarestorage.com` |
| `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY` | o token do passo 1 |

3. Confira em **Containers → clezar-erp-backup-diario-1 → Logs** a linha "Cópia … enviada" e veja os arquivos no bucket.
4. Faça o teste de restauração de [backup.md](backup.md).

## 6. Atualizar

Só o que entra na `main` é publicado (o trabalho do dia fica na `develop`). Cada push na `main` publica as imagens (`latest` e `sha-<commit>`) e atualiza o servidor sozinho. Antes das migrations, o passo `backup` copia o banco e a pasta `dados` para o volume `backups` (os 14 mais recentes); se falhar, a atualização para.

Configure uma vez:

1. **Portainer → stack:** `VERSAO=latest`, ligue **Create a Webhook** e copie o endereço.
2. **Tailscale → Access controls:** acrescente `"tagOwners": { "tag:ci": ["autogroup:admin"] }`.
3. **Tailscale → Settings → OAuth clients:** crie um com a permissão **Auth Keys** (write) e a tag `tag:ci`.
4. **GitHub → repositório → Settings → Secrets and variables → Actions:** `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` e `PORTAINER_WEBHOOK`.

Sem os três segredos, as imagens são publicadas e o servidor não é tocado.

**Voltar atrás:** troque `VERSAO` pelo `sha-<commit>` anterior (ou uma versão `servidor-v*`) e atualize a stack. Se a versão nova mudou o banco, restaure também o backup:

```bash
sudo ls /var/lib/docker/volumes/clezar-erp_backups/_data
```

Use `scripts/restaurar-backup.sh db <arquivo>` com a API parada ([backup.md](backup.md)).

### Publicar a partir do Mac

Faz o mesmo sem o GitHub Actions (por exemplo, se ele estiver fora do ar ou, com o repositório privado, sem minutos). Precisa do Docker aberto, da rede Tailscale e da `main` limpa e igual à do GitHub.

Uma vez: dê ao `gh` o envio de pacotes e guarde o endereço do webhook (**Copy link** na stack).

```bash
gh auth refresh -h github.com -s write:packages
```

```bash
mkdir -p ~/.config/clezarerp && pbpaste > ~/.config/clezarerp/webhook && chmod 600 ~/.config/clezarerp/webhook
```

Depois, a cada publicação:

```bash
scripts/publicar.sh
```

## 7. Aplicativo

Gere a versão e publique o instalador como em [desktop-release.md](desktop-release.md). Em cada computador, instale: o app já abre apontado para a produção (`servidorDoApp` em `desktop/src/main/servidor.ts`). O usuário não vê nem troca o endereço; para outro, gere o build com `MAIN_VITE_SERVIDOR_PADRAO`.

## 8. Dados

Antes de qualquer imagem, cadastre o **Cloudflare R2** em Administração → Integrações: sem ele o envio é recusado ([ADR 0008](adr/0008-armazenamento-de-imagens.md)).

Cadastre a empresa, os usuários, as contas bancárias (com o saldo de hoje), os meios de pagamento e as categorias. Depois, traga os produtos em Estoque → Criar produtos em lote → Importar planilha (com o saldo contado, sem as peças que estão com revendedores).

Clientes, revendedores, contas, fichas e encomendas em aberto são lançados pelas telas do sistema.
