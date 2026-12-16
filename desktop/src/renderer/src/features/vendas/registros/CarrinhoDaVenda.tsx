import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { CampoDoItem, ItemDoCarrinho } from "@/shared/pdv/ItemDoCarrinho";
import { totalDaLinha, type LinhaDoCarrinho } from "./valores";

interface Props {
  linhas: LinhaDoCarrinho[];
  aoMudar: (linhas: LinhaDoCarrinho[]) => void;
  destacarSemSaldo: boolean;
}

/** O carrinho: cada item é um cartão, e quantidade, preço e desconto se editam nele. O saldo mostrado é o da busca; o servidor decide ao registrar. */
export function CarrinhoDaVenda({ linhas, aoMudar, destacarSemSaldo }: Props) {
  function alterar(chave: string, mudanca: Partial<LinhaDoCarrinho>) {
    aoMudar(linhas.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l)));
  }

  if (linhas.length === 0) return <p className="rounded-2xl border border-dashed border-borda px-3 py-8 text-center text-sm text-suave">O carrinho está vazio. Busque um produto acima.</p>;

  return (
    <ul aria-label="Itens da venda" className="flex flex-col gap-2">
      {linhas.map((l) => {
        const semSaldo = l.quantidade > l.saldo;
        const nome = `${l.referencia} ${l.tamanho}`;
        return (
          <ItemDoCarrinho
            key={l.chave}
            imagemUrl={l.imagemUrl}
            produtoId={l.produtoId}
            nome={l.nome}
            referencia={l.referencia}
            tamanho={l.tamanho}
            rotuloAcessivel={nome}
            quantidade={l.quantidade}
            aoMudarQuantidade={(quantidade) => alterar(l.chave, { quantidade: l.daEncomenda ? Math.min(quantidade, l.daEncomenda.prontas) : quantidade })}
            semSaldo={semSaldo && destacarSemSaldo}
            total={formatarCentavos(Math.max(totalDaLinha(l), 0))}
            totalNegativo={totalDaLinha(l) < 0}
            aoRemover={() => aoMudar(linhas.filter((x) => x.chave !== l.chave))}
            rodape={l.daEncomenda && <span className="text-xs text-suave">Da {l.daEncomenda.referencia}: {l.daEncomenda.prontas} pronta(s)</span>}
          >
            <CampoDoItem rotulo="Preço">
              <CampoMoeda aria-label={`Preço de ${nome}`} disabled={Boolean(l.daEncomenda)} valor={l.preco} aoMudar={(preco) => alterar(l.chave, { preco, precoManual: true })} />
            </CampoDoItem>
            <CampoDoItem rotulo="Desconto">
              <CampoMoeda aria-label={`Desconto de ${nome}`} disabled={Boolean(l.daEncomenda)} valor={l.desconto} aoMudar={(desconto) => alterar(l.chave, { desconto })} />
            </CampoDoItem>
          </ItemDoCarrinho>
        );
      })}
    </ul>
  );
}
