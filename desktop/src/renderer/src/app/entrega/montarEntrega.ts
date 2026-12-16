import type { Encomenda } from "@/features/encomendas/registros/api";
import { montarPedidoDeEntrega, recebiveisDaEncomenda, recebiveisQueAcompanham } from "@/features/encomendas/registros/valores";
import type { DadosDaVenda, LinhaDoCarrinho } from "@/features/vendas/registros/valores";

const emCentavos = (valor: number | string) => Math.round(Number(valor) * 100);

/** As peças prontas e ainda não entregues como linhas da venda, pelo preço do pedido. */
export function linhasProntas(encomenda: Encomenda): LinhaDoCarrinho[] {
  return encomenda.itens
    .filter((i) => Number(i.disponivel) > 0)
    .map((i) => ({
      chave: i.id,
      skuId: i.skuId ?? "",
      produtoId: i.produtoId ?? "",
      referencia: i.referencia,
      nome: i.produto,
      imagemUrl: i.imagemUrl,
      tamanho: i.tamanho,
      // A peça já está separada ou foi produzida para o pedido: não há saldo a conferir aqui.
      saldo: Number.MAX_SAFE_INTEGER,
      quantidade: Number(i.disponivel),
      precoVarejo: emCentavos(i.precoUnitario),
      precoAtacado: emCentavos(i.precoUnitario),
      preco: emCentavos(i.precoUnitario),
      precoManual: true,
      desconto: 0,
      daEncomenda: { itemId: i.id, referencia: encomenda.referencia, prontas: Number(i.disponivel) },
    }));
}

/** O que já foi cobrado nas encomendas que têm peça no carrinho e passa para a venda, e quanto disso ainda não entrou. */
export function jaCobrado(encomendas: Encomenda[], total: number, carrinho: LinhaDoCarrinho[]) {
  const noCarrinho = encomendas.filter((e) => carrinho.some((l) => l.quantidade > 0 && e.itens.some((i) => i.id === l.daEncomenda?.itemId)));
  const { jaCoberto, encomendaIds } = recebiveisQueAcompanham(noCarrinho, total);
  const recebido = noCarrinho
    .filter((e) => encomendaIds.includes(e.id))
    .flatMap((e) => e.recebiveis)
    .filter((r) => r.status !== "Cancelado")
    .reduce((soma, r) => soma + emCentavos(r.valorBaixado), 0);
  const cobrado = noCarrinho.filter((e) => encomendaIds.includes(e.id)).reduce((soma, e) => soma + recebiveisDaEncomenda(e), 0);
  return { coberto: jaCoberto, emAberto: Math.max(cobrado - recebido, 0) };
}

/** O pedido de entrega a partir do que está na tela de venda: as peças das encomendas e as avulsas do estoque. */
export function pedidoDaEntrega(clienteId: string, d: DadosDaVenda, vencimentoDoRestante: string) {
  return montarPedidoDeEntrega({
    clienteId,
    data: d.data,
    entregas: d.carrinho.flatMap((l) => (l.daEncomenda ? [{ itemDeEncomendaId: l.daEncomenda.itemId, quantidade: l.quantidade }] : [])),
    estoque: d.carrinho.filter((l) => !l.daEncomenda),
    descontoDaVenda: d.descontoDaVenda,
    pagamentos: d.pagamentos,
    vencimentoDoRestante,
    observacao: d.observacao,
    meiosComParcelas: d.meiosComParcelas,
    meiosDeCartao: d.meiosDeCartao,
  });
}
