# Backup e restauração

O que precisa de cópia (tudo no mini PC de produção, `infra/compose.yaml`):

| O quê | Onde | Se perder |
|---|---|---|
| Banco `clezar` | volume `pgdata` | perde todos os dados do negócio |
| Chaves de proteção, lista de bancos e, sem R2, as fotos de produto | volume `dados` | os segredos das integrações viram "não preenchidos"; sem R2, as fotos somem |
| Sessões do WhatsApp | volume `whatsapp_sessoes` | é preciso ler o QR de novo em cada número (equivalem a estar logado: trate como segredo) |
| `infra/.env` | arquivo | senhas do banco e `JWT_KEY` (guarde num cofre de senhas, não junto do backup) |

## Fazer o backup

```bash
BACKUP_SENHA='uma-frase-longa' scripts/backup.sh /caminho/dos/backups
```

Gera `clezar-db-*.dump` (formato custom do `pg_dump`) e um `.tar.gz` por volume, cifrados com AES-256 quando `BACKUP_SENHA` está definida. Mantém 14 dias (`BACKUP_DIAS`).
Com `BACKUP_COPIA_PARA`, grava uma segunda cópia fora do disco (pasta ou destino do rclone). `scripts/agendar-backup.sh` agenda o backup diário e o teste de restauração semanal; guarde a senha do backup fora do mini PC.

## Restaurar

```bash
docker compose --env-file infra/.env -f infra/compose.yaml stop api whatsapp-worker
BACKUP_SENHA='...' scripts/restaurar-backup.sh db backups/clezar-db-AAAAMMDD-HHMMSS.dump.enc
BACKUP_SENHA='...' scripts/restaurar-backup.sh volume dados backups/clezar-dados-AAAAMMDD-HHMMSS.tar.gz.enc
docker compose --env-file infra/.env -f infra/compose.yaml up -d
```

## Teste de restauração (faça uma vez e repita a cada trimestre)

Um backup que nunca foi restaurado não é backup. `scripts/testar-restauracao.sh` faz a conferência automática num Postgres descartável. A cada trimestre, confira também à mão, num computador à parte (ou num projeto compose com outro nome, para não tocar na produção):
1. Suba o compose com senhas de teste e restaure o dump mais recente.
2. Entre com um usuário real, abra uma venda e um título e confira se os dados batem.
3. Anote a data e quanto tempo levou.
