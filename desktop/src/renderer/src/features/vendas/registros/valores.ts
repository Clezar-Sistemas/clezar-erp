import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import { pagamentoEmBranco, restanteDosPagamentos, type PagamentoEmEdicao } from "@/shared/pdv/tipos";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import type { OrigemDaVenda, PedidoDeVenda, StatusDaVenda, TipoDePreco, Venda } from "./api";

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
  imagemUrl?: string | null;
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
  /** Peça de encomenda sendo entregue: preço e desconto são os do pedido, e a quantidade não passa das prontas. */
  daEncomenda?: { itemId: string; referencia: string; prontas: number };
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
export function adicionarAoCarrinho(carrinho: LinhaDoCarrinho[], produto: ProdutoParaPdv, quantidades: Record<string, number>, tipo: TipoDePreco): LinhaDoCarrinho[] {
  const resultado = [...carrinho];
  for (const t of produto.tamanhos) {
    const quantidade = quantidades[t.tamanho] ?? 0;
    if (quantidade <= 0) continue;
    const existente = resultado.findIndex((l) => l.skuId === t.skuId && !l.daEncomenda);
    if (existente >= 0) {
      resultado[existente] = { ...resultado[existente]!, quantidade: resultado[existente]!.quantidade + quantidade, saldo: Number(t.saldo) };
      continue;
    }
    const varejo = emCentavos(t.precoVarejo ?? produto.precoVarejo);
    const atacado = emCentavos(t.precoAtacado ?? produto.precoAtacado);
    resultado.push({
      chave: crypto.randomUUID(),
      skuId: t.skuId,
      produtoId: produto.produtoId,
      referencia: produto.referencia,
      nome: produto.nome,
      imagemUrl: produto.imagemUrl,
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

export { pagamentoEmBranco, restanteDosPagamentos, type PagamentoEmEdicao };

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
    pagamentos: pagamentosParaOServidor(d.pagamentos, d.meiosComParcelas, d.meiosDeCartao),
    observacao: d.observacao.trim() || null,
  };
}

/**
 * Quanto valem as peças que voltam, em centavos, na mesma conta do servidor: o desconto da venda se reparte entre os itens e, voltando tudo,
 * o valor fecha com o total. `voltando` é a quantidade por id de item.
 */
export function valorDevolvido(venda: Pick<Venda, "itens" | "subtotal" | "total" | "devolucoes">, voltando: Record<string, number>): number {
  const subtotal = emCentavos(venda.subtotal);
  const total = emCentavos(venda.total);
  const restante = total - venda.devolucoes.reduce((soma, d) => soma + emCentavos(d.valorDasPecas), 0);
  if (venda.itens.every((i) => Number(i.devolvida) + (voltando[i.id] ?? 0) === Number(i.quantidade))) return restante;
  const dasPrimeiras = (itemTotal: number, quantidade: number, k: number) => (subtotal === 0 ? 0 : Math.round((itemTotal * k * total) / (quantidade * subtotal)));
  const soma = venda.itens.reduce((acumulado, i) => {
    const antes = Number(i.devolvida);
    const agora = voltando[i.id] ?? 0;
    const itemTotal = emCentavos(i.total);
    return acumulado + dasPrimeiras(itemTotal, Number(i.quantidade), antes + agora) - dasPrimeiras(itemTotal, Number(i.quantidade), antes);
  }, 0);
  return Math.min(soma, restante);
}

/** O destino do valor devolvido: paga a troca, abate o a receber e o resto sai em dinheiro; ou falta o cliente completar. */
export function contaDaDevolucao(devolvido: number, troca: number, aReceber: number) {
  const coberto = Math.min(devolvido, troca);
  const abatido = Math.min(devolvido - coberto, aReceber);
  return { aPagar: troca - coberto, abatido, emDinheiro: devolvido - coberto - abatido };
}

export const pagamentosParaOServidor = (pagamentos: PagamentoEmEdicao[], comParcelas: ReadonlySet<string>, deCartao: ReadonlySet<string>) =>
  pagamentos.map((p) => ({
    meioDePagamentoId: p.meioId,
    valor: centavosParaDecimal(p.valor),
    parcelas: comParcelas.has(p.meioId) ? Math.max(1, Number.parseInt(p.parcelas, 10) || 1) : 1,
    bandeira: deCartao.has(p.meioId) ? p.bandeira : null,
    primeiroVencimento: null,
    ...(p.troco ? { troco: centavosParaDecimal(p.troco) } : {}),
  }));
