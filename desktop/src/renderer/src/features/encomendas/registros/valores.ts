import { formatarData } from "@/shared/lib/formatos";
import { centavosParaDecimal } from "@/shared/inputs/dinheiro";
import type { PagamentoEmEdicao, ProdutoParaPdv } from "@/shared/pdv/tipos";
import type { Encomenda, EncomendaResumo, PedidoDeEncomenda, PedidoDeEntrega, StatusDaEncomenda } from "./api";

export const STATUS_DA_ENCOMENDA: { valor: StatusDaEncomenda; rotulo: string }[] = [
  { valor: "Aberta", rotulo: "Aberta" },
  { valor: "EmProducao", rotulo: "Em produção" },
  { valor: "Pronta", rotulo: "Pronta" },
  { valor: "Entregue", rotulo: "Entregue" },
  { valor: "Cancelada", rotulo: "Cancelada" },
];

export const rotuloDoStatus = (status: StatusDaEncomenda) => STATUS_DA_ENCOMENDA.find((s) => s.valor === status)?.rotulo ?? status;

/** A rota da lista de encomendas: é a "chave" que avisa as telas abertas de que as encomendas mudaram. */
export const RAIZ_DAS_ENCOMENDAS = "encomendas/encomendas";

const emCentavos = (valor: number | string) => Math.round(Number(valor) * 100);

/** Um item do pedido. Todo dinheiro em centavos. O preço se pode combinar (o de varejo do produto é o ponto de partida). */
export interface LinhaDaEncomenda {
  chave: string;
  /** Nulo na peça sob medida, que não está no cadastro: o nome é a descrição dela. */
  skuId: string | null;
  referencia: string;
  nome: string;
  imagemUrl?: string | null;
  produtoId?: string;
  tamanho: string;
  quantidade: number;
  preco: number;
  /** A peça já existe: sai do estoque na entrega, sem passar por produção. */
  doEstoque: boolean;
  /** As peças livres no estoque quando foi buscada (o servidor é quem decide). */
  saldo: number;
  /** O que esta peça tem de diferente. */
  observacao?: string;
}

export const REFERENCIA_SOB_MEDIDA = "Sob medida";
const SEM_TAMANHO = "—";

const NOME_SOB_MEDIDA = "Peça fora do cadastro";

/**
 * Uma peça que não está no cadastro (um tecido do cliente, por exemplo): sempre para produzir, e o preço se põe na própria linha.
 * O mesmo tamanho soma na linha que já existe (é assim que o servidor também junta).
 */
export function adicionarSobMedida(linhas: LinhaDaEncomenda[], tamanho: string, quantidade: number): LinhaDaEncomenda[] {
  const igual = linhas.find((l) => l.skuId === null && l.nome === NOME_SOB_MEDIDA && l.tamanho === tamanho);
  if (igual) return linhas.map((l) => (l === igual ? { ...l, quantidade: l.quantidade + quantidade } : l));
  return [...linhas, { chave: crypto.randomUUID(), skuId: null, referencia: REFERENCIA_SOB_MEDIDA, nome: NOME_SOB_MEDIDA, tamanho, quantidade, preco: 0, doEstoque: false, saldo: 0 }];
}

/**
 * Põe no pedido as quantidades por tamanho. O que há livre no estoque entra como "do estoque" e o que passar disso, como "produzir"
 * (a pessoa pode trocar em cada linha). O mesmo tamanho, atendido do mesmo jeito, soma na linha que já existe. Preço inicial: o de varejo.
 */
export function adicionarAoPedido(linhas: LinhaDaEncomenda[], produto: ProdutoParaPdv, quantidades: Record<string, number>): LinhaDaEncomenda[] {
  const resultado = [...linhas];
  for (const t of produto.tamanhos) {
    const quantidade = quantidades[t.tamanho] ?? 0;
    if (quantidade <= 0) continue;
    const saldo = Number(t.saldo);
    const jaDoEstoque = resultado.filter((l) => l.skuId === t.skuId && l.doEstoque).reduce((soma, l) => soma + l.quantidade, 0);
    const doEstoque = Math.min(quantidade, Math.max(saldo - jaDoEstoque, 0));
    for (const parte of [{ doEstoque: true, quantidade: doEstoque }, { doEstoque: false, quantidade: quantidade - doEstoque }]) {
      if (parte.quantidade === 0) continue;
      const existente = resultado.findIndex((l) => l.skuId === t.skuId && l.doEstoque === parte.doEstoque);
      if (existente >= 0) {
        resultado[existente] = { ...resultado[existente]!, quantidade: resultado[existente]!.quantidade + parte.quantidade, saldo };
        continue;
      }
      resultado.push({ chave: crypto.randomUUID(), skuId: t.skuId, referencia: produto.referencia, nome: produto.nome, imagemUrl: produto.imagemUrl, produtoId: produto.produtoId, tamanho: t.tamanho, preco: emCentavos(t.precoVarejo ?? produto.precoVarejo), saldo, ...parte });
    }
  }
  return resultado;
}

