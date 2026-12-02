import { useId, type ReactNode } from "react";
import { Label } from "@/shared/ui/campos";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

/**
 * Rótulo e campo de um formulário de diálogo. Quem usa recebe o `id` para ligar o rótulo ao campo.
 * `icone` vai dentro do campo, à esquerda (telas de lançamento): acende ao passar o mouse e ao focar.
 */
export function Campo({ rotulo, ajuda, icone, children, className }: { rotulo: string; ajuda?: string; icone?: ReactNode; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className ?? "flex flex-col gap-1.5"}>
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} className="text-[0.8125rem] text-texto">
          {rotulo}
        </Label>
        {ajuda && <DicaDeAjuda texto={ajuda} />}
      </div>
      {icone ? (
        <div className="campo-com-icone relative">
          <span aria-hidden="true" className="icone-do-campo pointer-events-none absolute inset-y-0 left-3.5 z-[1] flex items-center [&_svg]:size-[1.125rem]">
            {icone}
          </span>
          {children(id)}
        </div>
      ) : (
        children(id)
      )}
    </div>
  );
}
