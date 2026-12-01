import type { ReactNode } from "react";
import { useRealceDeslizante } from "@/shared/lib/useRealceDeslizante";
import { cn } from "@/shared/lib/utils";

export interface AbaEmPilula {
  id: string;
  rotulo: string;
  /** O ícone e o módulo que dá a cor dele. */
  icone?: ReactNode;
  modulo?: string;
}

interface Props {
  rotulo: string;
  abas: AbaEmPilula[];
  ativaId: string;
  aoAtivar: (id: string) => void;
  idDaAba: (id: string) => string;
  idDoPainel: (id: string) => string;
}

/** Abas numa pílula de vidro: o realce desliza até a aba escolhida. */
export function AbasEmPilula({ rotulo, abas, ativaId, aoAtivar, idDaAba, idDoPainel }: Props) {
  const { registrar, estilo } = useRealceDeslizante(ativaId, abas.length);

  return (
    <div role="tablist" aria-label={rotulo} className="vidro relative flex w-fit max-w-full flex-wrap gap-1 rounded-3xl border p-1">
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 rounded-full bg-realce transition-[translate,width,height] duration-300 ease-out"
        style={estilo}
      />
      {abas.map((a) => (
        <button
          key={a.id}
          ref={registrar(a.id)}
          type="button"
          role="tab"
          data-modulo={a.modulo}
          id={idDaAba(a.id)}
          aria-selected={a.id === ativaId}
          aria-controls={idDoPainel(a.id)}
          className={cn(
            "relative flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors [&_svg]:size-4 [&_svg]:text-[var(--modulo-icone,var(--primaria))]",
            a.id === ativaId ? "text-texto" : "text-suave hover:text-texto",
          )}
          onClick={() => aoAtivar(a.id)}
        >
          {a.icone}
          {a.rotulo}
        </button>
      ))}
    </div>
  );
}
