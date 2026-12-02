import { useState, type ReactNode } from "react";
import { IconeDireita, IconeEsquerda, IconeSeta } from "@/shared/ui/icones";
import { cn } from "@/shared/lib/utils";

/** As colunas da grade "conteúdo + painel": o painel aberto tem 21rem, recolhido vira uma faixa estreita. */
export function colunasComPainel(recolhida: boolean): string {
  return cn("grid grid-cols-1 transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none", recolhida ? "lg:grid-cols-[minmax(0,1fr)_3.25rem]" : "lg:grid-cols-[minmax(0,1fr)_21rem]");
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
  children: ReactNode;
}

/**
 * O painel da direita das telas (resumo da venda, detalhes do cadastro): em tela larga recolhe para uma faixa ao lado; em tela
 * estreita, onde fica abaixo do conteúdo, recolhe para cima. Recolhido, o conteúdo continua montado (só escondido).
 */
export function PainelLateral({ recolhida, aoAlternar, titulo, cabecalho, icone, children }: Props) {
  return (
    <aside aria-label={titulo} className={cn("superficie-de-trabalho border-t border-borda bg-cartao py-4 lg:border-l lg:border-t-0", recolhida ? "px-2" : "px-5")}>
      <div className="flex flex-col gap-5 lg:sticky lg:top-20">
        <div className={cn("flex items-center", recolhida ? "justify-center" : "justify-between")}>
          {!recolhida && (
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
            className="inline-flex size-8 items-center justify-center rounded-padrao text-suave hover:bg-realce hover:text-texto"
            aria-label={recolhida ? `Expandir ${titulo.toLowerCase()}` : `Recolher ${titulo.toLowerCase()}`}
            aria-expanded={!recolhida}
            title={recolhida ? `Expandir ${titulo.toLowerCase()}` : `Recolher ${titulo.toLowerCase()}`}
            onClick={aoAlternar}
          >
            <IconeDireita className={cn("hidden lg:block", recolhida && "lg:hidden")} />
            <IconeEsquerda className={cn("hidden", recolhida && "lg:block")} />
            <IconeSeta className={cn("lg:hidden", recolhida && "-rotate-90")} />
          </button>
        </div>
        <div hidden={recolhida} className="flex flex-col gap-5">
          {children}
        </div>
      </div>
    </aside>
  );
}

/** Um bloco do painel: título em maiúsculas e o conteúdo, que se recolhe pela seta (para cima) e se expande (para baixo). */
export function BlocoLateral({ titulo, icone, children }: { titulo: string; icone?: ReactNode; children: ReactNode }) {
  const [aberto, setAberto] = useState(true);
  return (
    <section className="flex flex-col gap-2">
      <h2>
        <button type="button" aria-expanded={aberto} className="flex w-full items-center gap-1.5 text-left text-xs font-bold uppercase tracking-wide text-suave hover:text-texto" onClick={() => setAberto((a) => !a)}>
          <IconeSeta className={cn("shrink-0 transition-transform", !aberto && "-rotate-90")} />
          {icone && <span aria-hidden="true" className="flex shrink-0 text-tinta [&_svg]:size-4">{icone}</span>}
          {titulo}
        </button>
      </h2>
      <div hidden={!aberto}>{children}</div>
    </section>
  );
}
