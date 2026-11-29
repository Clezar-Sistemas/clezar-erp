import { useId, type ReactNode } from "react";
import { Label } from "@/shared/ui/campos";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

/** Rótulo e campo de um formulário de diálogo. Quem usa recebe o `id` para ligar o rótulo ao campo. */
export function Campo({ rotulo, ajuda, children, className }: { rotulo: string; ajuda?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className ?? "flex flex-col gap-1.5"}>
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} className="text-[0.8125rem] text-texto">
          {rotulo}
        </Label>
        {ajuda && <DicaDeAjuda texto={ajuda} />}
      </div>
      {children(id)}
    </div>
  );
}
