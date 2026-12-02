import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/utils";
import { IconeFechar } from "@/shared/ui/icones";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  /** Largura da gaveta, quando o conteúdo pede mais que o padrão (ex.: "max-w-lg"). */
  largura?: string;
  children: ReactNode;
}

/**
 * Painel que desliza da direita sobre a tela atual, para um desvio rápido (cadastrar um cliente no meio de uma venda)
 * sem trocar de tela nem perder o que está preenchido atrás. Usa o <dialog> nativo, como o Dialogo: prende o foco, fecha com
 * Esc, devolve o foco a quem abriu e fecha ao clicar no fundo escurecido.
 */
export function Gaveta({ aberto, aoFechar, titulo, largura, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const gaveta = ref.current;
    if (!gaveta) return;
    if (aberto && !gaveta.open) {
      gaveta.showModal();
      gaveta.querySelector<HTMLElement>("[data-foco-inicial]")?.focus();
    }
    if (!aberto && gaveta.open) gaveta.close();
  }, [aberto]);

  // Fora da tela que o abriu: telas de lançamento são um <form>, e um <form> dentro de outro não envia (o clique em "Cadastrar" se perdia).
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => {
        // Só vale como "fora" o clique no fundo escurecido, não o que cai na margem interna da própria gaveta.
        const caixa = ref.current;
        if (e.target !== caixa || !caixa) return;
        const area = caixa.getBoundingClientRect();
        if (e.clientX < area.left || e.clientX > area.right || e.clientY < area.top || e.clientY > area.bottom) aoFechar();
      }}
      className={cn("gaveta m-0 ml-auto h-dvh max-h-none w-full max-w-md border-l border-borda bg-cartao p-6 shadow-lg", largura)}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={idTitulo} className="text-lg font-semibold">
          {titulo}
        </h2>
        <button
          type="button"
          className="-mr-2 -mt-1 inline-flex size-8 shrink-0 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
          aria-label="Fechar"
          title="Fechar"
          onClick={aoFechar}
        >
          <IconeFechar />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </dialog>,
    document.body,
  );
}
