import type { DocumentoImpresso } from "@/shared/impressao/documento";
import { formatarData } from "@/shared/lib/formatos";
import { emReais } from "@/shared/relatorios/quadro";
import type { Encomenda } from "./api";
import { quandoSeEntrega } from "./valores";

/** O pedido para entregar ao cliente: o que foi encomendado, para quando e quanto já foi pago. */
export function pedidoDaEncomenda(encomenda: Encomenda): DocumentoImpresso {
  return {
    tipo: "encomenda",
    titulo: `Pedido ${encomenda.referencia}`,
    campos: [
      ["Cliente", encomenda.cliente],
      ["Pedido em", formatarData(encomenda.dataDoPedido)],
      ["Previsão de entrega", quandoSeEntrega(encomenda.previsaoDeEntrega, encomenda.horaDeEntrega)],
    ],
    colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
    linhas: encomenda.itens.map((i) => [`${i.referencia} · ${i.produto}${i.observacao ? ` (${i.observacao})` : ""}`, i.tamanho, String(Number(i.solicitada)), emReais(i.precoUnitario), emReais(i.total)]),
    totais: [
      ["Total", emReais(encomenda.total)],
      ["Já recebido", emReais(encomenda.recebido)],
      ["Falta receber", emReais(Number(encomenda.total) - Number(encomenda.recebido))],
    ],
    observacao: encomenda.observacao,
  };
}
