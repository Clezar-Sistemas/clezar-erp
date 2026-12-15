import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** O botão que abre o painel. Ele decide, no clique, se abre ou fecha: clicar com o painel aberto fecha. */
  gatilho: ReactNode;
  titulo: string;
  children: ReactNode;
  /** Barra de baixo do painel (botões). */
  rodape?: ReactNode;
  /** Lado do botão em que o painel se alinha (padrão: direita, para botões no fim da barra). */
  alinhar?: "esquerda" | "direita";
  /** O conteúdo não rola: para painéis com listas suspensas, que precisam passar da borda. */
  semRolagem?: boolean;
}

/**
 * Painel que se abre logo abaixo de um botão da barra, por cima do conteúdo (nada muda de lugar) e sem escurecer a tela.
 * Fecha com Esc ou ao clicar fora; clicar de novo no botão também fecha.
 */
export function Popover({ aberto, aoFechar, gatilho, titulo, children, rodape, alinhar = "direita", semRolagem = false }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) fechar.current();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar.current();
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div ref={raiz} className="relative">
      {gatilho}
      {aberto && (
        <section
          role="group"
          aria-label={titulo}
          data-sobreposicao=""
          className={cn("menu-descendo absolute top-full z-30 mt-2 flex w-80 flex-col rounded-2xl border border-borda bg-cartao shadow-lg", alinhar === "direita" ? "right-0" : "left-0", !semRolagem && "max-h-[min(34rem,70vh)]")}
        >
          <h2 className="px-5 pb-2 pt-4 text-base font-semibold">{titulo}</h2>
          <div className={cn("px-5 pb-3", !semRolagem && "min-h-0 flex-1 overflow-auto")}>{children}</div>
          {rodape && <div className="border-t border-borda px-5 py-3">{rodape}</div>}
        </section>
      )}
    </div>
  );
}
