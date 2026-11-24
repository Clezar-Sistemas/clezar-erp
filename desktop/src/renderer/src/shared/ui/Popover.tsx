import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  /** O botão que abre o painel. Ele decide, no clique, se abre ou fecha: clicar com o painel aberto fecha. */
  gatilho: ReactNode;
  titulo: string;
  children: ReactNode;
  /** Barra de baixo do painel (botões). */
  rodape?: ReactNode;
}

/**
 * Painel que se abre logo abaixo de um botão da barra, sem escurecer a tela (diferente do diálogo).
 * Fecha com Esc ou ao clicar fora; clicar de novo no botão também fecha.
 */
export function Popover({ aberto, aoFechar, gatilho, titulo, children, rodape }: Props) {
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
        <section role="group" aria-label={titulo} className="menu-descendo absolute right-0 top-full z-30 mt-2 flex max-h-[min(34rem,70vh)] w-80 flex-col rounded-2xl border border-borda bg-cartao shadow-lg">
          <h2 className="px-5 pb-2 pt-4 text-base font-semibold">{titulo}</h2>
          <div className="min-h-0 flex-1 overflow-auto px-5 pb-3">{children}</div>
          {rodape && <div className="border-t border-borda px-5 py-3">{rodape}</div>}
        </section>
      )}
    </div>
  );
}
