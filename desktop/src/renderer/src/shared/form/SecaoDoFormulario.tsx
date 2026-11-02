import { useContext, useEffect, useId, useRef, type ReactNode } from "react";
import { SecoesContexto } from "./contexto";
import { cn } from "@/shared/lib/utils";

/**
 * Cartão de um formulário: ícone, título e uma linha de descrição, com os campos embaixo.
 * Cada seção aparece no atalho de seções do topo do formulário. Os campos se organizam numa grade de 12 colunas (`.col-span-*` nos filhos); por padrão, 2 colunas em tela larga.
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
  const id = `secao-${useId().replace(/:/g, "")}`;
  const registrar = useContext(SecoesContexto);
  // O ícone é um elemento novo a cada render: fica de fora das dependências (senão registraria de novo sem parar).
  const iconeRef = useRef(icone);
  iconeRef.current = icone;
  useEffect(() => registrar?.({ id, titulo, icone: iconeRef.current }), [registrar, id, titulo]);

  return (
    <section id={id} aria-label={titulo} className="scroll-mt-24 rounded-xl border border-borda bg-cartao p-5 shadow-[0_1px_2px_oklch(0.22_0.015_255/0.04)] sm:p-6">
      <header className="mb-5 flex items-center gap-3">
        <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_oklab,var(--primaria)_10%,transparent)] text-tinta [&_svg]:size-4">
          {icone}
        </span>
        <div>
          <h3 className="font-semibold leading-tight">{titulo}</h3>
          {descricao && <p className="text-xs text-suave">{descricao}</p>}
        </div>
      </header>
      <div className={cn("grid gap-x-4 gap-y-4 sm:grid-cols-2", className)}>{children}</div>
    </section>
  );
}
