import type { DocumentoImpresso } from "@/shared/impressao/documento";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { trocoDosPagamentos } from "@/shared/pdv/tipos";
import { totalDaLinha, type LinhaDoCarrinho, type PagamentoEmEdicao } from "./valores";

interface Entrada {
  data: string;
  carrinho: LinhaDoCarrinho[];
  subtotal: number;
  descontoDaVenda: number;
  total: number;
  pagamentos: PagamentoEmEdicao[];
  nomeDoMeio: (meioId: string) => string;
  observacao: string;
}

/** A venda como está na tela, antes de registrar: serve para conferir com o cliente. Não é recibo nem documento fiscal. */
export function vendaEmElaboracao({ data, carrinho, subtotal, descontoDaVenda, total, pagamentos, nomeDoMeio, observacao }: Entrada): DocumentoImpresso {
  const pagamento = pagamentos.filter((p) => p.valor > 0).map((p) => `${nomeDoMeio(p.meioId)} ${formatarCentavos(p.valor)}`).join("; ");
  return {
    tipo: "venda",
    titulo: "Venda",
    campos: [
      ["Data", formatarData(data)],
      ["Pagamento", pagamento || "—"],
    ],
    colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
    linhas: carrinho.map((l) => [`${l.referencia} · ${l.nome}`, l.tamanho, String(l.quantidade), formatarCentavos(l.preco), formatarCentavos(totalDaLinha(l))]),
    totais: [...(descontoDaVenda > 0 ? ([["Subtotal", formatarCentavos(subtotal)], ["Desconto", formatarCentavos(descontoDaVenda)]] as [string, string][]) : []), ["Total", formatarCentavos(Math.max(total, 0))], ...(trocoDosPagamentos(pagamentos) > 0 ? ([["Troco", formatarCentavos(trocoDosPagamentos(pagamentos))]] as [string, string][]) : [])],
    observacao: observacao || null,
    rodape: "Venda ainda não registrada. Não é documento fiscal.",
  };
}
