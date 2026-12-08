import { CAMPOS, FONTES, FORMATOS_DE_FOLHA, papelDe, type Documento } from "../modelo";
import { FAMILIA_PROPRIA } from "../fontes";
import { TIPO_DO_ARQUIVO, TIPOS_DE_ELEMENTO, trocarImagens } from "./formato";

/** O que cada tipo de elemento faz. Um tipo novo sem descrição aqui não compila. */
const TIPOS: Record<(typeof TIPOS_DE_ELEMENTO)[number], string> = {
  texto: "texto; usa `texto`, `fonte`, `tamanho`, `cor`, `negrito`, `italico`, `sublinhado`, `alinhamento` (left, center, right), `centrado` (meio na vertical), `entrelinha`, `espacamento`; aceita `fundo` e `raio`; no cartão, texto com {produto.tamanhos} aceita `semEstoque`: riscar ou esconder",
  forma: "retângulo (`fundo`, `borda`, `espessura`, `raio`; raio grande vira pílula); `forma`: elipse, poligono ou estrela, com `lados`",
  linha: "linha horizontal no meio da caixa (gire com `rotacao`); `borda` é a cor, `espessura`, `tracejado`, `pontaInicial` e `pontaFinal`: seta",
  desenho: "traço livre: `pontos` como pares [x, y] de 0 a 1 dentro da caixa, `fechado`, `curvo`, `borda`, `fundo` (só se fechado)",
  imagem: '`origem`: "logo" (logo da empresa), "foto" (foto do produto, só no cartão) ou "arquivo" (a pessoa escolhe depois, no editor); `ajuste`: contain ou cover; `raio`; com "foto", `numeroDaFoto` (2, 3…) mostra outra foto do produto',
  botao: "botão; sem `link` abre o WhatsApp; usa `texto`, `mensagem` (pode ter campos), `fundo`, `cor`, `raio`, `fonte`, `tamanho`, `negrito`",
  selos: 'os selos do produto (só no cartão); `tamanho`, `cor`, `fundo`, `borda`, `raio`, `alinhamento` e, em `selo`: { "mostrar": "nome" ou "imagem", "deitado" }',
  tamanhos: 'quadro de tamanhos; `grupos`: lista de { "titulo", "tamanhos": ["P", "M"] } para escolher o que aparece (sem `grupos`, o sistema põe os dos produtos); `tamanho`, `fonte`, `negrito`, `cor` (do título) e, em `quadro`: { "cores": lista que se reveza, "legenda" (embaixo de cada um; "" tira), "largura" (mm de cada caixa), "raio", "contorno" }',
  indice: 'lista das categorias com o número da página (em página fixa); `tamanho`, `fonte`, `negrito` e, em `indice`: { "estilo": "pontilhado" ou "linhas" (sem isso, pílulas), "colunas" (1 a 4), "espaco" (mm), "nomes": "ultimo" ou "principais", "semPagina", "semCores" (usa `cor` e `fundo` no lugar das cores das categorias), "escritos": [{ "texto", "paginaId": o `id` de uma página do modelo }] (itens escritos; sem destino viram subtítulo), "escritosDepois", "semCategorias" }',
};

/** O exemplo vai sem imagens nem fontes enviadas: são arquivos, que a IA não precisa (nem deve) copiar. */
function semArquivos(documento: Documento): Documento {
  const semFontePropria = (elementos: Documento["cartao"]["elementos"]) => elementos.map((e) => (e.fonte && FAMILIA_PROPRIA.test(e.fonte) ? { ...e, fonte: FONTES[0]!.valor } : e));
  const limpo = trocarImagens(documento, () => undefined);
  return {
    ...limpo,
    fontes: undefined,
    paginas: limpo.paginas.map((p) => ({ ...p, elementos: semFontePropria(p.elementos) })),
    cartao: { ...limpo.cartao, elementos: semFontePropria(limpo.cartao.elementos) },
  };
}

/**
 * O texto que se entrega a uma IA junto do pedido: o formato do modelo e um exemplo. A resposta dela é importada na lista de
 * modelos. Campos, fontes e tipos saem do próprio código, para o guia não envelhecer.
 */
