import { useId, type ReactNode } from "react";
import { Label } from "@/shared/ui/campos";

/** Rótulo e campo de um formulário de diálogo. Quem usa recebe o `id` para ligar o rótulo ao campo. */
export function Campo({ rotulo, children, className }: { rotulo: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className ?? "flex flex-col gap-1.5"}>
      <Label htmlFor={id} className="text-[0.8125rem] text-texto">
        {rotulo}
      </Label>
      {children(id)}
    </div>
  );
}
