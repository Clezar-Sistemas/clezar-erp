import { Button } from "@/shared/ui/button";
import { IconeFechar } from "@/shared/ui/icones";
import { CampoMoeda } from "@/shared/inputs/CampoMoeda";
import { Input } from "@/shared/ui/campos";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import { totalDaLinha, type LinhaDoCarrinho } from "./valores";

interface Props {
  linhas: LinhaDoCarrinho[];
  aoMudar: (linhas: LinhaDoCarrinho[]) => void;
  destacarSemSaldo: boolean;
}

/** O carrinho: quantidade, preço e desconto de cada linha se editam na própria tabela. O saldo mostrado é o da busca; o servidor decide ao registrar. */
export function CarrinhoDaVenda({ linhas, aoMudar, destacarSemSaldo }: Props) {
  function alterar(chave: string, mudanca: Partial<LinhaDoCarrinho>) {
    aoMudar(linhas.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l)));
  }

  if (linhas.length === 0) return <p className="rounded-padrao border border-dashed border-borda px-3 py-6 text-center text-sm text-suave">O carrinho está vazio. Busque um produto acima.</p>;

  return (
    <div className="overflow-auto rounded-padrao border border-borda">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Itens da venda</caption>
        <thead className="bg-fundo text-left text-xs text-suave">
          <tr>
            <th scope="col" className="px-2 py-1.5 font-normal">Produto</th>
            <th scope="col" className="w-20 px-2 py-1.5 text-right font-normal">Qtd.</th>
            <th scope="col" className="w-32 px-2 py-1.5 text-right font-normal">Preço</th>
            <th scope="col" className="w-32 px-2 py-1.5 text-right font-normal">Desconto</th>
            <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Total</th>
            <th scope="col" className="w-10 px-2 py-1.5"><span className="sr-only">Remover</span></th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => {
            const semSaldo = l.quantidade > l.saldo;
            const nome = `${l.referencia} ${l.tamanho}`;
            return (
              <tr key={l.chave} className="border-t border-borda">
                <td className="px-2 py-1">
                  <span className="font-medium">{l.referencia}</span> · {l.nome} · <span className="font-medium">{l.tamanho}</span>
                  {semSaldo && destacarSemSaldo && <span className="ml-2 text-xs text-perigo">saldo {l.saldo}</span>}
                </td>
                <td className="px-1.5 py-1">
                  <Input aria-label={`Quantidade de ${nome}`} inputMode="numeric" autoComplete="off" className={cn("text-right tabular-nums", semSaldo && destacarSemSaldo && "border-perigo")} value={String(l.quantidade)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => alterar(l.chave, { quantidade: Math.min(99_999, Number.parseInt(e.target.value.replace(/\D/g, ""), 10) || 0) })} />
                </td>
                <td className="px-1.5 py-1">
                  <CampoMoeda aria-label={`Preço de ${nome}`} valor={l.preco} aoMudar={(preco) => alterar(l.chave, { preco, precoManual: true })} />
                </td>
                <td className="px-1.5 py-1">
                  <CampoMoeda aria-label={`Desconto de ${nome}`} valor={l.desconto} aoMudar={(desconto) => alterar(l.chave, { desconto })} />
                </td>
                <td className={cn("px-2 py-1 text-right tabular-nums", totalDaLinha(l) < 0 && "text-perigo")}>{formatarCentavos(Math.max(totalDaLinha(l), 0))}</td>
                <td className="px-1 py-1 text-center">
                  <Button type="button" variante="fantasma" tamanho="pequeno" aria-label={`Remover ${nome}`} onClick={() => aoMudar(linhas.filter((x) => x.chave !== l.chave))}>
                    <IconeFechar className="size-4" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
