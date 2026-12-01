import type { CSSProperties } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * O fundo do app: uma única luz larga e suave atrás dos painéis de vidro, na cor do módulo aberto (ou em `cor`, quando vier:
 * no Início, a da empresa). Nenhuma outra cor.
 */
export function Cenario({ modulo = "inicio", cor }: { modulo?: string; cor?: string }) {
  const estilo = cor ? ({ "--modulo": cor } as CSSProperties) : undefined;
  return <div aria-hidden="true" data-modulo={modulo} style={estilo} className={cn("cenario pointer-events-none absolute inset-0 -z-10", cor && "cenario-da-empresa")} />;
}