export function guiaParaIa(nome: string, documento: Documento): string {
  const papel = papelDe(documento);
  const exemplo = { tipo: TIPO_DO_ARQUIVO, nome, documento: semArquivos(documento) };
  return `# Crie um modelo de catálogo para o ClezarERP

Você vai desenhar um catálogo de produtos em PDF. Responda **somente com um bloco JSON** no formato do exemplo, no fim deste texto. Ele será importado direto no sistema.

## O que eu quero

(Descreva aqui: o que a empresa vende, o estilo, as cores, quantos produtos por página, o que vai na capa. Se tiver um catálogo ou imagem de referência, anexe junto.)

## Como o modelo funciona

- Folha de ${papel.largura} × ${papel.altura} mm. Para outro tamanho, ponha \`folha\` (\`largura\`, \`altura\`) no documento: ${FORMATOS_DE_FOLHA.map((f) => `${f.rotulo} ${f.largura}×${f.altura}`).join(", ")}. \`x\`, \`y\`, \`largura\`, \`altura\`, \`raio\` e \`espessura\` em milímetros, a partir do canto de cima à esquerda; \`tamanho\` da letra em pontos.
- \`paginas\`: na ordem do PDF. Página \`"fixa"\` sai uma vez (capa, como pedir, contracapa). Página \`"produtos"\` se repete até caberem todos os produtos, uma sequência por categoria.
- A página de produtos tem \`area\` (\`x\`, \`y\`, \`largura\`, \`altura\`, \`colunas\`, \`linhas\`, \`espaco\`): a grade onde os cartões entram. Seus \`elementos\` são o que fica em volta (título, rodapé) e não devem invadir a área. Com \`sobreCartoes: true\` o elemento é desenhado por cima dos cartões.
- Uma página fixa pode ter \`antesDaCategoria\` (o nome da categoria): ela entra antes dos produtos dessa categoria e só sai quando a categoria está no catálogo. Use só se eu disser os nomes das categorias.
- \`cartao\`: o desenho de **um** produto, com \`largura\`, \`altura\` e \`elementos\` posicionados dentro dele (0,0 é o canto do cartão). É ajustado sem deformar a cada célula da área; use a mesma proporção da célula.
- A ordem em \`elementos\` é a das camadas: o primeiro fica atrás.
- \`destaques\`: cores "#rrggbb" que se revezam entre as categorias. \`coresPorCategoria\` ({ "nome da categoria": "#rrggbb" }) fixa a de uma; use só se eu disser os nomes.

## Links

Qualquer elemento (menos o índice) aceita \`link\`: "whatsapp" (com \`mensagem\`), "instagram" (o da empresa), "site" (com \`linkUrl\`; use só se eu der o endereço) ou "pagina" (com \`linkPaginaId\`, o \`id\` de uma página do modelo).

## Cores

"#rrggbb", "empresa" (a cor da empresa), "destaque" (a da categoria da página), "destaque-suave" (a mesma, bem clara) ou "" (sem cor).

## Fontes (só estas)

${FONTES.map((f) => `- \`"${f.valor}"\``).join("\n")}

## Tipos de elemento

Todos têm \`tipo\`, \`x\`, \`y\`, \`largura\`, \`altura\`; \`rotacao\` (graus) e \`opacidade\` (0 a 1) são opcionais.

${TIPOS_DE_ELEMENTO.map((t) => `- \`${t}\`: ${TIPOS[t]}`).join("\n")}

## Campos preenchidos pelo sistema

Escreva-os dentro de \`texto\` ou \`mensagem\`:

${CAMPOS.map((c) => `- \`${c.campo}\`: ${c.rotulo}`).join("\n")}

Os campos \`{categoria.…}\` valem na página de produtos; os \`{produto.…}\`, no cartão.

## Regras

- Não invente nome de empresa, telefone, endereço, preço ou produto: use os campos e a logo (\`origem: "logo"\`).
- Não use endereços de imagem da internet nem \`imagemChave\`. Enfeite com formas, linhas e desenhos.
- Texto tem que caber na caixa: o que passa é cortado.
- Deixe pelo menos 8 mm de margem para textos.
- Não escreva comentários dentro do JSON.

## Exemplo

\`\`\`json
${JSON.stringify(exemplo, null, 1)}
\`\`\`
`;
}
