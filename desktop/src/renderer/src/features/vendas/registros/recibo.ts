import type { DocumentoImpresso } from "@/shared/impressao/documento";
import { formatarData } from "@/shared/lib/formatos";
import { emReais } from "@/shared/relatorios/quadro";
import type { Venda } from "./api";

/** O recibo da venda, com as formas de pagamento. Não é documento fiscal e diz isso. */
export function reciboDaVenda(venda: Venda): DocumentoImpresso {
  const pagamentos = venda.pagamentos
    .filter((p) => p.status !== "Cancelado" && p.status !== "Substituido")
    .map((p) => `${p.meio ?? "A receber"} ${emReais(p.valor)}${p.pagador !== venda.pessoa ? `, paga ${p.pagador}` : ""} (${p.status === "Quitado" ? "recebido" : `vence ${formatarData(p.vencimento)}`})`)
    .join("; ");
  return {
    tipo: "venda",
    titulo: `Recibo ${venda.referencia}`,
    campos: [
      ["Cliente", venda.pessoa],
      ["Data", formatarData(venda.data)],
      ["Pagamento", pagamentos || "—"],
    ],
    colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
    linhas: venda.itens.map((i) => [`${i.referencia} · ${i.produto}`, i.tamanho, String(Number(i.quantidade)), emReais(i.precoUnitario), emReais(i.total)]),
    totais: [...(Number(venda.desconto) > 0 ? ([["Desconto", emReais(venda.desconto)]] as [string, string][]) : []), ["Total", emReais(venda.total)], ...(Number(venda.troco) > 0 ? ([["Troco", emReais(venda.troco)]] as [string, string][]) : [])],
    observacao: venda.observacao,
    rodape: "Este recibo não é documento fiscal.",
  };
}
