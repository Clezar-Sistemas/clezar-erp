import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import type { TotaisDeCompras } from "./api";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

function Total({ rotulo, valor, detalhe, apagado }: { rotulo: string; valor: number | string; detalhe: string; apagado?: boolean }) {
  return (
    <div className="flex min-w-44 flex-col gap-0.5">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={cn("text-base font-semibold tabular-nums", apagado && "text-suave")}>
        {emReais(valor)} <span className="text-xs font-normal text-suave">{detalhe}</span>
      </dd>
    </div>
  );
}

const compras = (n: number | string) => (Number(n) === 1 ? "1 compra" : `${Number(n)} compras`);

/** Os totais do que a lista mostra: o comprado (registradas) e o cancelado. Seguem a busca e os filtros da lista. */
export function TotaisDasCompras({ totais }: { totais: TotaisDeCompras | null }) {
  return (
    <dl aria-label="Totais da lista" className="flex flex-wrap gap-x-10 gap-y-2 border-b border-borda px-6 py-3">
      <Total rotulo="Comprado" valor={totais?.comprado ?? 0} detalhe={compras(totais?.registradas ?? 0)} />
      <Total rotulo="Cancelado" valor={totais?.cancelado ?? 0} detalhe={compras(totais?.canceladas ?? 0)} apagado />
    </dl>
  );
}
