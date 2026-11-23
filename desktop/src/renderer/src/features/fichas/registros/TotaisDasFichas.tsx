import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import type { TotaisDeFichas } from "./api";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

function Total({ rotulo, valor, detalhe, perigo }: { rotulo: string; valor: string; detalhe?: string; perigo?: boolean }) {
  return (
    <div className="flex min-w-40 flex-col gap-0.5">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={cn("text-base font-semibold tabular-nums", perigo && "text-perigo")}>
        {valor} {detalhe && <span className="text-xs font-normal text-suave">{detalhe}</span>}
      </dd>
    </div>
  );
}

/** Os totais do que a lista mostra: as fichas em aberto, as atrasadas e o que está com os revendedores. Seguem a busca e os filtros da lista. */
export function TotaisDasFichas({ totais }: { totais: TotaisDeFichas | null }) {
  const pecas = Number(totais?.pecasEmPoder ?? 0);
  return (
    <dl aria-label="Totais da lista" className="flex flex-wrap gap-x-10 gap-y-2 border-b border-borda px-6 py-3">
      <Total rotulo="Em aberto" valor={String(Number(totais?.emAberto ?? 0))} detalhe={Number(totais?.emAberto ?? 0) === 1 ? "ficha" : "fichas"} />
      <Total rotulo="Atrasadas" valor={String(Number(totais?.atrasadas ?? 0))} perigo={Number(totais?.atrasadas ?? 0) > 0} />
      <Total rotulo="Com os revendedores" valor={emReais(totais?.valorEmPoder ?? 0)} detalhe={`${pecas} ${pecas === 1 ? "peça" : "peças"}`} />
    </dl>
  );
}