export const valorDaLinha = (l: Pick<LinhaDaEncomenda, "quantidade" | "preco">) => l.quantidade * l.preco;

export const totalDoPedido = (linhas: LinhaDaEncomenda[]) => linhas.reduce((soma, l) => soma + valorDaLinha(l), 0);

export interface DadosDoPedido {
  clienteId: string;
  dataDoPedido: string;
  previsaoDeEntrega: string;
  /** "HH:mm"; vazia quando não se combinou hora. */
  horaDeEntrega?: string;
  linhas: LinhaDaEncomenda[];
  pagamentos: PagamentoEmEdicao[];
  vencimentoDoRestante: string;
  observacao: string;
  meiosComParcelas: ReadonlySet<string>;
  meiosDeCartao: ReadonlySet<string>;
}

export function pagamentosDoPedido(pagamentos: PagamentoEmEdicao[], comParcelas: ReadonlySet<string>, deCartao: ReadonlySet<string>) {
  return pagamentos.map((p) => ({
    meioDePagamentoId: p.meioId,
    valor: centavosParaDecimal(p.valor),
    parcelas: comParcelas.has(p.meioId) ? Math.max(1, Number.parseInt(p.parcelas, 10) || 1) : 1,
    bandeira: deCartao.has(p.meioId) ? p.bandeira : null,
    primeiroVencimento: null,
    ...(p.troco ? { troco: centavosParaDecimal(p.troco) } : {}),
  }));
}

/** As peças de uma encomenda de volta ao pedido, para corrigir. O que já está separado não conta como falta de saldo. */
export function linhasDaEncomenda(encomenda: Pick<Encomenda, "itens">): LinhaDaEncomenda[] {
  return encomenda.itens.map((i) => ({ chave: i.id, skuId: i.skuId, referencia: i.referencia, nome: i.produto, produtoId: i.produtoId ?? undefined, imagemUrl: i.imagemUrl, tamanho: i.tamanho, quantidade: Number(i.solicitada), preco: Math.round(Number(i.precoUnitario) * 100), doEstoque: i.doEstoque, saldo: Number(i.solicitada), observacao: i.observacao ?? "" }));
}

export function montarPedidoDeEncomenda(d: DadosDoPedido): PedidoDeEncomenda {
  return {
    clienteId: d.clienteId,
    dataDoPedido: d.dataDoPedido,
    previsaoDeEntrega: d.previsaoDeEntrega,
    ...(d.horaDeEntrega ? { horaDeEntrega: d.horaDeEntrega } : {}),
    itens: d.linhas.map((l) => ({
      skuId: l.skuId,
      quantidade: l.quantidade,
      precoUnitario: centavosParaDecimal(l.preco),
      doEstoque: l.doEstoque,
      ...(l.skuId ? {} : { descricao: l.nome, tamanho: l.tamanho === SEM_TAMANHO ? null : l.tamanho }),
      ...(l.observacao?.trim() ? { observacao: l.observacao.trim() } : {}),
    })),
    pagamentos: pagamentosDoPedido(d.pagamentos, d.meiosComParcelas, d.meiosDeCartao),
    vencimentoDoRestante: d.vencimentoDoRestante || null,
    observacao: d.observacao.trim() || null,
  };
}

/** Quanto se digitou para um item (texto até conferir). Vazio é zero; lixo é NaN. */
export const quantidadeDigitada = (texto: string) => (/^\d{1,5}$/.test(texto.trim()) ? Number(texto.trim()) : texto.trim() === "" ? 0 : Number.NaN);

/** A produção digitada: só o que tem quantidade (positiva ou negativa, para corrigir). Inteiro com sinal opcional. */
export function producaoDigitada(texto: string): number {
  const t = texto.trim();
  if (t === "") return 0;
  return /^[+-]?\d{1,5}$/.test(t) ? Number(t) : Number.NaN;
}

/** As encomendas de outros clientes com peça pronta ainda não entregue: dá para levá-las na mesma entrega. Da mais antiga para a mais nova. */
export function prontasDeOutrosClientes<T extends Pick<EncomendaResumo, "id" | "numero" | "dataDoPedido" | "clienteId" | "status" | "fabricadas" | "entregues">>(resumos: T[], clienteId: string, exceto: string): T[] {
  return resumos
    .filter((e) => e.clienteId !== clienteId && e.id !== exceto && (e.status === "Aberta" || e.status === "EmProducao" || e.status === "Pronta") && Number(e.fabricadas) - Number(e.entregues) > 0)
    .sort((a, b) => a.dataDoPedido.localeCompare(b.dataDoPedido) || Number(a.numero) - Number(b.numero));
}

/** O que falta fabricar no item. */
export const faltaFabricar = (i: { solicitada: number | string; fabricada: number | string }) => Number(i.solicitada) - Number(i.fabricada);

