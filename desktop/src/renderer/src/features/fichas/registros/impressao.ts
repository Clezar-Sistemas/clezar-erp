import type { DocumentoImpresso } from "@/shared/impressao/documento";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import type { LinhaDaFicha } from "./valores";

interface Entrada {
  revendedor: string;
  data: string;
  prazo: string;
  comissao: string;
  carrinho: LinhaDaFicha[];
  pecas: number;
  valor: number;
  observacao: string;
}

/** A ficha como está na tela, antes de enviar: o romaneio para conferir, com onde o revendedor assina. */
export function fichaEmElaboracao({ revendedor, data, prazo, comissao, carrinho, pecas, valor, observacao }: Entrada): DocumentoImpresso {
  return {
    titulo: "Romaneio da ficha",
    campos: [
      ["Revendedor", revendedor || "—"],
      ["Envio em", formatarData(data)],
      ["Acerto até", prazo ? formatarData(prazo) : "sem prazo"],
      ["Comissão", `${comissao || "0"}%`],
    ],
    colunas: [{ titulo: "Produto" }, { titulo: "Tamanho" }, { titulo: "Qtd.", numero: true }, { titulo: "Preço", numero: true }, { titulo: "Total", numero: true }],
    linhas: carrinho.map((l) => [`${l.referencia} · ${l.nome}`, l.tamanho, String(l.quantidade), formatarCentavos(l.preco), formatarCentavos(l.quantidade * l.preco)]),
    totais: [
      ["Peças", String(pecas)],
      ["Total no atacado", formatarCentavos(valor)],
    ],
    observacao: observacao || null,
    assinatura: revendedor || undefined,
    rodape: "Declaro que recebi as peças acima, em consignação.",
  };
}
