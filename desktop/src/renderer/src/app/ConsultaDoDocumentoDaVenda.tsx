import { DetalheDaEncomenda } from "@/features/encomendas/registros/DetalheDaEncomenda";
import { DetalheDaFicha } from "@/features/fichas/registros/DetalheDaFicha";
import type { DocumentoDaVenda } from "@/features/vendas/registros/api";

/** A encomenda ou a ficha de uma venda, aberta por cima da lista de vendas. */
export function consultaDoDocumentoDaVenda(documento: DocumentoDaVenda, aoFechar: () => void, aoMudar: () => void) {
  return documento.tipo === "Ficha" ? <DetalheDaFicha fichaId={documento.id} aoFechar={aoFechar} aoMudar={aoMudar} /> : <DetalheDaEncomenda encomendaId={documento.id} aoFechar={aoFechar} aoMudar={aoMudar} />;
}
