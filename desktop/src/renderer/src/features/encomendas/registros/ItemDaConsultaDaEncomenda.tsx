import { CampoDoItem } from "@/shared/pdv/ItemDoCarrinho";
import { ItemDaConsulta, ValorDoItem } from "@/shared/pdv/ItemDaConsulta";
import { Input } from "@/shared/ui/campos";
import { Selo } from "@/shared/ui/selo";
import { emReais } from "@/shared/relatorios/quadro";
import type { ItemDaEncomenda } from "./api";
import { faltaFabricar } from "./valores";

interface Props {
  item: ItemDaEncomenda;
  /** Com ele, o cartão traz o campo do que foi fabricado agora. */
  producao?: { valor: string; focar: boolean; aoMudar: (valor: string) => void };
}

/** Um item da encomenda consultada, no mesmo cartão em que se lança: a foto, o andamento da peça e o que se fabricou agora. */
export function ItemDaConsultaDaEncomenda({ item, producao }: Props) {
  const rotulo = `${item.referencia} ${item.tamanho}`;
  return (
    <ItemDaConsulta imagemUrl={item.imagemUrl} produtoId={item.produtoId ?? undefined} nome={item.produto} referencia={item.referencia} tamanho={item.tamanho} selos={item.doEstoque && <Selo tom="neutro">do estoque</Selo>} rodape={item.observacao}>
      <ValorDoItem rotulo="Pedido">{Number(item.solicitada)}</ValorDoItem>
      <ValorDoItem rotulo="Pronto">{Number(item.fabricada)}</ValorDoItem>
      {!item.doEstoque && <ValorDoItem rotulo="Falta">{faltaFabricar(item)}</ValorDoItem>}
      <ValorDoItem rotulo="Entregue">{Number(item.entregue)}</ValorDoItem>
      <ValorDoItem rotulo="A entregar">{Number(item.disponivel)}</ValorDoItem>
      <ValorDoItem rotulo="Preço">{emReais(item.precoUnitario)}</ValorDoItem>
      <ValorDoItem rotulo="Total">{emReais(item.total)}</ValorDoItem>
      {producao && (
        <CampoDoItem rotulo="Fabricou agora">
          <Input aria-label={`Fabricou agora de ${rotulo}`} inputMode="numeric" autoComplete="off" autoFocus={producao.focar} className="text-right tabular-nums" value={producao.valor} onFocus={(e) => e.currentTarget.select()} onChange={(e) => producao.aoMudar(e.target.value.replace(/[^\d+-]/g, "").slice(0, 6))} />
        </CampoDoItem>
      )}
    </ItemDaConsulta>
  );
}
