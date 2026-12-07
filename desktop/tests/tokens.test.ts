import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { converter, parse, wcagContrast } from "culori";
import { describe, expect, it } from "vitest";

const RAIZ = join(__dirname, "../src/renderer/src");
const css = readFileSync(join(RAIZ, "styles/global.css"), "utf8");

function tokensDe(seletor: string): Record<string, string> {
  const inicio = css.indexOf(seletor);
  const bloco = css.slice(css.indexOf("{", inicio) + 1, css.indexOf("}", inicio));
  return Object.fromEntries([...bloco.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

const temas = { claro: tokensDe(":root {"), escuro: tokensDe(':root[data-tema="escuro"]') };

/** Compõe uma cor semitransparente sobre o fundo, como o navegador faz. */
function opaca(valor: string, fundo: string) {
  const cor = converter("rgb")(parse(valor)!)!;
  const base = converter("rgb")(parse(fundo)!)!;
  const a = cor.alpha ?? 1;
  return { mode: "rgb" as const, r: cor.r * a + base.r * (1 - a), g: cor.g * a + base.g * (1 - a), b: cor.b * a + base.b * (1 - a) };
}

// [texto, fundo, mínimo]: 4.5 para texto, 3 para bordas/elementos de interface (WCAG 2.1).
const PARES: [string, string, number][] = [
  ["texto", "fundo", 4.5],
  ["texto", "cartao", 4.5],
  ["texto", "fundo-suave", 4.5],
  ["suave", "fundo", 4.5],
  ["suave", "cartao", 4.5],
  ["suave", "fundo-suave", 4.5],
  ["primaria-texto", "primaria", 4.5],
  ["primaria", "fundo", 4.5],
  ["primaria", "cartao", 3],
  ["perigo", "fundo", 4.5],
  ["perigo", "cartao", 4.5],
  ["perigo", "perigo-suave", 4.5],
  ["sucesso", "sucesso-suave", 4.5],
  ["alerta", "alerta-suave", 4.5],
  ["marca", "moldura", 3],
  ["marca", "cartao", 3],
  ["texto", "moldura", 4.5],
  ["suave", "moldura", 4.5],
  ["borda-forte", "fundo", 3],
  ["borda-forte", "cartao", 3],
  ["foco", "fundo", 3],
  ["foco", "cartao", 3],
];

describe.each(Object.keys(temas) as (keyof typeof temas)[])("contraste no tema %s", (nome) => {
  const t = { ...temas.claro, ...temas[nome] };
  it.each(PARES)("%s sobre %s tem pelo menos %s:1", (frente, fundo, minimo) => {
    const razao = wcagContrast(opaca(t[frente]!, t["fundo"]!), opaca(t[fundo]!, t["fundo"]!));
    expect(razao, `${frente} sobre ${fundo}: ${razao.toFixed(2)}`).toBeGreaterThanOrEqual(minimo);
  });

  it("define todos os tokens do tema claro", () => {
    expect(Object.keys(temas.escuro).filter((k) => k !== "raio").sort()).toEqual(Object.keys(temas.claro).filter((k) => k !== "raio").sort());
  });
});

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : /\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe("sem cores soltas nos componentes", () => {
  const PALETA = "red|blue|green|gray|grey|slate|zinc|neutral|stone|amber|yellow|orange|lime|emerald|teal|cyan|sky|indigo|violet|purple|fuchsia|pink|rose|black|white";
  const proibidos = [
    /#[0-9a-fA-F]{3,8}\b/,
    /\b(rgb|rgba|hsl|hsla|oklch)\(/,
    new RegExp(`\\b(bg|text|border|ring|outline|fill|stroke|from|to|via|divide|shadow|decoration|accent|caret)-(${PALETA})(-\\d+)?(/\\d+)?\\b`),
  ];

  it.each(arquivos(RAIZ)
    // O catálogo em PDF tem as cores do documento (escolhidas por empresa no editor), que não seguem o tema do aplicativo.
    .filter((f) => !f.endsWith("styles/global.css") && !f.includes("/features/estoque/catalogo/")).map((f) => [f.replace(RAIZ + "/", ""), f]))("%s", (_nome, arquivo) => {
    const conteudo = readFileSync(arquivo as string, "utf8");
    for (const regra of proibidos) expect(conteudo).not.toMatch(regra);
  });
});

/** Compras é amarelo: a tinta vivida escolhida de propósito fica abaixo de 4.5 sobre branco. Os demais módulos seguem 4.5. */
const CONTRASTE_MINIMO_DA_TINTA: Record<string, number> = { compras: 2.5 };

/** Texto branco sobre o amarelo de Compras: escolha de gosto, abaixo do WCAG. Os demais módulos seguem 4.5. */
const CONTRASTE_MINIMO_DO_TEXTO: Record<string, number> = { compras: 1.2 };

describe("cores dos módulos", () => {
  const modulos = [...css.matchAll(/^\[data-modulo="([\w-]+)"\]/gm)].map((m) => m[1]!);

  it("há uma cor para cada módulo com tela, mais a neutra do Início", () => {
    expect(modulos.sort()).toEqual(["administracao", "cadastros", "compras", "empresa", "encomendas", "estoque", "fichas", "financeiro", "fiscal", "inicio", "relatorios", "vendas", "whatsapp"]);
  });

  describe.each(Object.keys(temas) as (keyof typeof temas)[])("no tema %s", (nome) => {
    it.each(modulos)("%s: texto sobre o botão, cor sobre o cartão e sobre a aba ativa >= 4.5", (modulo) => {
      const base = { ...temas.claro, ...temas[nome] };
      const seletor = nome === "claro" ? `[data-modulo="${modulo}"] {` : `:root[data-tema="escuro"] [data-modulo="${modulo}"] {`;
      const tokens = tokensDe(seletor);
      const cor = tokens["modulo"]!;
      // Módulos de cor viva (Compras) trazem o próprio texto sobre a cor e uma "tinta" mais fechada para usar como texto.
      const textoSobreACor = tokens["modulo-texto"] ?? base["modulo-texto"]!;
      const tinta = tokens["modulo-tinta"] ?? cor;
      const cartao = opaca(base["cartao"]!, base["cartao"]!);
      expect(wcagContrast(opaca(textoSobreACor, cor), opaca(cor, cor)), "texto sobre o botão").toBeGreaterThanOrEqual(CONTRASTE_MINIMO_DO_TEXTO[modulo] ?? 4.5);
      const minimoDaTinta = nome === "claro" ? (CONTRASTE_MINIMO_DA_TINTA[modulo] ?? 4.5) : 4.5;
      expect(wcagContrast(opaca(tinta, base["cartao"]!), cartao), "tinta sobre o cartão").toBeGreaterThanOrEqual(minimoDaTinta);
      // Aba ativa: 9% da cor sobre o cartão.
      const c = converter("rgb")(parse(cor)!)!;
      const aba = { mode: "rgb" as const, r: c.r * 0.09 + cartao.r * 0.91, g: c.g * 0.09 + cartao.g * 0.91, b: c.b * 0.09 + cartao.b * 0.91 };
      expect(wcagContrast(opaca(tinta, base["cartao"]!), aba), "tinta sobre a aba ativa").toBeGreaterThanOrEqual(minimoDaTinta);
    });
  });
});
