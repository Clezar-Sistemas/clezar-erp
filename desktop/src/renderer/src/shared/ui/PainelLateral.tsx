import { useEffect, useState, type ReactNode } from "react";
import { IconeDireita, IconeEsquerda, IconePainelLateral, IconeSeta } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** As colunas da grade "conteúdo + painel": o painel aberto tem 21rem, recolhido vira uma faixa estreita. */
export function colunasComPainel(recolhida: boolean): string {
  return cn("grid grid-cols-1 transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none", recolhida ? "lg:grid-cols-[minmax(0,1fr)_3.25rem]" : "lg:grid-cols-[minmax(0,1fr)_21rem]");
}

/** Falso enquanto dura a animação que começa quando `estado` muda. */
function useAssentado(estado: boolean): boolean {
  const [assentado, setAssentado] = useState(true);
  useEffect(() => {
    setAssentado(false);
    const espera = setTimeout(() => setAssentado(true), 320);
    return () => clearTimeout(espera);
  }, [estado]);
  return assentado;
}

interface Props {
  recolhida: boolean;
  aoAlternar: () => void;
  /** Nome do painel, para leitores de tela e para o botão ("Resumo", "Detalhes"). */
  titulo: string;
  /** Texto do cabeçalho com o painel aberto. */
  cabecalho?: string;
  /** Ícone antes do cabeçalho. */
  icone?: ReactNode;
  /** Sem texto no cabeçalho: só o botão com o ícone do painel, à direita. */
  semCabecalho?: boolean;
  children: ReactNode;
}

/**
 * O painel da direita das telas (resumo da venda, detalhes do cadastro): em tela larga recolhe para uma faixa ao lado; em tela
 * estreita, onde fica abaixo do conteúdo, recolhe para cima. Recolhido, o conteúdo continua montado (só escondido).
 */
export function PainelLateral({ recolhida, aoAlternar, titulo, cabecalho, icone, semCabecalho = false, children }: Props) {
  // Só corta a largura durante a animação e fechado: aberto e parado, menus e calendários podem passar da borda.
  const assentado = useAssentado(recolhida);
  return (
    <aside aria-label={titulo} className={cn("superficie-de-trabalho min-w-0 border-t border-borda bg-cartao py-4 lg:border-l lg:border-t-0", recolhida ? "px-2.5" : "px-5", (recolhida || !assentado) && "overflow-x-clip")}>
      {/* Preso ao rolar: com cabeçalho acima da grade, abaixo dele; sem (o painel sobe até o topo), rente ao topo. */}
      <div className={cn("flex flex-col gap-5 lg:sticky", semCabecalho ? "lg:top-4" : "lg:top-20")}>
        {/* O botão fica sempre à mesma distância da borda direita (a que o centraliza na faixa recolhida): não pula ao abrir e fechar. */}
        <div className={cn("flex items-center", recolhida ? "justify-end" : semCabecalho ? "absolute -right-2.5 top-0 z-[1] justify-end" : "-mr-2.5 justify-between")}>
          {!recolhida && !semCabecalho && (
            <span className="flex items-center gap-2 text-sm font-medium">
              {icone && (
                <span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-lg bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta [&_svg]:size-4">
                  {icone}
                </span>
              )}
              {cabecalho ?? titulo}
            </span>
          )}
          <button
            type="button"
            className="ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
            aria-label={recolhida ? `Expandir ${titulo.toLowerCase()}` : `Recolher ${titulo.toLowerCase()}`}
            aria-expanded={!recolhida}
            title={recolhida ? `Expandir ${titulo.toLowerCase()}` : `Recolher ${titulo.toLowerCase()}`}
            onClick={aoAlternar}
          >
            {semCabecalho ? (
              <IconePainelLateral />
            ) : (
              <>
                <IconeDireita className={cn("hidden lg:block", recolhida && "lg:hidden")} />
                <IconeEsquerda className={cn("hidden", recolhida && "lg:block")} />
                <IconeSeta className={cn("lg:hidden", recolhida && "-rotate-90")} />
              </>
            )}
          </button>
        </div>
        {/* Largura fixa (21rem menos as margens), para o texto não se reespremer enquanto a coluna anima; some e aparece esmaecendo. */}
        <div hidden={recolhida} className="flex flex-col gap-5 transition-[display,opacity] transition-discrete duration-200 starting:opacity-0 motion-reduce:transition-none lg:w-[18.5rem] [&[hidden]]:opacity-0">
          {children}
        </div>
      </div>
    </aside>
  );
}

/** Um bloco do painel: título em maiúsculas e o conteúdo, que se recolhe pela seta (para cima) e se expande (para baixo). */
export function BlocoLateral({ titulo, icone, children, iniciaAberto = true, fixo = false }: { titulo: string; icone?: ReactNode; children: ReactNode; /** Falso: o bloco nasce recolhido (a pessoa abre pela seta). */ iniciaAberto?: boolean; /** Sempre aberto, sem seta: o título só nomeia o bloco (e deixa espaço para o botão do painel, à direita). */ fixo?: boolean }) {
  const [aberto, setAberto] = useState(iniciaAberto);
  // Durante a animação o conteúdo é cortado; depois dela fica solto, para menus e o calendário dos campos poderem passar da borda do bloco.
  const assentado = useAssentado(aberto);
  const alternar = () => setAberto((a) => !a);
  if (fixo) {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2.5 pr-10 text-sm font-semibold text-texto">
          {icone && <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta [&_svg]:size-[1.125rem]">{icone}</span>}
          {titulo}
        </h2>
        <div>{children}</div>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <h2>
        <button type="button" aria-expanded={aberto} className="flex w-full items-center gap-2.5 text-left text-sm font-semibold text-texto transition-colors hover:text-tinta" onClick={alternar}>
          {icone && <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--primaria)_14%,transparent)] text-tinta [&_svg]:size-[1.125rem]">{icone}</span>}
          <span className="flex-1">{titulo}</span>
          <IconeSeta className={cn("size-4 shrink-0 text-suave transition-transform", !aberto && "-rotate-90")} />
        </button>
      </h2>
      {/* Abre e fecha deslizando: a altura anima de 0 a 1fr; fechado, o conteúdo fica fora do foco e da leitura (inert). */}
      <div inert={!aberto} aria-hidden={!aberto} className={cn("grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-out motion-reduce:transition-none", aberto ? "grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0")}>
        {/* `min-w-0`: sem isto um texto longo alarga a coluna da grade e o conteúdo vaza do painel. */}
        <div className={cn("min-h-0 min-w-0", aberto && assentado ? "overflow-visible" : "overflow-hidden")}>{children}</div>
      </div>
    </section>
  );
}
