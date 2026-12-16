import type { Encomenda } from "@/features/encomendas/registros/api";
import { faltaFabricar, producaoDigitada } from "@/features/encomendas/registros/valores";

/** As peças que a oficina faz: as que saem do estoque já nascem prontas. */
export const aFabricar = (encomenda: Encomenda) => encomenda.itens.filter((i) => !i.doEstoque);

/** O que se digitou numa encomenda, pronto para enviar; `problema` diz qual peça não aceita o número. */
export function lancamentoDaEncomenda(encomenda: Encomenda, digitados: Record<string, string>): { itens: { itemDeEncomendaId: string; quantidade: number }[]; problema?: string } {
  const itens: { itemDeEncomendaId: string; quantidade: number }[] = [];
  for (const item of aFabricar(encomenda)) {
    const quantidade = producaoDigitada(digitados[item.id] ?? "");
    const ficaria = Number(item.fabricada) + quantidade;
    if (Number.isNaN(quantidade) || ficaria > Number(item.solicitada) || ficaria < Number(item.entregue)) {
      return { itens: [], problema: `Confira ${encomenda.referencia}, ${item.referencia ?? item.produto} ${item.tamanho}: passa do pedido ou fica abaixo do já entregue.` };
    }
    if (quantidade !== 0) itens.push({ itemDeEncomendaId: item.id, quantidade });
  }
  return { itens };
}

/** Preenche o que falta de cada peça (o "Tudo pronto"). */
export const tudoPronto = (encomenda: Encomenda) => Object.fromEntries(aFabricar(encomenda).map((i) => [i.id, faltaFabricar(i) > 0 ? String(faltaFabricar(i)) : ""]));
