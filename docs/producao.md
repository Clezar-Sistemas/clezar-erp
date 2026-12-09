# Colocar em produção (mini PC)

Passos que precisam do mini PC e das suas senhas.

## 1. Servidor
1. Instale o Docker e o Tailscale, e clone o repositório.
2. `cp infra/.env.example infra/.env` e preencha as senhas, a `JWT_KEY` e o primeiro administrador (`BOOTSTRAP_*`). Guarde o arquivo num cofre de senhas.
3. `docker compose --env-file infra/.env -f infra/compose.yaml up -d --build`
4. `curl http://127.0.0.1:8080/health/ready` deve responder; publique com `tailscale serve --bg 8080`.

## 2. Backup (antes de lançar o primeiro dado)
1. Crie `infra/backup.env` com `BACKUP_SENHA` e `BACKUP_COPIA_PARA` (disco externo ou nuvem via rclone).
2. `set -a; . infra/backup.env; set +a; scripts/backup.sh && scripts/testar-restauracao.sh`
3. `scripts/agendar-backup.sh`

Detalhes e restauração em [backup.md](backup.md).

## 3. Aplicativo
Gere a versão e publique o instalador como em [desktop-release.md](desktop-release.md); copie os arquivos do release para `infra/updates/`. Em cada computador, instale e informe o endereço do Tailscale.

## 4. Dados
Cadastre a empresa, os usuários, as contas bancárias (com o saldo de hoje), os meios de pagamento e as categorias. Depois, nesta ordem:
1. Estoque → Importar produtos (com o saldo contado, sem as peças que estão com revendedores).
2. Estoque → Carga inicial: clientes, revendedores, contas a receber, contas a pagar, fichas abertas e encomendas.

Use "Conferir" antes de "Importar"; cada planilha entra por inteiro ou não entra.
