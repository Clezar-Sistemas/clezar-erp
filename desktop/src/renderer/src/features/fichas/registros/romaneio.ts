import type { DocumentoImpresso } from "@/shared/impressao/documento";
import { formatarData } from "@/shared/lib/formatos";
import { emReais } from "@/shared/relatorios/quadro";
import type { Ficha } from "./api";

/** O romaneio que vai com o revendedor: o que foi enviado, a preço de atacado, com onde assinar. */
export function romaneioDaFicha(ficha: Ficha): DocumentoImpresso {
  const pecas = ficha.itens.reduce((soma, i) => soma + Number(i.enviada), 0);
  const valor = ficha.itens.reduce((soma, i) => soma + Number(i.enviada) * Number(i.precoUnitario), 0);
  return {
    tipo: "ficha",
    titulo: `Romaneio ${ficha.referencia}`,
    campos: [
      ["Revendedor", ficha.revendedor],
      ["Enviada em", formatarData(ficha.dataDeEnvio)],
      ["Acerto até", ficha.prazoDeAcerto ? formatarData(ficha.prazoDeAcerto) : "sem prazo"],
      ...(Number(ficha.comissaoPercentual) > 0 ? [["Comissão", `${String(Number(ficha.comissaoPercentual)).replace(".", ",")}%`] as [string, string]] : []),
    ],
    colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
    linhas: ficha.itens.map((i) => [`${i.referencia} · ${i.produto}`, i.tamanho, String(Number(i.enviada)), emReais(i.precoUnitario), emReais(Number(i.enviada) * Number(i.precoUnitario))]),
    totais: [
      ["Peças", String(pecas)],
      ["Total no atacado", emReais(valor)],
    ],
    observacao: ficha.observacao,
    assinatura: ficha.revendedor,
    rodape: "Declaro que recebi as peças acima, em consignação.",
  };
}
