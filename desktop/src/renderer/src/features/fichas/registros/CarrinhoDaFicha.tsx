import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { IconeFechar } from "@/shared/ui/icones";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import { valorDaLinha, type LinhaDaFicha } from "./valores";

interface Props {
  linhas: LinhaDaFicha[];
  aoMudar: (linhas: LinhaDaFicha[]) => void;
  destacarSemSaldo: boolean;
  vazio?: string;
}

/** As peças que vão na ficha: só a quantidade se edita (o preço é o de atacado do produto, copiado ao enviar). */
export function CarrinhoDaFicha({ linhas, aoMudar, destacarSemSaldo, vazio = "Nenhuma peça ainda. Busque um produto acima." }: Props) {
  if (linhas.length === 0) return <p className="rounded-padrao border border-dashed border-borda px-3 py-5 text-center text-sm text-suave">{vazio}</p>;

  return (
    <div className="overflow-auto rounded-padrao border border-borda">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Peças da ficha</caption>
        <thead className="bg-fundo text-left text-xs text-suave">
          <tr>
            <th scope="col" className="px-2 py-1.5 font-normal">Produto</th>
            <th scope="col" className="w-24 px-2 py-1.5 text-right font-normal">Qtd.</th>
            <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Atacado</th>
            <th scope="col" className="w-28 px-2 py-1.5 text-right font-normal">Valor</th>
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
                  <Input aria-label={`Quantidade de ${nome}`} inputMode="numeric" autoComplete="off" className={cn("text-right tabular-nums", semSaldo && destacarSemSaldo && "border-perigo")} value={String(l.quantidade)} onFocus={(e) => e.currentTarget.select()} onChange={(e) => aoMudar(linhas.map((x) => (x.chave === l.chave ? { ...x, quantidade: Math.min(99_999, Number.parseInt(e.target.value.replace(/\D/g, ""), 10) || 0) } : x)))} />
                </td>
                <td className="px-2 py-1 text-right tabular-nums">{formatarCentavos(l.preco)}</td>
                <td className="px-2 py-1 text-right tabular-nums">{formatarCentavos(valorDaLinha(l))}</td>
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
