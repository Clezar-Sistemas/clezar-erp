import { cn } from "@/shared/lib/utils";
import { SITUACOES_DO_CALENDARIO, type EncomendaNoDia } from "./calendario";
import { COR_DA_SITUACAO } from "./cores";

interface Props extends EncomendaNoDia {
  /** A linha miúda embaixo do nome (na semana, onde há altura para ela). */
  detalhe?: string;
  aoAbrir: (encomendaId: string) => void;
}

/** A entrega dentro de um dia do calendário, igual no mês e na semana: ponto da situação e nome do cliente. A atrasada vem tingida. */
export function EtiquetaDaEntrega({ encomenda, situacao, detalhe, aoAbrir }: Props) {
  return (
    <button
      type="button"
      title={`${encomenda.referencia} · ${encomenda.cliente} · ${SITUACOES_DO_CALENDARIO.find((s) => s.id === situacao)!.rotulo}`}
      className={cn("pointer-events-auto flex w-full min-w-0 shrink-0 items-start gap-1.5 rounded-md px-1.5 py-px text-left text-[0.72rem] leading-4 hover:brightness-95", situacao === "atrasada" ? "bg-[color-mix(in_oklab,var(--perigo)_12%,transparent)] text-perigo" : "bg-realce")}
      onClick={() => aoAbrir(encomenda.id)}
    >
      <span aria-hidden="true" className={cn("mt-[0.3rem] size-1.5 shrink-0 rounded-full", COR_DA_SITUACAO[situacao])} />
      <span className="min-w-0">
        <span className="block truncate">{encomenda.cliente}</span>
        {detalhe && <span className="block truncate opacity-70">{detalhe}</span>}
      </span>
    </button>
  );
}
