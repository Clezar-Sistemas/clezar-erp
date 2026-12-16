import { useState, type ReactNode } from "react";
import { PainelLateral, colunasComPainel } from "@/shared/ui/PainelLateral";
import { cn } from "@/shared/lib/utils";

/**
 * O miolo e o rodapé da tela, no desenho das telas de trabalho (o mesmo do `FormularioPadrao`): conteúdo ao centro, o painel "Detalhes" à
 * direita quando há, e as ações presas ao pé.
 */
export function CorpoDoLote({ children, acoes, lateral, largo = false }: { children: ReactNode; acoes: ReactNode; lateral?: ReactNode; largo?: boolean }) {
  const [recolhida, setRecolhida] = useState(false);
  return (
    <>
      <div className={cn("flex-1", lateral ? colunasComPainel(recolhida) : "flex flex-col")}>
        <div className="min-w-0 px-6 pb-8 pt-2">
          <div className={cn("mx-auto flex w-full flex-col gap-6", !largo && "max-w-[46.5rem]")}>{children}</div>
        </div>
        {lateral && (
          <PainelLateral titulo="Detalhes" recolhida={recolhida} aoAlternar={() => setRecolhida((r) => !r)}>
            {lateral}
          </PainelLateral>
        )}
      </div>
      <div data-rodape-do-formulario="" className="superficie-de-trabalho sticky bottom-0 z-10 flex flex-wrap items-center justify-center gap-3 border-t border-borda px-6 py-3">
        {acoes}
      </div>
    </>
  );
}
