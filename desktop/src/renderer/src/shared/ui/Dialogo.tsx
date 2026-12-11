import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/shared/lib/utils";
import { IconeFechar } from "@/shared/ui/icones";
import { CLASSE_DE_TELA_CHEIA, useTelaCheia } from "@/shared/ui/telaCheia";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  /** Largura máxima da caixa, quando o conteúdo pede mais que o padrão (ex.: "max-w-xl"). */
  largura?: string;
  /** Ocupa a área de conteúdo, como uma tela: o conteúdo cuida das próprias margens e da rolagem. */
  telaCheia?: boolean;
  /** Na tela cheia, o conteúdo traz o próprio cabeçalho (com o voltar): o título fica só para leitores de tela. */
  semCabecalho?: boolean;
  children: ReactNode;
}

/**
 * Diálogo modal sobre o elemento nativo <dialog>: prende o foco, fecha com Esc e devolve o foco a quem abriu.
 * Ao abrir, o foco vai para o primeiro elemento marcado com `data-foco-inicial` (se houver; senão, para o primeiro foco do
 * diálogo, como o navegador faz). Clicar fora da caixa fecha; clicar em qualquer parte dela, não.
 */
export function Dialogo({ aberto, aoFechar, titulo, largura, telaCheia = false, semCabecalho = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  const tela = useTelaCheia(ref, telaCheia && aberto, aoFechar);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo || telaCheia) return;
    if (aberto && !dialogo.open) {
      dialogo.showModal();
      dialogo.querySelector<HTMLElement>("[data-foco-inicial]")?.focus();
    }
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto, telaCheia]);

  // Fora da tela que o abriu: telas de lançamento são um <form>, e um <form> dentro de outro não envia (o clique em "Cadastrar" se perdia).
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onKeyDown={telaCheia ? tela.aoTeclar : undefined}
      tabIndex={telaCheia ? -1 : undefined}
      onClick={(e) => {
        // O <dialog> é a própria caixa (o padding é dele): o clique na margem interna também tem ele como alvo. Só vale como
        // "fora" o clique cujas coordenadas estão fora da caixa (o fundo escurecido).
        const caixa = ref.current;
        if (e.target !== caixa || !caixa) return;
        const area = caixa.getBoundingClientRect();
        const fora = e.clientX < area.left || e.clientX > area.right || e.clientY < area.top || e.clientY > area.bottom;
        if (fora) aoFechar();
      }}
      className={cn(
        telaCheia
          ? cn(CLASSE_DE_TELA_CHEIA, "bg-fundo-suave")
          : cn("m-auto w-full max-w-md rounded-padrao border border-borda bg-cartao p-6 shadow-lg", largura),
      )}
    >
      {semCabecalho ? (
        <h2 id={idTitulo} className="sr-only">
          {titulo}
        </h2>
      ) : (
      <div className={cn("flex items-start justify-between gap-4", telaCheia && "items-center border-b border-borda bg-cartao px-6 py-3")}>
        <h2 id={idTitulo} className="text-lg font-semibold">
          {titulo}
        </h2>
        <button
          type="button"
          className="-mr-2 inline-flex size-8 shrink-0 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
          aria-label="Fechar"
          title="Fechar"
          onClick={aoFechar}
        >
          <IconeFechar />
        </button>
      </div>
      )}
      <div className={telaCheia ? "min-h-0 flex-1" : "mt-3"}>{children}</div>
    </dialog>,
    telaCheia ? tela.destino : document.body,
  );
}
