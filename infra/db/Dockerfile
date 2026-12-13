# Postgres de produção com o script que cria o papel da aplicação já dentro da imagem:
# numa stack do Portainer vinda do Git não dá para montar o arquivo por caminho relativo (ADR 0027).
FROM postgres:16-alpine
COPY --chmod=755 init-roles.sh /docker-entrypoint-initdb.d/init-roles.sh
