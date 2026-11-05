import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SecoesContexto } from "./contexto";
import { cn } from "@/shared/lib/utils";
import { IconeSeta } from "@/shared/ui/icones";

/** Igual ao `duration-200` do recolher/expandir abaixo. */
const DURACAO_DA_ANIMACAO_MS = 200;

/**
 * Uma parte do formulário: ícone e título numa linha fina que corta a tela de ponta a ponta, e os campos soltos embaixo, sem
 * cartão nem caixa em volta (a separação entre partes é a linha). Cada seção aparece nas abas do topo do formulário e pode ser
 * recolhida pela seta no fim da linha: de início, só a primeira vem aberta, e a aba do topo, além de ir até a seção, abre.
 * Recolhida, a seção continua montada (só escondida): o que foi digitado, e as fotos escolhidas, não se perdem.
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
  const id = `secao-${useId().replace(/:/g, "")}`;
  const idDoConteudo = `${id}-conteudo`;
  const controle = useContext(SecoesContexto);
  // O ícone é um elemento novo a cada render: fica de fora das dependências (senão registraria de novo sem parar).
  const iconeRef = useRef(icone);
  iconeRef.current = icone;
  const registrar = controle?.registrar;
  useEffect(() => registrar?.({ id, titulo, icone: iconeRef.current }), [registrar, id, titulo]);

  // Fora de um formulário padrão não há quem recolha: fica aberta.
  const aberta = controle ? controle.estaAberta(id) : true;

  // O corte (overflow-hidden) é o que faz a altura animar de 0 a auto, mas corta também as listas que abrem por cima dos campos
  // (dropdowns). Então só corta enquanto anima ou recolhida; assentada aberta, deixa solto.
  const [assentada, setAssentada] = useState(aberta);
  useEffect(() => {
    if (!aberta) {
      setAssentada(false);
      return;
    }
    const fim = setTimeout(() => setAssentada(true), DURACAO_DA_ANIMACAO_MS);
    return () => clearTimeout(fim);
  }, [aberta]);

  return (
    <section id={id} data-secao="" aria-label={titulo} className="scroll-mt-24">
      <h3 className="border-b border-borda-forte">
        <button
          type="button"
          aria-expanded={aberta}
          aria-controls={idDoConteudo}
          onClick={() => controle?.alternar(id)}
          className="flex w-full cursor-pointer items-center gap-2.5 pb-2.5 text-left font-semibold leading-tight"
        >
          <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center text-primaria [&_svg]:size-[18px]">
            {icone}
          </span>
          {titulo}
          {descricao && <span className="text-xs font-normal text-suave">{descricao}</span>}
          <IconeSeta aria-hidden="true" className={cn("ml-auto shrink-0 text-suave transition-transform", !aberta && "-rotate-90")} />
        </button>
      </h3>
      {/* A altura anima de 0 a auto pela grade (0fr -> 1fr); recolhida, o conteúdo sai também da ordem do Tab (inert). */}
      <div
        id={idDoConteudo}
        data-recolhida={aberta ? undefined : ""}
        inert={!aberta}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
          aberta ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        {/* O respiro de cima e as folgas laterais ficam dentro da área cortada: animam junto e não cortam o anel de foco dos campos. */}
        <div className={cn("-mx-1 min-h-0 px-1", !assentada && "overflow-hidden")}>
          <div className={cn("grid gap-x-5 gap-y-5 pb-1 pt-5 sm:grid-cols-2", className)}>{children}</div>
        </div>
      </div>
    </section>
  );
}
