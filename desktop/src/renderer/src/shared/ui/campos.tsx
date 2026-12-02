import { useState, type ComponentProps } from "react";
import { IconeOlho, IconeOlhoRiscado } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-[2.875rem] w-full rounded-[0.875rem] border border-borda-campo bg-campo px-3 text-sm text-texto placeholder:text-suave disabled:opacity-60 aria-[invalid=true]:border-perigo focus-visible:border-foco focus-visible:shadow-[inset_0_0_0_1px_var(--foco)] focus-visible:outline-none aria-[invalid=true]:focus-visible:border-perigo aria-[invalid=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--perigo)]",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Texto de várias linhas (observações): o texto quebra sozinho ao chegar na borda do campo (palavra longa também), como no chat,
 * Enter quebra a linha de propósito, e a altura pode ser ajustada puxando o canto.
 */
export function AreaDeTexto({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={4}
      className={cn(
        "min-h-24 w-full resize-y whitespace-pre-wrap [overflow-wrap:anywhere] rounded-[0.875rem] border border-borda-campo bg-campo px-3 py-2 text-sm text-texto placeholder:text-suave disabled:resize-none disabled:opacity-60 aria-[invalid=true]:border-perigo focus-visible:border-foco focus-visible:shadow-[inset_0_0_0_1px_var(--foco)] focus-visible:outline-none aria-[invalid=true]:focus-visible:border-perigo aria-[invalid=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--perigo)]",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium", className)} {...props} />;
}

/** Campo de senha com botão para mostrar ou ocultar o que foi digitado. */
export function CampoSenha({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="relative">
      <Input type={visivel ? "text" : "password"} className={cn("pr-11", className)} {...props} />
      <button
        type="button"
        className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-suave transition-colors hover:text-texto focus-visible:bg-realce focus-visible:text-texto focus-visible:outline-none"
        aria-label={visivel ? "Ocultar a senha" : "Mostrar a senha"}
        aria-pressed={visivel}
        onClick={() => setVisivel((v) => !v)}
      >
        {visivel ? <IconeOlhoRiscado /> : <IconeOlho />}
      </button>
    </div>
  );
}
