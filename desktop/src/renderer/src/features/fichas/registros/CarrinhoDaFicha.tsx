import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { ItemDoCarrinho } from "@/shared/pdv/ItemDoCarrinho";
import { valorDaLinha, type LinhaDaFicha } from "./valores";

interface Props {
  linhas: LinhaDaFicha[];
  aoMudar: (linhas: LinhaDaFicha[]) => void;
  destacarSemSaldo: boolean;
  vazio?: string;
}

/** As peças que vão na ficha: só a quantidade se edita (o preço é o de atacado do produto, copiado ao enviar). */
export function CarrinhoDaFicha({ linhas, aoMudar, destacarSemSaldo, vazio = "Nenhuma peça ainda. Busque um produto acima." }: Props) {
  if (linhas.length === 0) return <p className="rounded-2xl border border-dashed border-borda px-3 py-8 text-center text-sm text-suave">{vazio}</p>;

  return (
    <ul aria-label="Peças da ficha" className="flex flex-col gap-2">
      {linhas.map((l) => {
        const semSaldo = l.quantidade > l.saldo;
        return (
          <ItemDoCarrinho
            key={l.chave}
            imagemUrl={l.imagemUrl}
            produtoId={l.produtoId}
            nome={l.nome}
            referencia={l.referencia}
            tamanho={l.tamanho}
            rotuloAcessivel={`${l.referencia} ${l.tamanho}`}
            quantidade={l.quantidade}
            aoMudarQuantidade={(quantidade) => aoMudar(linhas.map((x) => (x.chave === l.chave ? { ...x, quantidade } : x)))}
            semSaldo={semSaldo && destacarSemSaldo}
            total={formatarCentavos(valorDaLinha(l))}
            aoRemover={() => aoMudar(linhas.filter((x) => x.chave !== l.chave))}
          >
            <span className="flex w-32 flex-col gap-1 text-[0.6875rem] text-suave">
              Atacado
              <span className="flex h-9 items-center text-sm tabular-nums text-texto">{formatarCentavos(l.preco)}</span>
            </span>
          </ItemDoCarrinho>
        );
      })}
    </ul>
  );
}
