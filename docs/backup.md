# Backup e restauração

O que precisa de cópia (tudo no mini PC de produção, `infra/compose.yaml`):

| O quê | Onde | Se perder |
|---|---|---|
| Banco `clezar` | volume `pgdata` | perde todos os dados do negócio |
| Chaves de proteção e lista de bancos | volume `dados` | os segredos das integrações (inclusive o R2) viram "não preenchidos" |
| Cadastro e sessões do WhatsApp | stack do worker (não é do ERP) | ver o [whatsapp-worker](https://github.com/CharlesClezar/whatsapp-worker) |
| Variáveis da stack | Portainer | senhas do banco e `JWT_KEY` (guarde num cofre de senhas, não junto do backup) |

## Backup automático antes de cada atualização

O passo `backup` da stack grava o banco e o volume `dados` no volume `backups` antes das migrations ([producao.md](producao.md)). Fica no mesmo disco do servidor: a cópia externa continua sendo a de baixo.

## Backup diário e cópia fora do servidor

O serviço `backup-diario` da stack grava o banco e o volume `dados` uma vez por dia em `backups/diario`. Com `BACKUP_COPIA_PARA` preenchida, envia também uma cópia cifrada com `BACKUP_SENHA` para fora (R2: passo 5 de [producao.md](producao.md)) e apaga lá as com mais de `BACKUP_DIAS`. Se falhar, tenta de novo a cada hora e o erro fica nos logs do contêiner; não há aviso ativo, então confira de tempos em tempos.

Para restaurar, baixe os dois arquivos `.enc` do bucket e use os comandos abaixo.

## Fazer o backup à mão

Opcional, de um clone do repositório no servidor:

```bash
BACKUP_SENHA='uma-frase-longa' scripts/backup.sh /caminho/dos/backups
```

Gera `clezar-db-*.dump` (formato custom do `pg_dump`) e um `.tar.gz` por volume, cifrados com AES-256 quando `BACKUP_SENHA` está definida. Mantém 14 dias (`BACKUP_DIAS`).
Com `BACKUP_COPIA_PARA`, grava uma segunda cópia fora do disco (pasta ou destino do rclone). `scripts/agendar-backup.sh` agenda o backup diário e o teste de restauração semanal; guarde a senha do backup fora do mini PC.

## Restaurar

```bash
# antes, pare os contêineres da API e do worker no Portainer
BACKUP_SENHA='...' scripts/restaurar-backup.sh db backups/clezar-db-AAAAMMDD-HHMMSS.dump.enc
BACKUP_SENHA='...' scripts/restaurar-backup.sh volume dados backups/clezar-dados-AAAAMMDD-HHMMSS.tar.gz.enc
# depois, inicie-os de novo no Portainer
```

## Teste de restauração (faça uma vez e repita a cada trimestre)

Um backup que nunca foi restaurado não é backup. `scripts/testar-restauracao.sh` faz a conferência automática num Postgres descartável. A cada trimestre, confira também à mão, num computador à parte (ou num projeto compose com outro nome, para não tocar na produção):
1. Suba o compose com senhas de teste e restaure o dump mais recente.
2. Entre com um usuário real, abra uma venda e um título e confira se os dados batem.
3. Anote a data e quanto tempo levou.
