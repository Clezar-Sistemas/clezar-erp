#!/bin/sh
# Passo `backup` da stack: roda a cada subida, antes das migrations (ADR 0027). Se falhar, a atualização para aqui.
# Grava o banco e o volume `dados` (chaves que decifram os segredos das integrações) no volume `backups`.
set -eu

carimbo="$(date +%Y%m%d-%H%M%S)"
manter="${BACKUP_MANTER:-14}"
umask 077

# Escreve em .parcial e só então renomeia: um backup interrompido nunca parece completo.
pg_dump -h db -U clezar_owner -d clezar --format=custom --file="/backups/db-$carimbo.parcial"
mv "/backups/db-$carimbo.parcial" "/backups/db-$carimbo.dump"
tar -C /dados -czf "/backups/dados-$carimbo.parcial" .
mv "/backups/dados-$carimbo.parcial" "/backups/dados-$carimbo.tar.gz"

for prefixo in db dados; do
  # Os nomes vêm deste script (sem espaços); ficam os mais recentes.
  ls -1t /backups/"$prefixo"-* | tail -n +$((manter + 1)) | xargs -r rm -f
done
echo "Backup $carimbo gravado."
