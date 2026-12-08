import type { DadosDoCatalogo, ProdutoDoCatalogo, TipoDePreco } from "./modelo";

export type Ordem = "referencia" | "nome" | "menor-preco" | "maior-preco" | "lancamentos";

export const ORDENS: { valor: Ordem; rotulo: string }[] = [
  { valor: "referencia", rotulo: "Referência" },
  { valor: "nome", rotulo: "Nome" },
  { valor: "menor-preco", rotulo: "Menor preço" },
  { valor: "maior-preco", rotulo: "Maior preço" },
  { valor: "lancamentos", rotulo: "Lançamentos primeiro" },
];

/** A ordem dos produtos dentro de cada categoria. Eles chegam por referência, que também desempata. */
export function ordenarProdutos(dados: DadosDoCatalogo, ordem: Ordem, preco: TipoDePreco): DadosDoCatalogo {
  if (ordem === "referencia") return dados;
  const valor = (p: ProdutoDoCatalogo) => Number(preco === "atacado" ? p.precoAtacado : p.precoVarejo);
  const comparar: Record<Exclude<Ordem, "referencia">, (a: ProdutoDoCatalogo, b: ProdutoDoCatalogo) => number> = {
    nome: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
    "menor-preco": (a, b) => valor(a) - valor(b),
    "maior-preco": (a, b) => valor(b) - valor(a),
    lancamentos: (a, b) => b.cadastradoEm.localeCompare(a.cadastradoEm),
  };
  return { ...dados, secoes: dados.secoes.map((s) => ({ ...s, produtos: [...s.produtos].sort(comparar[ordem]) })) };
}
