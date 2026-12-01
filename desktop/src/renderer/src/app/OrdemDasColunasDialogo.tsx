import { createPortal } from "react-dom";
import { useOrdemDasColunas } from "@/app/ordemDasColunas";
import { Button } from "@/shared/ui/button";
import { Dialogo } from "@/shared/ui/Dialogo";
import { IconeDireita, IconeEsquerda } from "@/shared/ui/icones";

/** Escolha da ordem das colunas das telas de módulo. Cada troca já vale; não há o que salvar. */
export function OrdemDasColunasDialogo({ aoFechar }: { aoFechar: () => void }) {
  const { colunas, mover, restaurar } = useOrdemDasColunas();
  const seta = "inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-borda hover:bg-realce aria-disabled:cursor-not-allowed aria-disabled:opacity-35";

  // No body: o topo, de onde o menu abre, arrasta a janela, e o diálogo herdaria isso.
  return createPortal(
    <Dialogo aberto aoFechar={aoFechar} titulo="Ordem das colunas" largura="max-w-2xl">
      <p className="text-sm text-suave">Como as telas dos módulos aparecem para você neste computador.</p>
      <ol className="mt-4 grid grid-cols-3 gap-3">
        {colunas.map((coluna, posicao) => (
          <li key={coluna.id} className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-borda bg-fundo-suave p-3 text-center">
            <span className="flex min-h-10 items-center text-sm font-medium">{coluna.rotulo}</span>
            <span className="flex gap-2">
              <button type="button" className={seta} aria-label={`Mover ${coluna.rotulo} para a esquerda`} aria-disabled={posicao === 0} onClick={() => mover(coluna.id, -1)}>
                <IconeEsquerda />
              </button>
              <button type="button" className={seta} aria-label={`Mover ${coluna.rotulo} para a direita`} aria-disabled={posicao === colunas.length - 1} onClick={() => mover(coluna.id, 1)}>
                <IconeDireita />
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex justify-between gap-3">
        <Button variante="fantasma" onClick={restaurar}>
          Restaurar padrão
        </Button>
        <Button onClick={aoFechar}>Pronto</Button>
      </div>
    </Dialogo>,
    document.body,
  );
}
