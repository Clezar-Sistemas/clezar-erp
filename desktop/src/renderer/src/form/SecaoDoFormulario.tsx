import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Bloco de um formulário: ícone, título e uma linha de descrição, com os campos embaixo.
 * Os campos se organizam numa grade de 12 colunas (`.col-span-*` nos filhos); por padrão, 2 colunas em tela larga.
 */
export function SecaoDoFormulario({
  icone,
  titulo,
  descricao,
  children,
  className,
}: {
  icone: ReactNode;
  titulo: string;
  descricao?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={titulo} className="border-t border-borda py-6 first:border-t-0 first:pt-2">
      <header className="mb-4 flex items-center gap-3">
        <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] text-primaria [&_svg]:size-5">
          {icone}
        </span>
        <div>
          <h3 className="font-semibold leading-tight">{titulo}</h3>
          {descricao && <p className="text-sm text-suave">{descricao}</p>}
        </div>
      </header>
      <div className={cn("grid gap-x-4 gap-y-4 sm:grid-cols-2", className)}>{children}</div>
    </section>
  );
}
