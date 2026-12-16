import type { ReactNode } from "react";
import { IconeAbrir } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** Um valor que leva a outro lugar (um documento, o estoque). Dentro de uma linha de lista, o clique nele não abre a linha. */
export function Vinculo({ titulo, modulo, aoClicar, className, children }: { titulo: string; /** O módulo de destino: o realce ganha a cor dele, não a da tela em que se está. */ modulo?: string; aoClicar: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      data-modulo={modulo}
      className={cn(
        // A caixa leva a cor do destino e se acende no mouse; a margem negativa mantém o texto alinhado aos das outras células.
        "group/vinculo -mx-1.5 inline-flex max-w-[calc(100%+0.75rem)] cursor-pointer items-center gap-1 rounded-md border border-[color-mix(in_oklab,var(--primaria)_30%,transparent)] bg-[color-mix(in_oklab,var(--primaria)_10%,transparent)] px-1.5 py-px align-baseline text-xs font-medium tabular-nums text-[var(--primaria-tinta)] transition-colors hover:border-[color-mix(in_oklab,var(--primaria)_60%,transparent)] hover:bg-[color-mix(in_oklab,var(--primaria)_20%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--primaria)]",
        className,
      )}
      title={titulo}
      onClick={(e) => {
        e.stopPropagation();
        aoClicar();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span className="truncate">{children}</span>
      <IconeAbrir width={11} height={11} aria-hidden="true" className="-mr-0.5 w-0 opacity-0 transition-all group-hover/vinculo:w-[11px] group-hover/vinculo:opacity-70 group-focus-visible/vinculo:w-[11px] group-focus-visible/vinculo:opacity-70" />
    </button>
  );
}
