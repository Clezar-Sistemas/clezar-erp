import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export type TomDoSelo = "neutro" | "sucesso" | "alerta" | "perigo" | "destaque";

const TONS: Record<TomDoSelo, string> = {
  neutro: "bg-fundo-suave text-texto",
  sucesso: "bg-sucesso-suave text-sucesso",
  alerta: "bg-alerta-suave text-alerta",
  perigo: "bg-perigo-suave text-perigo",
  // A cor do módulo em que a tela está (dentro de [data-modulo] a primária é a dele).
  destaque: "bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta",
};

/** Etiqueta curta de situação (ex.: "Atrasada", "Pronta"). Sempre com texto: a cor sozinha não basta para quem não a distingue. */
export function Selo({ tom = "neutro", children, className }: { tom?: TomDoSelo; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", TONS[tom], className)}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
