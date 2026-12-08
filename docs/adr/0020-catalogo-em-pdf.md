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
- **Modelo** é um documento JSON com versão, guardado em `jsonb` (`modelos_de_catalogo`). A API não interpreta o desenho: só exige um objeto de até 3 MB. Quem entende o formato é o desktop (`features/estoque/catalogo/modelo.ts`).
- **Imagens do modelo** seguem o ADR 0008: o documento guarda a chave e a API devolve o mapa chave → URL (até 3 MB cada).
- **Recorte do catálogo:** `POST /api/catalogo/dados` recebe categorias, coleções, produtos e "só com estoque" e devolve a empresa e os produtos ativos agrupados em seções.
- **Modelo pronto do sistema** vive no desktop (`modeloPadrao.ts`): serve para gerar sem montar nada e como ponto de partida de um modelo novo.
- **PDF:** o desktop monta as páginas em milímetros e o processo principal do Electron imprime (`printToPDF`) e salva onde a pessoa escolher.

## Editor
O editor é uma ferramenta de desenho, com a referência visual do restante do aplicativo (codexrui.com):
- **Áreas:** barra superior (voltar, nome, estado de salvamento, desfazer, zoom), ferramentas, páginas em miniatura, prancheta e painel com abas Propriedades e Camadas. Cada área é um arquivo; o estado fica em `useEditor`, os gestos do mouse em `canvas/useGestos` e as mudanças no documento em `documento.ts`, sem tela.
- **Zoom** muda só a visão; o modelo continua em milímetros.
- **Formato:** entraram linha, seta, polígono, estrela, elipse e desenho à mão (SVG, imprime em vetor), opacidade, camadas com nome, ocultas e bloqueadas, grupos e "por cima dos cartões". Tudo opcional: modelos antigos abrem e desenham igual, então a versão do formato continua 1.
- **Grupos** são um identificador comum nos elementos, sem grupo dentro de grupo.
- **Fora por enquanto:** curvas de Bézier com alças, recorte livre de imagem, réguas.

## Consequências
- O editor livre é bem mais trabalho que um modelo com opções; foi escolha consciente.
- A imagem do selo segue o ADR 0008 (armazenamento, chave com prefixo da empresa, até 512 KB).
- O PDF só é gerado pelo desktop; a API não desenha páginas.

## Exportar e importar modelo

O modelo sai da lista como um arquivo JSON (`tipo: "clezarerp/modelo-de-catalogo"`, nome, documento e as imagens em base64) e entra em qualquer empresa como um modelo novo: as imagens são enviadas de novo e ganham chaves da empresa que importou. Como o desktop não baixa imagens por conta própria (CSP), a API entrega os arquivos em `GET /api/modelos-de-catalogo/{id}/imagens`, só com chaves da empresa atual.

"Exportar para IA" gera um texto com o formato e um exemplo, sem as imagens; a resposta da IA entra pelo mesmo "Importar". O que vem de fora é conferido no desktop (`catalogo/arquivo/formato.ts`) antes de virar modelo. Campo novo no formato precisa entrar nessa conferência, senão se perde na importação.

## Tamanhos, páginas por categoria e prévia

- O quadro de tamanhos guarda os grupos escolhidos (título e lista de tamanhos), copiados das grades: o modelo continua valendo em outra empresa, mas mudar a grade depois não muda o modelo. Sem grupos, mostra os tamanhos dos produtos; na página de uma categoria, os dela.
- Uma página fixa pode entrar antes de uma categoria (`antesDaCategoria`, pelo caminho do nome; vale para as subcategorias). Fica de fora quando a categoria não está no catálogo.
- "Gerar catálogo" monta a prévia sozinho a cada escolha; não há botão de prévia.
- O índice guarda as escolhas no elemento (`indice`): estilo, colunas, nomes, número da página, cores e categorias escondidas.
- Itens escritos do índice (`escritos`) apontam uma página do modelo ou um número de página; destino que não está no catálogo omite o item.

## Mais personalização (links, aparência, folha e fontes)

Tudo entrou como campo opcional: a versão do formato continua 1 e modelo antigo desenha igual.

- **Links:** qualquer elemento (menos o índice, que já tem os seus) leva ao WhatsApp, ao Instagram, a um endereço da web ou a uma página do modelo. Só `http`/`https`, porque o modelo pode vir de um arquivo importado.
- **Aparência:** caixas do quadro de tamanhos, selos, cor fixa por categoria (vale para as subcategorias).
- **Cartão:** tamanhos sem estoque riscados ou escondidos; outras fotos do produto (`outrasFotos`).
- **Ordem dos produtos:** escolhida ao gerar, como o preço (não é do modelo).
- **Formato da folha:** `folha` no documento (A4 é o padrão). Trocar no editor reposiciona o que está nas páginas.
- **Fontes da empresa:** o arquivo vai **dentro do documento** em base64 (até 3 de 700 KB; o limite do documento subiu para 3 MB) e a CSP passou a aceitar `font-src data:`. Guardar no armazenamento de imagens exigiria CORS no R2 e uma segunda leva de arquivos na exportação; embutida, a fonte acompanha o modelo sozinha. A empresa responde pela licença da fonte que envia.
