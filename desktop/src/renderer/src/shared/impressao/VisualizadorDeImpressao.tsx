import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { IconeFechar } from "@/shared/ui/icones";
import { CLASSE_DE_TELA_CHEIA, useTelaCheia } from "@/shared/ui/telaCheia";
import { cn } from "@/shared/lib/utils";
import { Bancada } from "./Bancada";
import { fecharImpressao, useDocumentoParaImprimir } from "./fila";

/** A pré-visualização de impressão, na área de conteúdo (ou por cima de um diálogo que pediu a impressão). */
export function VisualizadorDeImpressao() {
  const documento = useDocumentoParaImprimir();
  const ref = useRef<HTMLDialogElement>(null);

  const tela = useTelaCheia(ref, documento !== null && documento !== undefined, fecharImpressao);

  // Sair da área logada não pode deixar o documento esperando para a próxima conta.
  useEffect(() => fecharImpressao, []);

  if (!documento) return null;
  return createPortal(
    <dialog
      ref={ref}
      aria-label="Pré-visualização de impressão"
      className={cn(CLASSE_DE_TELA_CHEIA, "bg-cartao text-texto")}
      tabIndex={-1}
      onKeyDown={tela.aoTeclar}
      onCancel={(e) => {
        e.preventDefault();
        fecharImpressao();
      }}
      // Os eventos de um portal sobem pela árvore do React: sem isso, um Enter aqui poderia registrar a tela de trás.
      onSubmit={(e) => e.stopPropagation()}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-borda px-4 py-3">
          <h2 className="truncate text-lg font-semibold">Imprimir · {documento.titulo}</h2>
          <button type="button" aria-label="Fechar a pré-visualização" className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full hover:bg-realce" onClick={fecharImpressao}>
            <IconeFechar />
          </button>
        </header>
        <Bancada documento={documento} comSaida />
      </div>
    </dialog>,
    tela.destino,
  );
}
