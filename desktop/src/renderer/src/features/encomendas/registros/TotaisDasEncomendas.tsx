import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { cn } from "@/shared/lib/utils";
import type { TotaisDeEncomendas } from "./api";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

function Total({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: string; detalhe?: string; tom?: "perigo" | "alerta" }) {
  return (
    <div className="flex min-w-36 flex-col gap-0.5">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={cn("text-base font-semibold tabular-nums", tom === "perigo" && "text-perigo", tom === "alerta" && "text-alerta")}>
        {valor} {detalhe && <span className="text-xs font-normal text-suave">{detalhe}</span>}
      </dd>
    </div>
  );
}

/** Os totais do que a lista mostra: em andamento, atrasadas, próximas do prazo e o que falta entregar. Seguem a busca e os filtros da lista. */
export function TotaisDasEncomendas({ totais }: { totais: TotaisDeEncomendas | null }) {
  const atrasadas = Number(totais?.atrasadas ?? 0);
  const proximas = Number(totais?.proximas ?? 0);
  const pecas = Number(totais?.pecasAEntregar ?? 0);
  return (
    <dl aria-label="Totais da lista" className="flex flex-wrap gap-x-10 gap-y-2 border-b border-borda px-6 py-3">
      <Total rotulo="Em andamento" valor={String(Number(totais?.emAndamento ?? 0))} />
      <Total rotulo="Atrasadas" valor={String(atrasadas)} tom={atrasadas > 0 ? "perigo" : undefined} />
      <Total rotulo="Próximas do prazo" valor={String(proximas)} tom={proximas > 0 ? "alerta" : undefined} />
      <Total rotulo="A entregar" valor={emReais(totais?.valorAEntregar ?? 0)} detalhe={`${pecas} ${pecas === 1 ? "peça" : "peças"}`} />
    </dl>
  );
}
