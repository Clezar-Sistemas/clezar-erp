#!/bin/sh
# Passo `instaladores` da stack: copia o app desktop desta imagem para a pasta que a API serve em /updates.
set -eu

destino="${1:-/destino}"
cd "${ORIGEM:-/instaladores}"

# Imagem ainda sem app (antes da primeira publicação): não mexe no que já está na pasta.
ls latest*.yml >/dev/null 2>&1 || { echo "Nenhum instalador nesta imagem."; exit 0; }

# Cada arquivo entra por .parcial + mv, para o app nunca baixar um pela metade.
copiar() {
  cp "$1" "$destino/.$2.parcial"
  chmod 644 "$destino/.$2.parcial"
  mv "$destino/.$2.parcial" "$destino/$2"
}

for arquivo in *.zip *.exe *.blockmap; do
  [ -e "$arquivo" ] && copiar "$arquivo" "$arquivo"
done
# O .dmg da primeira instalação tem nome fixo, para o link de download não mudar.
for arquivo in *.dmg; do
  [ -e "$arquivo" ] && copiar "$arquivo" ClezarERP.dmg
done
# Os índices por último: só apontam para arquivos que já chegaram.
for arquivo in latest*.yml; do
  [ -e "$arquivo" ] && copiar "$arquivo" "$arquivo"
done

# Versões anteriores do app (só arquivos com o nome dele).
for arquivo in "$destino"/ClezarERP*; do
  nome="${arquivo##*/}"
  [ -e "$arquivo" ] && [ "$nome" != ClezarERP.dmg ] && [ ! -e "$nome" ] && rm -f "$arquivo"
done
echo "Instaladores publicados."