/** O valor (em centavos) que ainda não foi cobrado de uma encomenda e já está a receber ou recebido, sem os cancelados. */
export const recebiveisDaEncomenda = (e: Pick<Encomenda, "recebiveis">) => e.recebiveis.filter((r) => r.status !== "Cancelado").reduce((soma, r) => soma + emCentavos(r.valor), 0);

/**
 * Os recebíveis das encomendas que passam para a venda: uma encomenda inteira por vez, da mais antiga para a mais nova, enquanto
 * cabem no total da venda. É a mesma regra do servidor, mostrada antes de a pessoa confirmar. Devolve o valor já coberto (centavos) e
 * as encomendas que levam o recebido.
 */
export function recebiveisQueAcompanham(encomendas: Pick<Encomenda, "id" | "numero" | "dataDoPedido" | "recebiveis">[], totalDaVenda: number): { jaCoberto: number; encomendaIds: string[] } {
  let jaCoberto = 0;
  const encomendaIds: string[] = [];
  const ordenadas = [...encomendas].sort((a, b) => a.dataDoPedido.localeCompare(b.dataDoPedido) || Number(a.numero) - Number(b.numero));
  for (const e of ordenadas) {
    const soma = recebiveisDaEncomenda(e);
    if (e.recebiveis.some((r) => r.status !== "Cancelado") && jaCoberto + soma <= totalDaVenda) {
      jaCoberto += soma;
      encomendaIds.push(e.id);
    }
  }
  return { jaCoberto, encomendaIds };
}

export interface LinhaDeEstoqueDaEntrega {
  chave: string;
  skuId: string;
  referencia: string;
  nome: string;
  tamanho: string;
  quantidade: number;
  preco: number;
}

export interface DadosDaEntrega {
  clienteId: string;
  data: string;
  /** O item de encomenda e quanto se entrega (só os com quantidade). */
  entregas: { itemDeEncomendaId: string; quantidade: number }[];
  estoque: LinhaDeEstoqueDaEntrega[];
  descontoDaVenda: number;
  pagamentos: PagamentoEmEdicao[];
  vencimentoDoRestante: string;
  observacao: string;
  meiosComParcelas: ReadonlySet<string>;
  meiosDeCartao: ReadonlySet<string>;
}

export function montarPedidoDeEntrega(d: DadosDaEntrega): PedidoDeEntrega {
  return {
    clienteId: d.clienteId,
    data: d.data,
    itens: d.entregas.map((e) => ({ itemDeEncomendaId: e.itemDeEncomendaId, quantidade: e.quantidade })),
    itensDeEstoque: d.estoque.map((l) => ({ skuId: l.skuId, quantidade: l.quantidade, precoUnitario: centavosParaDecimal(l.preco), desconto: "0.00" })),
    desconto: centavosParaDecimal(d.descontoDaVenda),
    pagamentos: pagamentosDoPedido(d.pagamentos, d.meiosComParcelas, d.meiosDeCartao),
    vencimentoDoRestante: d.vencimentoDoRestante || null,
    observacao: d.observacao.trim() || null,
  };
}

/** O que se pode fazer com a encomenda da lista; cada motivo vazio quer dizer que a ação vale. */
export function situacaoDaEncomenda(e: Pick<EncomendaResumo, "status" | "pedidas" | "fabricadas" | "entregues" | "producaoIniciadaEm">) {
  const encerrada = e.status === "Entregue" ? "A encomenda já foi toda entregue." : e.status === "Cancelada" ? "A encomenda está cancelada." : undefined;
  const faltaProduzir = Number(e.pedidas) - Number(e.fabricadas) > 0;
  const prontas = Number(e.fabricadas) - Number(e.entregues) > 0;
  const entregues = Number(e.entregues) > 0;
  const semProducao = faltaProduzir ? undefined : "Não há peça por produzir.";
  return {
    // O servidor recusa se algo já foi fabricado.
    podeVoltarParaAberta: e.status === "EmProducao" && Boolean(e.producaoIniciadaEm) && !entregues,
    motivoParaNaoIniciar: encerrada ?? semProducao ?? (e.status === "Aberta" ? undefined : "A produção já começou."),
    motivoParaNaoProduzir: encerrada ?? semProducao,
    motivoParaNaoEntregar: encerrada ?? (prontas ? undefined : "Ainda não há peça pronta para entregar."),
    motivoParaNaoAvisar: encerrada ?? (prontas && e.status !== "Aberta" ? undefined : "Ainda não há o que avisar."),
    motivoParaNaoCancelar: encerrada ?? (entregues ? "Só se cancela a encomenda sem nenhuma entrega." : undefined),
  };
}

/** "12/12/2026 às 15:30" (sem hora combinada, só a data). */
export function quandoSeEntrega(data: string, hora: string | null | undefined): string {
  return hora ? `${formatarData(data)} às ${hora.slice(0, 5)}` : formatarData(data);
}
