import { useState, type ComponentProps } from "react";
import { IconeOlho, IconeOlhoRiscado } from "@/components/icones";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-padrao border border-borda-forte bg-fundo px-3 text-sm text-texto placeholder:text-suave disabled:opacity-60 aria-[invalid=true]:border-perigo focus-visible:border-foco focus-visible:shadow-[inset_0_0_0_1px_var(--foco)] focus-visible:outline-none aria-[invalid=true]:focus-visible:border-perigo aria-[invalid=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--perigo)]",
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
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-padrao text-suave hover:text-texto"
        aria-label={visivel ? "Ocultar a senha" : "Mostrar a senha"}
        aria-pressed={visivel}
        onClick={() => setVisivel((v) => !v)}
      >
        {visivel ? <IconeOlhoRiscado /> : <IconeOlho />}
      </button>
    </div>
  );
}
