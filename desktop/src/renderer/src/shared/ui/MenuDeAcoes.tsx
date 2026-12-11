import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IconeDireita } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

export interface ItemDoMenu {
  id: string;
  rotulo: string;
  icone?: ReactNode;
  aoClicar: () => void;
  tom?: "perigo" | "info" | "alerta" | "sucesso" | "amarelo";
  /** Continua visível, mas não faz nada; o motivo aparece no tooltip. */
  indisponivelPorque?: string;
  /** Um grupo: ao passar o mouse (ou com a seta para a direita), estes abrem ao lado. */
  filhos?: ItemDoMenu[];
}

/**
 * Menu flutuante de ações (botão "mais opções" e botão direito do mouse), aberto em um ponto da tela.
 * Fecha ao escolher, com Esc, ao clicar fora ou ao rolar; as setas movem entre os itens.
 */
export function MenuDeAcoes({ x, y, itens, aoFechar, rotulo, centrarEmY = false }: { x: number; y: number; itens: ItemDoMenu[]; aoFechar: () => void; rotulo: string; centrarEmY?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [posicao, setPosicao] = useState({ x, y });
  const [aberto, setAberto] = useState<string | null>(null);

  // Mantém o menu inteiro dentro da janela.
  useLayoutEffect(() => {
    const caixa = ref.current?.getBoundingClientRect();
    if (!caixa) return;
    // `centrarEmY`: o ponto (x, y) fica no meio da borda esquerda da caixa (ex.: ao lado do botão que a abriu).
    const topo = centrarEmY ? y - caixa.height / 2 : y;
    setPosicao({ x: Math.max(4, Math.min(x, window.innerWidth - caixa.width - 4)), y: Math.max(4, Math.min(topo, window.innerHeight - caixa.height - 4)) });
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [x, y, centrarEmY]);

  useEffect(() => {
    // Qualquer clique fora fecha (inclusive o botão direito: quem abre outro menu o faz logo em seguida). O botão que
    // abre o menu fica de fora: é ele quem decide, no clique, se fecha ou muda o menu.
    const fora = (e: Event) => {
      const alvo = e.target as Element;
      if (!ref.current?.contains(alvo) && !alvo.closest?.("[data-menu-gatilho]")) aoFechar();
    };
    document.addEventListener("mousedown", fora);
    window.addEventListener("blur", aoFechar);
    window.addEventListener("resize", aoFechar);
    document.addEventListener("scroll", aoFechar, true);
    return () => {
      document.removeEventListener("mousedown", fora);
        window.removeEventListener("blur", aoFechar);
      window.removeEventListener("resize", aoFechar);
      document.removeEventListener("scroll", aoFechar, true);
    };
  }, [aoFechar]);

  function botao(item: ItemDoMenu, grupo = false) {
    return (
      <button
        type="button"
        role="menuitem"
        aria-haspopup={grupo ? "menu" : undefined}
        aria-expanded={grupo ? aberto === item.id : undefined}
        aria-disabled={item.indisponivelPorque ? true : undefined}
        title={item.indisponivelPorque}
        className="flex w-full cursor-pointer items-center gap-2 rounded-padrao px-3 py-2 text-left text-sm hover:bg-realce focus-visible:bg-realce aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent"
        onKeyDown={(e) => {
          if (grupo && e.key === "ArrowRight") {
            e.preventDefault();
            setAberto(item.id);
            const menu = e.currentTarget.parentElement;
            requestAnimationFrame(() => menu?.querySelector<HTMLElement>('[role="menu"] [role="menuitem"]')?.focus());
          }
        }}
        onClick={() => {
          if (item.indisponivelPorque) return;
          if (grupo) return setAberto(item.id);
          aoFechar();
          item.aoClicar();
        }}
      >
        {item.icone && (
          <span className={cn("text-suave", item.tom === "perigo" && "text-acao-vermelho", item.tom === "info" && "text-acao-azul", item.tom === "alerta" && "text-acao-amarelo", item.tom === "amarelo" && "text-acao-amarelo", item.tom === "sucesso" && "text-acao-verde")}>
            {item.icone}
          </span>
        )}
        {item.rotulo}
        {grupo && <IconeDireita aria-hidden="true" className="ml-auto size-4 text-suave" />}
      </button>
    );
  }

  /** O submenu abre à direita; sem espaço na janela, à esquerda. */
  const paraAEsquerda = posicao.x + 2 * 240 > window.innerWidth;

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft" && aberto) {
      e.preventDefault();
      setAberto(null);
      ref.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      aoFechar();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const nivel = (document.activeElement as HTMLElement | null)?.closest('[role="menu"]');
      const lista = [...(nivel?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].filter((i) => i.closest('[role="menu"]') === nivel);
      const i = lista.indexOf(document.activeElement as HTMLElement);
      lista[(i + (e.key === "ArrowDown" ? 1 : -1) + lista.length) % lista.length]?.focus();
    }
  }

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={rotulo}
      onKeyDown={aoTeclar}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: posicao.x, top: posicao.y }}
      className="fixed z-50 min-w-44 rounded-padrao border border-borda bg-cartao p-1 shadow-lg"
    >
      {itens.map((item) =>
        item.filhos ? (
          <div key={item.id} className="relative" onMouseEnter={() => setAberto(item.id)} onMouseLeave={() => setAberto(null)}>
            {botao(item, true)}
            {aberto === item.id && (
              <div role="menu" aria-label={item.rotulo} className={cn("absolute -top-1 min-w-52 whitespace-nowrap rounded-padrao border border-borda bg-cartao p-1 shadow-lg", paraAEsquerda ? "right-full" : "left-full")}>
                {item.filhos.map((filho) => (
                  <Fragment key={filho.id}>{botao(filho)}</Fragment>
                ))}
              </div>
            )}
          </div>
        ) : (
          <Fragment key={item.id}>{botao(item)}</Fragment>
        ),
      )}
    </div>
  );
}
