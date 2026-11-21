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
 * Os campos se organizam numa grade de 12 colunas (`.col-span-*` nos filhos); por padrão, 2 colunas de 22rem em tela larga, juntas à esquerda (o que sobra à direita fica livre). Em toda seção o conteúdo termina onde terminam as duas colunas (`sm:max-w-[49.5rem]`: o recuo, as duas colunas e o vão entre elas), mesmo nas que têm grade própria ou uma coluna só (uma tabela, as fotos): `className="sm:grid-cols-1"`. Em toda seção, de qualquer tela, o conteúdo entra 3rem à direita do título (`sm:pl-12`), para a linha do título não competir com os campos; as grades próprias (12 colunas) só trocam as colunas e mantêm o recuo.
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

  // Abrir pela seta: a tela acompanha a seção crescendo, para o que abriu ficar à vista sem precisar rolar. (Abrir pela aba do topo
  // já rola por conta própria até a seção, então não entra aqui.)
  const abriuPelaSeta = useRef(false);
  const jaMontou = useRef(false);
  const secaoRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!jaMontou.current) {
      jaMontou.current = true;
      return;
    }
    if (!aberta || !abriuPelaSeta.current || !secaoRef.current) return;
    abriuPelaSeta.current = false;
    return acompanharAbertura(secaoRef.current, DURACAO_DA_ANIMACAO_MS + 60);
  }, [aberta]);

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
    <section ref={secaoRef} id={id} data-secao="" aria-label={titulo} className="scroll-mt-24">
      <h3 className="border-b border-borda-forte">
        <button
          type="button"
          aria-expanded={aberta}
          aria-controls={idDoConteudo}
          onClick={() => {
            abriuPelaSeta.current = !aberta;
            controle?.alternar(id);
          }}
          className="flex w-full cursor-pointer items-center gap-2.5 pb-3 text-left text-[0.95rem] font-medium leading-tight"
        >
          <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center text-suave [&_svg]:size-[18px]">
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
          <div className={cn("grid gap-x-10 gap-y-7 pb-1 pt-6 sm:max-w-[49.5rem] sm:pl-12 sm:grid-cols-[minmax(0,22rem)_minmax(0,22rem)]", className)}>{children}</div>
        </div>
      </div>
    </section>
  );
}

/** A área rolável mais próxima da seção (a que tem barra de rolagem de verdade). */
function areaDeRolagem(elemento: HTMLElement): HTMLElement | null {
  for (let pai = elemento.parentElement; pai; pai = pai.parentElement) {
    const { overflowY } = getComputedStyle(pai);
    if (overflowY === "auto" || overflowY === "scroll") return pai;
  }
  return null;
}

/**
 * Durante a animação de abrir, empurra a rolagem para baixo na mesma medida em que a seção cresce, até o fim dela aparecer
 * acima da barra de ações do rodapé. Nunca rola a ponto de esconder o título da seção atrás da barra do topo. Se a pessoa
 * rolar por conta própria, para. Devolve a função que cancela.
 */
function acompanharAbertura(secao: HTMLElement, duracaoMs: number): () => void {
  const area = areaDeRolagem(secao);
  if (!area) return () => undefined;
  const margemDoTopo = Number.parseFloat(getComputedStyle(secao).scrollMarginTop) || 0;
  const inicio = performance.now();
  let quadro = 0;
  let parou = false;

  const parar = () => {
    parou = true;
    cancelAnimationFrame(quadro);
  };
  const eventos = ["wheel", "touchmove", "keydown"] as const;
  for (const e of eventos) window.addEventListener(e, parar, { passive: true, capture: true, once: true });

  const passo = () => {
    if (parou) return;
    const areaBox = area.getBoundingClientRect();
    const rodape = area.querySelector<HTMLElement>("[data-rodape-do-formulario]");
    const limiteDeBaixo = rodape ? rodape.getBoundingClientRect().top : areaBox.bottom;
    const box = secao.getBoundingClientRect();
    const faltaDescer = box.bottom + 16 - limiteDeBaixo;
    const podeSubir = box.top - (areaBox.top + margemDoTopo);
    const delta = Math.min(faltaDescer, podeSubir);
    if (delta > 0) area.scrollTop += delta;
    if (performance.now() - inicio < duracaoMs) quadro = requestAnimationFrame(passo);
  };
  quadro = requestAnimationFrame(passo);

  return () => {
    parar();
    for (const e of eventos) window.removeEventListener(e, parar, { capture: true });
  };
}
