import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * Uma parte do formulário: ícone (na cor do módulo), título e os campos soltos embaixo, sem cartão em volta. A separação entre partes é uma
 * linha fina (a primeira não tem). Fica tudo sempre à vista: não há abas nem recolher.
 * Os campos se organizam numa grade; por padrão, 2 colunas de 22rem em tela larga (`className` troca a grade).
 */
export function SecaoDoFormulario({ icone, titulo, descricao, children, className }: { icone?: ReactNode; titulo: string; descricao?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-4 border-t border-borda pt-6 first-of-type:border-t-0 first-of-type:pt-0">
      <h3 className="flex flex-wrap items-center gap-2.5 text-sm font-medium">
        {icone && (
          <span aria-hidden="true" className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_oklab,var(--primaria)_16%,transparent)] text-tinta [&_svg]:size-4">
            {icone}
          </span>
        )}
        {titulo}
        {descricao && <span className="text-xs font-normal text-suave">{descricao}</span>}
      </h3>
      <div className={cn("grid gap-x-6 gap-y-5 sm:grid-cols-[minmax(0,22rem)_minmax(0,22rem)]", className)}>{children}</div>
    </section>
  );
}
