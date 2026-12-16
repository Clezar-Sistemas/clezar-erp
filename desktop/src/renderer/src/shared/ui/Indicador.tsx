import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

interface Props {
  rotulo: string;
  valor: ReactNode;
  /** A linha miúda embaixo do número: de onde ele vem ou o que o compara. */
  detalhe?: ReactNode;
  tom?: "normal" | "perigo" | "alerta" | "sucesso";
  /** Com clique, o cartão vira filtro (ou atalho). */
  aoClicar?: () => void;
  ativo?: boolean;
}

const TOM = { normal: "", perigo: "text-perigo", alerta: "text-alerta", sucesso: "text-sucesso" } as const;

/** Um número em destaque dos painéis: rótulo, valor e, se ajudar, uma linha de contexto. */
export function Indicador({ rotulo, valor, detalhe, tom = "normal", aoClicar, ativo }: Props) {
  const conteudo = (
    <>
      <span className="block text-xs text-suave">{rotulo}</span>
      <span className={cn("mt-1 block text-2xl font-semibold tabular-nums", TOM[tom])}>{valor}</span>
      {detalhe && <span className="mt-0.5 block text-xs text-suave">{detalhe}</span>}
    </>
  );
  const classe = cn("rounded-2xl border border-borda bg-cartao px-4 py-3 text-left", ativo && "border-borda-forte bg-realce");
  return aoClicar ? (
    <button type="button" className={cn(classe, "cursor-pointer hover:bg-realce")} aria-pressed={ativo} onClick={aoClicar}>
      {conteudo}
    </button>
  ) : (
    <div className={classe}>{conteudo}</div>
  );
}
