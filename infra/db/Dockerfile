# Postgres de produção com o script que cria o papel da aplicação já dentro da imagem:
# numa stack do Portainer vinda do Git não dá para montar o arquivo por caminho relativo (ADR 0027).
FROM postgres:16-alpine
# Para a cópia cifrada do backup fora do servidor.
RUN apk add --no-cache openssl rclone
COPY --chmod=755 init-roles.sh /docker-entrypoint-initdb.d/init-roles.sh
# Usado pelo passo `backup` da stack, na mesma imagem para o pg_dump ser sempre da versão do servidor.
COPY --chmod=755 backup-antes-de-migrar.sh /usr/local/bin/backup-antes-de-migrar
COPY --chmod=755 backup-diario.sh /usr/local/bin/backup-diario
