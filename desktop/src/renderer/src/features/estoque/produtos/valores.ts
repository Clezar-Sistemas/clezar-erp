import { z } from "zod";
import { MAXIMO_EM_CENTAVOS } from "@/shared/inputs/dinheiro";
import type { PedidoDeProduto, ProdutoCompleto } from "./api";

/** Os valores do formulário são centavos inteiros (como o campo de valor guarda); o pedido vai em reais. O máximo é o da API. */
const preco = z.number({ message: "Informe o valor." }).int().min(0, "Informe um valor de zero em diante.").max(MAXIMO_EM_CENTAVOS, "Valor muito alto.");

const emCentavos = (reais: number | string | null | undefined) => Math.round(Number(reais ?? 0) * 100);

export const esquemaDeProduto = z.object({
  referencia: z.string().trim().max(30, "Máximo de 30 caracteres."),
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(150, "Nome muito longo."),
  marcaId: z.string().min(1, "Escolha a marca."),
  /** Vazio é sem categoria. */
  categoriaId: z.string(),
  /** Vazio é sem coleção. */
  colecaoId: z.string(),
  /** Vazio é sem composição. */
  composicaoId: z.string(),
  /** Pijama fechado (marcado) ou aberto (desmarcado): só descreve o produto. */
  fechado: z.boolean(),
  gradeId: z.string().min(1, "Escolha a grade."),
  /** Os selos marcados (ADR 0020). */
  seloIds: z.array(z.string()).max(10, "Escolha no máximo 10 selos."),
  precoVarejo: preco,
  precoAtacado: preco,
  /** Com isto ligado, cada tamanho pode ter o seu preço; o tamanho em zero usa o preço do produto. */
  precoPorTamanho: z.boolean(),
  /** Preço de cada tamanho (pelo nome), em centavos; zero é sem preço próprio. Só vai no pedido com o preço por tamanho ligado. */
  precosVarejoDosTamanhos: z.record(z.string(), preco),
  precosAtacadoDosTamanhos: z.record(z.string(), preco),
  /** Zero é sem custo informado. */
  custo: preco,
  /** Estoque inicial (só no cadastro): quantas peças de cada tamanho já há, pelo nome do tamanho. */
  estoqueInicial: z.record(z.string(), z.number().int().min(0).max(1_000_000)),
});

export type ValoresDeProduto = z.infer<typeof esquemaDeProduto>;

export const VALORES_EM_BRANCO: ValoresDeProduto = {
  referencia: "",
  nome: "",
  marcaId: "",
  categoriaId: "",
  colecaoId: "",
  composicaoId: "",
  fechado: false,
  gradeId: "",
  seloIds: [],
  precoVarejo: 0,
  precoAtacado: 0,
  precoPorTamanho: false,
  precosVarejoDosTamanhos: {},
  precosAtacadoDosTamanhos: {},
  custo: 0,
  estoqueInicial: {},
};

export function deProdutoParaValores(p: ProdutoCompleto): ValoresDeProduto {
  return {
    referencia: p.referencia,
    nome: p.nome,
    marcaId: p.marcaId,
    categoriaId: p.categoriaId ?? "",
    colecaoId: p.colecaoId ?? "",
    composicaoId: p.composicaoId ?? "",
    fechado: p.fechado,
    gradeId: p.gradeId,
    seloIds: p.selos.map((s) => s.id),
    precoVarejo: emCentavos(p.precoVarejo),
    precoAtacado: emCentavos(p.precoAtacado),
    precoPorTamanho: p.precoPorTamanho,
    precosVarejoDosTamanhos: Object.fromEntries(p.skus.map((s) => [s.tamanho, emCentavos(s.precoVarejo)])),
    precosAtacadoDosTamanhos: Object.fromEntries(p.skus.map((s) => [s.tamanho, emCentavos(s.precoAtacado)])),
    custo: emCentavos(p.custo),
    // O saldo de um produto já cadastrado só muda por movimentação (e a cópia começa sem estoque).
    estoqueInicial: {},
  };
}

/** `versao` é a do produto que foi carregado para editar; no cadastro novo, nula. */
export function paraPedido(v: ValoresDeProduto, versao: number | string | null): PedidoDeProduto {
  return {
    referencia: v.referencia.trim(),
    nome: v.nome.trim(),
    marcaId: v.marcaId,
    categoriaId: v.categoriaId === "" ? null : v.categoriaId,
    colecaoId: v.colecaoId === "" ? null : v.colecaoId,
    composicaoId: v.composicaoId === "" ? null : v.composicaoId,
    fechado: v.fechado,
    gradeId: v.gradeId,
    seloIds: v.seloIds,
    precoVarejo: v.precoVarejo / 100,
    precoAtacado: v.precoAtacado / 100,
    precoPorTamanho: v.precoPorTamanho,
    // Em zero o tamanho fica sem preço próprio e usa o do produto.
    precosDosTamanhos: v.precoPorTamanho ? precosDosTamanhos(v) : null,
    custo: v.custo > 0 ? v.custo / 100 : null,
    // Só no cadastro novo; na edição o saldo não vai no pedido.
    estoqueInicial: versao === null ? Object.entries(v.estoqueInicial).filter(([, q]) => q > 0).map(([tamanho, quantidade]) => ({ tamanho, quantidade })) : null,
    versao,
  };
}

function precosDosTamanhos(v: ValoresDeProduto) {
  const nomes = new Set([...Object.keys(v.precosVarejoDosTamanhos), ...Object.keys(v.precosAtacadoDosTamanhos)]);
  return [...nomes].map((tamanho) => {
    const varejo = v.precosVarejoDosTamanhos[tamanho] ?? 0;
    const atacado = v.precosAtacadoDosTamanhos[tamanho] ?? 0;
    return { tamanho, precoVarejo: varejo > 0 ? varejo / 100 : null, precoAtacado: atacado > 0 ? atacado / 100 : null };
  });
}
