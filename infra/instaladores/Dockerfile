# Instaladores do desktop, levados ao servidor pela própria stack (ADR 0028). scripts/publicar.sh põe os arquivos em arquivos/.
FROM alpine:3.22
COPY --chmod=755 publicar.sh /usr/local/bin/publicar
COPY arquivos/ /instaladores/
ENTRYPOINT ["publicar"]
