import type { ReactNode } from "react";
import { IconeColunas, IconeExportar, IconeImportar } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** Uma das metades. Parado, o lado de dentro não tem borda nem canto, e as duas parecem um botão só. */
function Metade({ lado, rotulo, icone, aoClicar }: { lado: "esquerda" | "direita"; rotulo: string; icone: ReactNode; aoClicar: () => void }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      className={cn(
        "group/metade relative flex h-full flex-1 cursor-pointer items-center justify-center border border-borda-forte bg-cartao transition-[border-radius,background-color] duration-200 ease-out hover:bg-realce focus-visible:bg-realce motion-reduce:transition-none [&_svg]:size-5",
        lado === "esquerda"
          ? "rounded-l-full border-r-0 group-has-[:focus-visible]:rounded-r-full group-has-[:focus-visible]:border-r group-hover:rounded-r-full group-hover:border-r"
          : "rounded-r-full border-l-0 group-has-[:focus-visible]:rounded-l-full group-has-[:focus-visible]:border-l group-hover:rounded-l-full group-hover:border-l",
      )}
      onClick={aoClicar}
    >
      <span className="opacity-0 transition-opacity duration-200 group-has-[:focus-visible]:opacity-100 group-hover:opacity-100 motion-reduce:transition-none">{icone}</span>
      <span aria-hidden="true" className="pointer-events-none invisible absolute bottom-full left-1/2 mb-2 w-max -translate-x-1/2 rounded-padrao border border-borda bg-cartao px-2 py-1 text-xs shadow-md group-hover/metade:visible group-focus-visible/metade:visible">
        {rotulo}
      </span>
    </button>
  );
}

/**
 * Um botão só para a planilha, que se divide em dois ao passar o mouse (ou ao focar, no teclado): importar de um lado, baixar do outro.
 * A largura não muda, então os vizinhos não saem do lugar. Com a grade vazia, o que se baixa é o modelo.
 */
export function BotaoDaPlanilha({ vazia, aoImportar, aoBaixar }: { vazia: boolean; aoImportar: () => void; aoBaixar: () => void }) {
  return (
    <div role="group" aria-label="Planilha" className="group relative flex h-11 w-36 gap-0 transition-[gap] duration-200 ease-out has-[:focus-visible]:gap-1.5 hover:gap-1.5 motion-reduce:transition-none">
      <Metade lado="esquerda" rotulo="Importar planilha" icone={<IconeImportar />} aoClicar={aoImportar} />
      <Metade lado="direita" rotulo={vazia ? "Baixar o modelo" : "Baixar a grade em planilha"} icone={<IconeExportar />} aoClicar={aoBaixar} />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm font-medium transition-opacity duration-200 group-has-[:focus-visible]:opacity-0 group-hover:opacity-0 motion-reduce:transition-none [&_svg]:size-4">
        <IconeColunas />
        Planilha
      </span>
    </div>
  );
}
