import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import type { PagamentoEmEdicao } from "@/shared/pdv/tipos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import { decimalDoTexto } from "@/shared/lib/numeros";
import type { Ficha, ItemDaFicha, PedidoDeAcerto, PedidoDeFicha, StatusDaFicha } from "./api";

export const STATUS_DA_FICHA: { valor: StatusDaFicha; rotulo: string }[] = [
  { valor: "Aberta", rotulo: "Aberta" },
  { valor: "Parcial", rotulo: "Parcial" },
  { valor: "Finalizada", rotulo: "Finalizada" },
  { valor: "Cancelada", rotulo: "Cancelada" },
];

export const rotuloDoStatus = (status: StatusDaFicha) => STATUS_DA_FICHA.find((s) => s.valor === status)?.rotulo ?? status;

/** A rota da lista de fichas: é a "chave" que avisa as telas abertas de que as fichas mudaram. */
export const RAIZ_DAS_FICHAS = "fichas/fichas";

/** Um item da ficha que está sendo enviada. Todo dinheiro em centavos. */
export interface LinhaDaFicha {
  chave: string;
  skuId: string;
  referencia: string;
  nome: string;
  imagemUrl?: string | null;
  produtoId?: string;
  tamanho: string;
  saldo: number;
  quantidade: number;
  /** O preço de atacado do produto: é o que a ficha copia. */
  preco: number;
}

const emCentavos = (valor: number | string) => Math.round(Number(valor) * 100);

/** Põe no carrinho da ficha as quantidades por tamanho (o mesmo tamanho soma na linha que já existe). O preço é o de atacado. */
export function adicionarAFicha(carrinho: LinhaDaFicha[], produto: ProdutoParaPdv, quantidades: Record<string, number>): LinhaDaFicha[] {
  const resultado = [...carrinho];
  for (const t of produto.tamanhos) {
    const quantidade = quantidades[t.tamanho] ?? 0;
    if (quantidade <= 0) continue;
    const existente = resultado.findIndex((l) => l.skuId === t.skuId);
    if (existente >= 0) {
      resultado[existente] = { ...resultado[existente]!, quantidade: resultado[existente]!.quantidade + quantidade, saldo: Number(t.saldo) };
      continue;
    }
    resultado.push({ chave: crypto.randomUUID(), skuId: t.skuId, referencia: produto.referencia, nome: produto.nome, imagemUrl: produto.imagemUrl, produtoId: produto.produtoId, tamanho: t.tamanho, saldo: Number(t.saldo), quantidade, preco: emCentavos(t.precoAtacado ?? produto.precoAtacado) });
  }
  return resultado;
}

/** As peças de uma ficha de volta ao carrinho, para corrigir. Elas já estão com o revendedor: não contam como falta de saldo. */
export function linhasDaFicha(ficha: Pick<Ficha, "itens">): LinhaDaFicha[] {
  return ficha.itens.map((i) => ({ chave: i.id, skuId: i.skuId, referencia: i.referencia, nome: i.produto, produtoId: i.produtoId, imagemUrl: i.imagemUrl, tamanho: i.tamanho, saldo: Number(i.enviada), quantidade: Number(i.enviada), preco: emCentavos(i.precoUnitario) }));
}

/** Na edição, o saldo de um tamanho é o do estoque mais o que a própria ficha já levou. */
export function comAsDaFicha(produto: ProdutoParaPdv, ficha: Pick<Ficha, "itens">): ProdutoParaPdv {
  // A ficha que nasceu de um acerto pode ter o mesmo tamanho em duas linhas: somam.
  const levadas = new Map<string, number>();
  for (const i of ficha.itens) levadas.set(i.skuId, (levadas.get(i.skuId) ?? 0) + Number(i.enviada));
  return { ...produto, tamanhos: produto.tamanhos.map((t) => ({ ...t, saldo: Number(t.saldo) + (levadas.get(t.skuId) ?? 0) })) };
}

export const valorDaLinha = (l: Pick<LinhaDaFicha, "quantidade" | "preco">) => l.quantidade * l.preco;

export const totalDaFicha = (carrinho: LinhaDaFicha[]) => ({
  pecas: carrinho.reduce((soma, l) => soma + l.quantidade, 0),
  valor: carrinho.reduce((soma, l) => soma + valorDaLinha(l), 0),
});

/** A comissão digitada à brasileira ("10", "7,5"): de 0 a 100 com até 2 casas, ou NaN. Vazio vale zero. */
export function comissaoDoTexto(texto: string): number {
  if (texto.trim() === "") return 0;
  const n = decimalDoTexto(texto);
  const casas = texto.trim().replace(",", ".").split(".")[1]?.length ?? 0;
  return n >= 0 && n <= 100 && casas <= 2 ? n : Number.NaN;
}

