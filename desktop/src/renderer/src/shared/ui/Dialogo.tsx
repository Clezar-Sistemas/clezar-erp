import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  /** Largura máxima da caixa, quando o conteúdo pede mais que o padrão (ex.: "max-w-xl"). */
  largura?: string;
  children: ReactNode;
}

/**
 * Diálogo modal sobre o elemento nativo <dialog>: prende o foco, fecha com Esc e devolve o foco a quem abriu.
 * Ao abrir, o foco vai para o primeiro elemento marcado com `data-foco-inicial` (se houver; senão, para o primeiro foco do
 * diálogo, como o navegador faz). Clicar fora da caixa fecha; clicar em qualquer parte dela, não.
 */
export function Dialogo({ aberto, aoFechar, titulo, largura, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) {
      dialogo.showModal();
      dialogo.querySelector<HTMLElement>("[data-foco-inicial]")?.focus();
    }
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => {
        // O <dialog> é a própria caixa (o padding é dele): o clique na margem interna também tem ele como alvo. Só vale como
        // "fora" o clique cujas coordenadas estão fora da caixa (o fundo escurecido).
        const caixa = ref.current;
        if (e.target !== caixa || !caixa) return;
        const area = caixa.getBoundingClientRect();
        const fora = e.clientX < area.left || e.clientX > area.right || e.clientY < area.top || e.clientY > area.bottom;
        if (fora) aoFechar();
      }}
      className={cn("m-auto w-full max-w-md rounded-padrao border border-borda bg-cartao p-6 shadow-lg", largura)}
    >
      <h2 id={idTitulo} className="text-lg font-semibold">
        {titulo}
      </h2>
      <div className="mt-3">{children}</div>
    </dialog>
  );
}
