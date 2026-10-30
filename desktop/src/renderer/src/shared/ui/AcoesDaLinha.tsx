import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

/** Ações de uma linha, alinhadas à esquerda da coluna de ações (ver, editar, inativar...). */
export function AcoesDaLinha({ children }: { children: ReactNode }) {
  return <div className="-ml-1.5 flex items-center justify-start gap-0.5">{children}</div>;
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
  gatilhoDeMenu,
}: {
  icone: ReactNode;
  rotulo: string;
  /** Recebe a posição do botão e a do cursor no clique (para abrir um menu junto dele). */
  aoClicar: (botao: DOMRect, cursor: { x: number; y: number }) => void;
  indisponivelPorque?: string;
  tom?: "perigo" | "info" | "alerta" | "sucesso" | "amarelo";
  /** O botão abre um menu: clicar nele com o menu aberto fecha (o menu não fecha antes, ao apertar o mouse). */
  gatilhoDeMenu?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={indisponivelPorque ?? rotulo}
      data-menu-gatilho={gatilhoDeMenu ? "" : undefined}
      aria-disabled={indisponivelPorque ? true : undefined}
      className={cn(
        "inline-flex size-7 cursor-pointer items-center [&_svg]:size-[1.125rem] justify-center rounded-padrao text-suave transition-colors hover:text-texto focus-visible:text-texto aria-disabled:cursor-not-allowed aria-disabled:opacity-40",
        // O destaque é só a cor do ícone, sem fundo.
        !indisponivelPorque && tom === "perigo" && "hover:text-acao-vermelho focus-visible:text-acao-vermelho",
        !indisponivelPorque && tom === "info" && "hover:text-acao-azul focus-visible:text-acao-azul",
        !indisponivelPorque && tom === "alerta" && "hover:text-alerta focus-visible:text-alerta",
        !indisponivelPorque && tom === "amarelo" && "hover:text-acao-amarelo focus-visible:text-acao-amarelo",
        !indisponivelPorque && tom === "sucesso" && "hover:text-acao-verde focus-visible:text-acao-verde",
      )}
      onClick={(e) => {
        e.stopPropagation();
        if (!indisponivelPorque) aoClicar(e.currentTarget.getBoundingClientRect(), { x: e.clientX, y: e.clientY });
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {icone}
    </button>
  );
}