export function montarPedidoDeFicha(d: { revendedorId: string; dataDeEnvio: string; prazoDeAcerto: string; comissao: string; carrinho: LinhaDaFicha[]; observacao: string }): PedidoDeFicha {
  return {
    revendedorId: d.revendedorId,
    dataDeEnvio: d.dataDeEnvio,
    prazoDeAcerto: d.prazoDeAcerto || null,
    comissaoPercentual: comissaoDoTexto(d.comissao),
    itens: d.carrinho.map((l) => ({ skuId: l.skuId, quantidade: l.quantidade })),
    observacao: d.observacao.trim() || null,
  };
}

/** O que a pessoa digitou para um item no acerto (texto até conferir). */
export interface LinhaDoAcerto {
  itemDeFichaId: string;
  vendida: string;
  devolvida: string;
}

export const quantidadeDoAcerto = (texto: string) => (/^\d{1,5}$/.test(texto.trim()) ? Number(texto.trim()) : texto.trim() === "" ? 0 : Number.NaN);

/** O que sobra com o revendedor depois do que se digitou, ou NaN se a conta não fecha (passa do saldo ou tem lixo). */
export function sobraDoItem(item: Pick<ItemDaFicha, "saldo">, linha: LinhaDoAcerto): number {
  const v = quantidadeDoAcerto(linha.vendida);
  const d = quantidadeDoAcerto(linha.devolvida);
  const sobra = Number(item.saldo) - v - d;
  return Number.isNaN(sobra) || sobra < 0 ? Number.NaN : sobra;
}

export interface ResumoDoAcerto {
  vendidas: number;
  devolvidas: number;
  mantidas: number;
  bruto: number;
  comissao: number;
  total: number;
}

/**
 * O resumo do acerto em centavos: o vendido pelo preço da ficha, a comissão (arredondada por item, como o servidor) e o total da venda.
 * `mantidas` é o que continua com o revendedor.
 */
export function resumoDoAcerto(ficha: { comissaoPercentual: number | string; itens: Pick<ItemDaFicha, "id" | "saldo" | "precoUnitario">[] }, linhas: LinhaDoAcerto[]): ResumoDoAcerto {
  let vendidas = 0;
  let devolvidas = 0;
  let mantidas = 0;
  let bruto = 0;
  let comissao = 0;
  for (const item of ficha.itens) {
    const linha = linhas.find((l) => l.itemDeFichaId === item.id) ?? { itemDeFichaId: item.id, vendida: "", devolvida: "" };
    const v = quantidadeDoAcerto(linha.vendida);
    const d = quantidadeDoAcerto(linha.devolvida);
    if (Number.isNaN(v) || Number.isNaN(d)) continue;
    const preco = emCentavos(item.precoUnitario);
    const valor = v * preco;
    vendidas += v;
    devolvidas += d;
    mantidas += Math.max(Number(item.saldo) - v - d, 0);
    bruto += valor;
    comissao += Math.round((valor * Number(ficha.comissaoPercentual)) / 100);
  }
  return { vendidas, devolvidas, mantidas, bruto, comissao, total: bruto - comissao };
}

export interface DadosDoAcerto {
  data: string;
  linhas: LinhaDoAcerto[];
  pagamentos: PagamentoEmEdicao[];
  vencimentoDoRestante: string;
  meiosComParcelas: ReadonlySet<string>;
  meiosDeCartao: ReadonlySet<string>;
  observacao: string;
  novaFicha: { prazoDeAcerto: string; carrinho: LinhaDaFicha[] } | null;
}

export function montarPedidoDeAcerto(d: DadosDoAcerto): PedidoDeAcerto {
  return {
    data: d.data,
    itens: d.linhas.map((l) => ({ itemDeFichaId: l.itemDeFichaId, vendida: quantidadeDoAcerto(l.vendida) || 0, devolvida: quantidadeDoAcerto(l.devolvida) || 0 })).filter((l) => l.vendida > 0 || l.devolvida > 0),
    pagamentos: d.pagamentos.map((p) => ({
      meioDePagamentoId: p.meioId,
      valor: centavosParaDecimal(p.valor),
      parcelas: d.meiosComParcelas.has(p.meioId) ? Math.max(1, Number.parseInt(p.parcelas, 10) || 1) : 1,
      bandeira: d.meiosDeCartao.has(p.meioId) ? p.bandeira : null,
      primeiroVencimento: null,
      ...(p.troco ? { troco: centavosParaDecimal(p.troco) } : {}),
    })),
    vencimentoDoRestante: d.vencimentoDoRestante || null,
    novaFicha: d.novaFicha
      ? {
          prazoDeAcerto: d.novaFicha.prazoDeAcerto || null,
          comissaoPercentual: 0,
          itens: d.novaFicha.carrinho.map((l) => ({ skuId: l.skuId, quantidade: l.quantidade })),
        }
      : null,
    observacao: d.observacao.trim() || null,
  };
}
