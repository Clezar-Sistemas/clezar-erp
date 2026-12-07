import { VERSAO_DO_FORMATO, type Documento, type Elemento } from "./modelo";

const AZUL = "#2f5fd0";
const LARANJA = "#e07b24";
const ROXO = "#7a55c0";
const VERDE = "#3d8a4e";
const ESCURO = "#232733";
const CINZA = "#6b7080";
const FONTE = "Helvetica, Arial, sans-serif";

type Novo = Omit<Elemento, "id">;

const texto = (x: number, y: number, largura: number, altura: number, conteudo: string, mais: Partial<Elemento> = {}): Novo => ({
  tipo: "texto", x, y, largura, altura, texto: conteudo, fonte: FONTE, tamanho: 11, cor: ESCURO, alinhamento: "left", ...mais,
});
const forma = (x: number, y: number, largura: number, altura: number, fundo: string, mais: Partial<Elemento> = {}): Novo => ({ tipo: "forma", x, y, largura, altura, fundo, ...mais });
const botao = (x: number, y: number, largura: number, altura: number, conteudo: string, mensagem: string): Novo => ({
  tipo: "botao", x, y, largura, altura, texto: conteudo, mensagem, link: "whatsapp", fundo: VERDE, cor: "#ffffff", fonte: FONTE, tamanho: 9, negrito: true, raio: 20,
});
const logo = (x: number, y: number, largura: number, altura: number): Novo => ({ tipo: "imagem", origem: "logo", ajuste: "contain", x, y, largura, altura });

const faixa = (y: number): Novo[] => [forma(0, y, 70, 2, AZUL), forma(70, y, 70, 2, LARANJA), forma(140, y, 70, 2, ROXO)];

const comIds = (prefixo: string, elementos: Novo[]): Elemento[] => elementos.map((e, i) => ({ ...e, id: `${prefixo}${i + 1}` }));

const PASSOS = [
  ["Escolha o modelo desejado", "Navegue pelas categorias e encontre o que você quer."],
  ["Toque em PEDIR ESTE MODELO", "O WhatsApp da loja abre com o nome e o código do produto."],
  ["Informe a quantidade e o tamanho", "Escreva na conversa antes de enviar."],
  ["Aguarde a confirmação", "A loja confirma o pedido, o total e a disponibilidade."],
];

