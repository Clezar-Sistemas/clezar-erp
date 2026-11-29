import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(__dirname, "../src/renderer/src");

/**
 * A regra é campo sem placeholder (docs/design-system.md). Exceção nova entra aqui, com o porquê, e só quando não há como
 * dizer a mesma coisa com rótulo, ícone ou `ajuda`.
 */
const EXCECOES = [
  // Segredo já gravado: o campo vem vazio e é o aviso de que deixar em branco mantém o valor.
  "features/administracao/integracoes/IntegracoesRotas.tsx",
  // Chat: a caixa de mensagem não tem rótulo à vista.
  "features/whatsapp/inbox/Compositor.tsx",
];

/** Atributo ou propriedade `placeholder`; fica de fora o repasse `placeholder={placeholder}` dos componentes de campo. */
const USO = /(?<![\w-])placeholder=(?!\{placeholder\})/;

describe("campos sem placeholder", () => {
  it("só as exceções listadas usam placeholder", () => {
    const comPlaceholder = readdirSync(RAIZ, { recursive: true, encoding: "utf8" })
      .filter((arquivo) => arquivo.endsWith(".tsx") && USO.test(readFileSync(join(RAIZ, arquivo), "utf8")))
      .map((arquivo) => relative(RAIZ, join(RAIZ, arquivo)).replaceAll("\\", "/"))
      .sort();
    expect(comPlaceholder).toEqual(EXCECOES);
  });
});
