import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
}

/** Diálogo modal sobre o elemento nativo <dialog>: prende o foco, fecha com Esc e devolve o foco a quem abriu. */
export function Dialogo({ aberto, aoFechar, titulo, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) dialogo.showModal();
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
        if (e.target === ref.current) aoFechar();
      }}
      className="m-auto w-full max-w-md rounded-padrao border border-borda bg-cartao p-6 shadow-lg"
    >
      <h2 id={idTitulo} className="text-lg font-semibold">
        {titulo}
      </h2>
      <div className="mt-3">{children}</div>
    </dialog>
  );
}