/** O modelo que já vem pronto: capa com índice, tamanhos e como pedir, e quatro produtos por página, separados por categoria. */
export const MODELO_PADRAO: Documento = {
  versao: VERSAO_DO_FORMATO,
  destaques: [AZUL, LARANJA, ROXO],
  paginas: [
    {
      id: "capa",
      nome: "Capa",
      tipo: "fixa",
      fundo: "#ffffff",
      elementos: comIds("capa", [
        forma(-25, -25, 60, 60, "#e6eefc", { raio: 100 }),
        forma(176, 8, 30, 30, "#efe8f8", { raio: 100 }),
        forma(170, 240, 80, 80, "#fcefe0", { raio: 100 }),
        logo(55, 30, 100, 75),
        texto(15, 115, 180, 14, "Catálogo de Produtos", { tamanho: 26, negrito: true, cor: AZUL, alinhamento: "center" }),
        texto(40, 132, 130, 14, "Peças escolhidas com carinho, com pedido direto pelo WhatsApp.", { tamanho: 11, cor: CINZA, alinhamento: "center" }),
        { tipo: "indice", x: 45, y: 152, largura: 120, altura: 80, fonte: FONTE, tamanho: 10, negrito: true },
        texto(15, 244, 180, 8, "Fale com a gente", { tamanho: 13, negrito: true, cor: AZUL, alinhamento: "center" }),
        texto(15, 254, 180, 6, "WhatsApp: {empresa.whatsapp}", { cor: CINZA, alinhamento: "center", link: "whatsapp", mensagem: "Olá! Vi o catálogo." }),
        texto(15, 261, 180, 6, "Instagram: {empresa.instagram}", { cor: CINZA, alinhamento: "center" }),
        texto(15, 268, 180, 6, "{empresa.endereco}", { cor: CINZA, alinhamento: "center" }),
        ...faixa(295),
      ]),
    },
    {
      id: "pedir",
      nome: "Tamanhos e como pedir",
      tipo: "fixa",
      fundo: "#ffffff",
      elementos: comIds("pedir", [
        ...faixa(0),
        texto(15, 11, 140, 10, "Tamanhos e como pedir", { tamanho: 18, negrito: true, cor: AZUL }),
        logo(176, 6, 20, 17),
        texto(15, 30, 180, 12, "Escolha o tamanho desejado e informe na conversa do WhatsApp ao fazer o pedido.", { negrito: true }),
        { tipo: "tamanhos", x: 15, y: 48, largura: 180, altura: 44, fonte: FONTE, tamanho: 18, negrito: true },
        texto(15, 100, 180, 10, "Disponibilidade confirmada pelo WhatsApp da loja antes da compra.", { fundo: "#efe8f8", raio: 2, centrado: true, alinhamento: "center", tamanho: 10 }),
        texto(15, 120, 180, 8, "Como fazer o pedido", { tamanho: 13, negrito: true, cor: AZUL }),
        ...PASSOS.flatMap(([titulo, detalhe], i): Novo[] => {
          const y = 134 + i * 16;
          return [
            texto(15, y, 8, 8, String(i + 1), { fundo: [AZUL, LARANJA, ROXO][i % 3], cor: "#ffffff", raio: 20, negrito: true, centrado: true, alinhamento: "center" }),
            texto(28, y - 0.5, 165, 5, titulo!, { negrito: true }),
            texto(28, y + 5, 165, 5, detalhe!, { tamanho: 9, cor: CINZA }),
          ];
        }),
        botao(65, 205, 80, 12, "FALAR COM A LOJA", "Olá! Quero fazer um pedido."),
        texto(15, 284, 150, 5, "{empresa.nome} • Pedidos pelo WhatsApp {empresa.whatsapp}", { tamanho: 7, cor: CINZA }),
        texto(165, 284, 30, 5, "Página {pagina}", { tamanho: 7, cor: CINZA, alinhamento: "right" }),
      ]),
    },
    {
      id: "produtos",
      nome: "Produtos",
      tipo: "produtos",
      fundo: "#ffffff",
      area: { x: 12, y: 28, largura: 186, altura: 252, colunas: 2, linhas: 2, espaco: 6 },
      elementos: comIds("prod", [
        ...faixa(0),
        texto(12, 11, 140, 10, "{categoria.nome}", { tamanho: 16, negrito: true, cor: "destaque" }),
        texto(152, 12.5, 24, 6, "{categoria.quantidade} modelos", { tamanho: 8, negrito: true, cor: "destaque", fundo: "destaque-suave", raio: 20, centrado: true, alinhamento: "center" }),
        logo(180, 6, 18, 17),
        texto(12, 285, 150, 5, "{empresa.nome} • Pedidos pelo WhatsApp {empresa.whatsapp}", { tamanho: 7, cor: CINZA }),
        texto(168, 285, 30, 5, "Página {pagina}", { tamanho: 7, cor: CINZA, alinhamento: "right" }),
      ]),
    },
  ],
  cartao: {
    largura: 90,
    altura: 123,
    elementos: comIds("cartao", [
      forma(0, 0, 90, 123, "#ffffff", { borda: "#e4e6ec", espessura: 0.3, raio: 3 }),
      forma(4, 4, 82, 70, "destaque-suave", { raio: 2 }),
      { tipo: "imagem", origem: "foto", ajuste: "contain", x: 6, y: 6, largura: 78, altura: 66 },
      { tipo: "selos", x: 40, y: 6, largura: 44, altura: 20, fonte: FONTE, tamanho: 7, negrito: true, cor: LARANJA, alinhamento: "right" },
      texto(4, 77, 82, 10, "{produto.nome}", { tamanho: 9, negrito: true }),
      texto(4, 88, 40, 5, "Código {produto.referencia}", { tamanho: 7, negrito: true, cor: "destaque", fundo: "destaque-suave", raio: 20, centrado: true, alinhamento: "center" }),
      texto(4, 95, 82, 5, "Tamanhos: {produto.tamanhos}", { tamanho: 7, cor: CINZA }),
      texto(4, 101, 82, 7, "{produto.preco}", { tamanho: 13, negrito: true, cor: "destaque" }),
      botao(4, 110, 82, 9, "PEDIR ESTE MODELO", "Olá! Quero o modelo {produto.nome} (código {produto.referencia})."),
    ]),
  },
};
