# 0020 — Catálogo em PDF

**Status:** aceita

## Contexto
A empresa vende por um catálogo em PDF (capa, tamanhos, como pedir e produtos por categoria, com botão de pedido pelo WhatsApp). Cada empresa quer o seu desenho.

## Decisão
- **O catálogo é gerado pelo sistema**, sem ferramenta de terceiros para o desenho.
- **Editor livre próprio** no desktop (arrastar, redimensionar, girar, camadas), com modelos salvos por empresa. A mesma página que aparece no editor é a que vira PDF (impressão do próprio Electron), então não há diferença entre os dois. Os gestos (arrastar, redimensionar, girar, grudar nas guias) são código nosso, sem biblioteca.
- **Desenhar livre, repetir automático:** páginas fixas são livres; o cartão do produto é desenhado uma vez; a página de produtos define cabeçalho, rodapé e a área dos cartões (colunas × linhas), e o sistema cria quantas páginas forem precisas.
- **Gerar catálogo** é uma operação em Produtos: escolhe o modelo e o recorte (categorias, produtos soltos, coleção etc.).
- **Dados que o catálogo usa:**
  - Empresa: logo e cor (já existiam), mais WhatsApp, Instagram e endereço.
  - Selos: cadastro por empresa (nome e imagem opcional), ligados a quantos produtos se quiser (ex.: "Brilha no escuro").
  - Produto: foto principal, nome, referência, preços, categoria e tamanhos da grade.

## Como ficou
- **Modelo** é um documento JSON com versão, guardado em `jsonb` (`modelos_de_catalogo`). A API não interpreta o desenho: só exige um objeto de até 512 KB. Quem entende o formato é o desktop (`features/estoque/catalogo/modelo.ts`).
- **Imagens do modelo** seguem o ADR 0008: o documento guarda a chave e a API devolve o mapa chave → URL (até 3 MB cada).
- **Recorte do catálogo:** `POST /api/catalogo/dados` recebe categorias, coleções, produtos e "só com estoque" e devolve a empresa e os produtos ativos agrupados em seções.
- **Modelo pronto do sistema** vive no desktop (`modeloPadrao.ts`): serve para gerar sem montar nada e como ponto de partida de um modelo novo.
- **PDF:** o desktop monta as páginas em milímetros e o processo principal do Electron imprime (`printToPDF`) e salva onde a pessoa escolher.

## Consequências
- O editor livre é bem mais trabalho que um modelo com opções; foi escolha consciente.
- A imagem do selo segue o ADR 0008 (armazenamento, chave com prefixo da empresa, até 512 KB).
- O PDF só é gerado pelo desktop; a API não desenha páginas.
