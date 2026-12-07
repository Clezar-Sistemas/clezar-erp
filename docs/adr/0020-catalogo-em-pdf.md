# 0020 — Catálogo em PDF

**Status:** aceita

## Contexto
A empresa vende por um catálogo em PDF (capa, tamanhos, como pedir e produtos por categoria, com botão de pedido pelo WhatsApp). Cada empresa quer o seu desenho.

## Decisão
- **O catálogo é gerado pelo sistema**, sem ferramenta de terceiros para o desenho.
- **Editor livre próprio** no desktop (arrastar, redimensionar, girar, camadas), com modelos salvos por empresa. A mesma página que aparece no editor é a que vira PDF (impressão do próprio Electron), então não há diferença entre os dois. Uma biblioteca aberta pode cuidar só dos gestos de arrastar e redimensionar.
- **Desenhar livre, repetir automático:** páginas fixas são livres; o cartão do produto é desenhado uma vez; a página de produtos define cabeçalho, rodapé e a área dos cartões (colunas × linhas), e o sistema cria quantas páginas forem precisas.
- **Gerar catálogo** é uma operação em Produtos: escolhe o modelo e o recorte (categorias, produtos soltos, coleção etc.).
- **Dados que o catálogo usa:**
  - Empresa: logo e cor (já existiam), mais WhatsApp, Instagram e endereço.
  - Selos: cadastro por empresa (nome e imagem opcional), ligados a quantos produtos se quiser (ex.: "Brilha no escuro").
  - Produto: foto principal, nome, referência, preços, categoria e tamanhos da grade.

## Entregas
1. Dados: contatos da empresa, selos e vínculo com o produto.
2. Formato do modelo, geração do PDF com o modelo pronto e "Gerar catálogo".
3. Editor das páginas fixas.
4. Editor do cartão e da página de produtos.
5. Acabamentos: guias, desfazer, copiar e colar, duplicar modelos.

## Consequências
- O editor livre é bem mais trabalho que um modelo com opções; foi escolha consciente.
- A imagem do selo segue o ADR 0008 (armazenamento, chave com prefixo da empresa, até 512 KB).
