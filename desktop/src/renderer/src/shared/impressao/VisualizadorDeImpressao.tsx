import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { IconeFechar } from "@/shared/ui/icones";
import { Bancada } from "./Bancada";
import { fecharImpressao, useDocumentoParaImprimir } from "./fila";

/** A pré-visualização de impressão, em tela cheia por cima de tudo (inclusive de um diálogo que pediu a impressão). */
export function VisualizadorDeImpressao() {
  const documento = useDocumentoParaImprimir();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (documento && ref.current && !ref.current.open) ref.current.showModal();
  }, [documento]);

  // Sair da área logada não pode deixar o documento esperando para a próxima conta.
  useEffect(() => fecharImpressao, []);

  if (!documento) return null;
  return createPortal(
    <dialog
      ref={ref}
      aria-label="Pré-visualização de impressão"
      className="m-0 h-screen max-h-none w-screen max-w-none border-0 bg-cartao p-0 text-texto"
      onCancel={(e) => {
        e.preventDefault();
        fecharImpressao();
      }}
      // Os eventos de um portal sobem pela árvore do React: sem isso, um Enter aqui poderia registrar a tela de trás.
      onSubmit={(e) => e.stopPropagation()}
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-borda px-4 py-3">
          <h2 className="truncate text-lg font-semibold">Imprimir · {documento.titulo}</h2>
          <button type="button" aria-label="Fechar a pré-visualização" className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full hover:bg-realce" onClick={fecharImpressao}>
            <IconeFechar />
          </button>
        </header>
        <Bancada documento={documento} comSaida />
      </div>
    </dialog>,
    document.body,
  );
}
