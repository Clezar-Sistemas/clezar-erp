import type { DocumentoImpresso } from "@/shared/impressao/documento";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import type { PagamentoEmEdicao } from "@/shared/pdv/tipos";
import { valorDaLinha, type LinhaDaEncomenda, quandoSeEntrega } from "./valores";

interface Entrada {
  data: string;
  previsao: string;
  hora?: string;
  linhas: LinhaDaEncomenda[];
  total: number;
  pagamentos: PagamentoEmEdicao[];
  nomeDoMeio: (meioId: string) => string;
  observacao: string;
}

/** A encomenda como está na tela, antes de registrar: o que foi pedido, para quando e o sinal combinado. */
export function encomendaEmElaboracao({ data, previsao, hora, linhas, total, pagamentos, nomeDoMeio, observacao }: Entrada): DocumentoImpresso {
  const sinal = pagamentos.filter((p) => p.valor > 0).map((p) => `${nomeDoMeio(p.meioId)} ${formatarCentavos(p.valor)}`).join("; ");
  const recebido = pagamentos.reduce((soma, p) => soma + p.valor, 0);
  return {
    tipo: "encomenda",
    titulo: "Pedido de encomenda",
    campos: [
      ["Pedido em", formatarData(data)],
      ["Previsão de entrega", previsao ? quandoSeEntrega(previsao, hora) : "—"],
      ["Sinal", sinal || "—"],
    ],
    colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
    linhas: linhas.map((l) => [`${l.referencia} · ${l.nome}${l.observacao?.trim() ? ` (${l.observacao.trim()})` : ""}`, l.tamanho, String(l.quantidade), formatarCentavos(l.preco), formatarCentavos(valorDaLinha(l))]),
    totais: [
      ["Total", formatarCentavos(total)],
      ["Sinal", formatarCentavos(recebido)],
      ["Falta receber", formatarCentavos(Math.max(total - recebido, 0))],
    ],
    observacao: observacao || null,
    rodape: "Encomenda ainda não registrada.",
  };
}
