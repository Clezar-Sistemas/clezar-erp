import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Ações de uma linha de consulta, no fim dela (ver, editar, imprimir...). */
export function AcoesDaLinha({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-1">{children}</div>;
}

/**
 * Botão de ícone de uma linha. Não deixa o clique chegar à linha (que abre o registro no duplo clique).
 * Ação indisponível continua visível: `indisponivelPorque` explica o motivo (tooltip e leitor de tela).
 */
export function AcaoDaLinha({
  icone,
  rotulo,
  aoClicar,
  indisponivelPorque,
  tom,
}: {
  icone: ReactNode;
  rotulo: string;
  aoClicar: () => void;
  indisponivelPorque?: string;
  tom?: "perigo";
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={indisponivelPorque ?? rotulo}
      aria-disabled={indisponivelPorque ? true : undefined}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
        tom === "perigo" && "hover:text-perigo",
      )}
      onClick={(e) => {
        e.stopPropagation();
        if (!indisponivelPorque) aoClicar();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {icone}
    </button>
  );
}
