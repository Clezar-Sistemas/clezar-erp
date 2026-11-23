import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import type { BandeiraDeCartao, OrigemDaVenda, PedidoDeVenda, ProdutoParaVenda, StatusDaVenda, TipoDePreco } from "./api";

export const STATUS_DA_VENDA: { valor: StatusDaVenda; rotulo: string }[] = [
  { valor: "Gerada", rotulo: "Gerada" },
  { valor: "Cancelada", rotulo: "Cancelada" },
];

export const ORIGENS_DA_VENDA: { valor: OrigemDaVenda; rotulo: string }[] = [
  { valor: "Balcao", rotulo: "Balcão" },
  { valor: "WhatsApp", rotulo: "WhatsApp" },
  { valor: "Ficha", rotulo: "Ficha" },
  { valor: "Encomenda", rotulo: "Encomenda" },
];

export const rotuloDoStatus = (status: StatusDaVenda) => STATUS_DA_VENDA.find((s) => s.valor === status)?.rotulo ?? status;

export const rotuloDaOrigem = (origem: OrigemDaVenda) => ORIGENS_DA_VENDA.find((o) => o.valor === origem)?.rotulo ?? origem;

/** A rota da lista de vendas: é a "chave" que avisa as telas abertas de que as vendas mudaram. */
export const RAIZ_DAS_VENDAS = "vendas/vendas";

/** Um item do carrinho. Todo dinheiro aqui é em centavos inteiros. */
export interface LinhaDoCarrinho {
  chave: string;
  skuId: string;
  produtoId: string;
  referencia: string;
  nome: string;
  tamanho: string;
  /** O saldo que o servidor mostrou ao buscar (pode ter mudado depois: o servidor é quem decide). */
  saldo: number;
  quantidade: number;
  precoVarejo: number;
  precoAtacado: number;
  /** O preço cobrado: o do tipo da venda, ou o que a pessoa digitou (`precoManual`). */
  preco: number;
  precoManual: boolean;
  /** Desconto do item inteiro (não por unidade). */
  desconto: number;
}

const emCentavos = (valor: number | string) => Math.round(Number(valor) * 100);

/** O preço do produto para o tipo de venda, em centavos. */
export const precoDoTipo = (l: Pick<LinhaDoCarrinho, "precoVarejo" | "precoAtacado">, tipo: TipoDePreco) => (tipo === "Atacado" ? l.precoAtacado : l.precoVarejo);

export const totalDaLinha = (l: Pick<LinhaDoCarrinho, "quantidade" | "preco" | "desconto">) => l.quantidade * l.preco - l.desconto;

export interface TotaisDaVenda {
  subtotal: number;
  total: number;
  pecas: number;
}

export function totaisDaVenda(carrinho: LinhaDoCarrinho[], descontoDaVenda: number): TotaisDaVenda {
  const subtotal = carrinho.reduce((soma, l) => soma + totalDaLinha(l), 0);
  return { subtotal, total: subtotal - descontoDaVenda, pecas: carrinho.reduce((soma, l) => soma + l.quantidade, 0) };
}

/**
 * Põe no carrinho as quantidades digitadas por tamanho. O mesmo tamanho do mesmo produto soma na linha que já existe. Tamanho sem
 * quantidade fica de fora. O preço vem do tipo da venda.
 */
export function adicionarAoCarrinho(carrinho: LinhaDoCarrinho[], produto: ProdutoParaVenda, quantidades: Record<string, number>, tipo: TipoDePreco): LinhaDoCarrinho[] {
  const resultado = [...carrinho];
  for (const t of produto.tamanhos) {
    const quantidade = quantidades[t.tamanho] ?? 0;
    if (quantidade <= 0) continue;
    const existente = resultado.findIndex((l) => l.skuId === t.skuId);
    if (existente >= 0) {
      resultado[existente] = { ...resultado[existente]!, quantidade: resultado[existente]!.quantidade + quantidade, saldo: Number(t.saldo) };
      continue;
    }
    const varejo = emCentavos(produto.precoVarejo);
    const atacado = emCentavos(produto.precoAtacado);
    resultado.push({
      chave: crypto.randomUUID(),
      skuId: t.skuId,
      produtoId: produto.produtoId,
      referencia: produto.referencia,
      nome: produto.nome,
      tamanho: t.tamanho,
      saldo: Number(t.saldo),
      quantidade,
      precoVarejo: varejo,
      precoAtacado: atacado,
      preco: tipo === "Atacado" ? atacado : varejo,
      precoManual: false,
      desconto: 0,
    });
  }
  return resultado;
}

/** Trocar o tipo de venda reprecifica as linhas, menos as que a pessoa mexeu no preço à mão. */
export function reprecificar(carrinho: LinhaDoCarrinho[], tipo: TipoDePreco): LinhaDoCarrinho[] {
  return carrinho.map((l) => (l.precoManual ? l : { ...l, preco: precoDoTipo(l, tipo) }));
}

/** As peças que passam do saldo mostrado: só serve para avisar, quem recusa é o servidor. */
export const linhasSemSaldo = (carrinho: LinhaDoCarrinho[]) => carrinho.filter((l) => l.quantidade > l.saldo);

/** Um pagamento em edição. `valor` em centavos; `parcelas` como texto até conferir. */
export interface PagamentoEmEdicao {
  chave: string;
  meioId: string;
  valor: number;
  parcelas: string;
  bandeira: BandeiraDeCartao;
}

export const pagamentoEmBranco = (valor: number): PagamentoEmEdicao => ({ chave: crypto.randomUUID(), meioId: "", valor, parcelas: "1", bandeira: "Qualquer" });

/** Quanto falta pagar (positivo) ou sobra (negativo). */
export const restanteDosPagamentos = (total: number, pagamentos: PagamentoEmEdicao[]) => total - pagamentos.reduce((soma, p) => soma + p.valor, 0);

export interface DadosDaVenda {
  clienteId: string | null;
  data: string;
  origem: OrigemDaVenda;
  tipoDePreco: TipoDePreco;
  carrinho: LinhaDoCarrinho[];
  descontoDaVenda: number;
  pagamentos: PagamentoEmEdicao[];
  observacao: string;
  /** Meios que aceitam parcelas e são de cartão: só eles levam parcelas e bandeira. */
  meiosComParcelas: ReadonlySet<string>;
  meiosDeCartao: ReadonlySet<string>;
}

/** O pedido que o servidor espera. O preço vai sempre (o que está na tela é o que se cobra). */
export function montarPedido(d: DadosDaVenda): PedidoDeVenda {
  return {
    clienteId: d.clienteId,
    data: d.data,
    origem: d.origem,
    tipoDePreco: d.tipoDePreco,
    itens: d.carrinho.map((l) => ({ skuId: l.skuId, quantidade: l.quantidade, precoUnitario: centavosParaDecimal(l.preco), desconto: centavosParaDecimal(l.desconto) })),
    desconto: centavosParaDecimal(d.descontoDaVenda),
    pagamentos: d.pagamentos.map((p) => ({
      meioDePagamentoId: p.meioId,
      valor: centavosParaDecimal(p.valor),
      parcelas: d.meiosComParcelas.has(p.meioId) ? Math.max(1, Number.parseInt(p.parcelas, 10) || 1) : 1,
      bandeira: d.meiosDeCartao.has(p.meioId) ? p.bandeira : null,
      primeiroVencimento: null,
    })),
    observacao: d.observacao.trim() || null,
  };
}
