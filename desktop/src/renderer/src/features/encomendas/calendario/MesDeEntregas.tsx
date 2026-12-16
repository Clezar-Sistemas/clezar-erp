import type { MouseEvent, Ref } from "react";
import { IconeMais } from "@/shared/ui/icones";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { deIso, porHorario, siglaDoMes, type DiaDoCalendario, type EncomendaNoDia } from "./calendario";
import { EtiquetaDaEntrega } from "./EtiquetaDaEntrega";

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
/** A altura de uma semana do mês; a visão por semana usa a mesma conta para o quadro ter o mesmo tamanho. */
export const ALTURA_DA_LINHA = "[--linha:clamp(5.75rem,calc((100vh-19.5rem)/5),12rem)]";
/** Quantas encomendas aparecem pelo nome num dia; o resto vira "+N". */
const POR_DIA = 2;

interface Props {
  hoje: string;
  dias: DiaDoCalendario[];
  selecionado: string;
  doDia: Map<string, EncomendaNoDia[]>;
  /** A rolagem contínua, semana a semana. */
  rolagem: Ref<HTMLDivElement>;
  menuAbertoEm?: string;
  aoSelecionar: (dia: string) => void;
  aoAbrir: (encomendaId: string) => void;
  aoCriar: (dia: string, evento: MouseEvent<HTMLButtonElement>) => void;
}

/** O mês em grade: o número no canto, hoje marcado e as entregas do dia pelo nome do cliente. */
export function MesDeEntregas({ hoje, dias, selecionado, doDia, rolagem, menuAbertoEm, aoSelecionar, aoAbrir, aoCriar }: Props) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-borda bg-cartao", ALTURA_DA_LINHA)}>
      <div className="grid grid-cols-7 border-b border-borda">
        {DIAS_DA_SEMANA.map((nome) => (
          <span key={nome} className="px-2.5 py-1.5 text-[0.7rem] font-medium uppercase tracking-wide text-suave">
            {nome}
          </span>
        ))}
      </div>
      <div ref={rolagem} className="relative grid h-[calc(var(--linha)*5)] grid-cols-7 content-start overflow-y-auto overscroll-contain [overflow-anchor:none] [scrollbar-width:none]">
        {dias.map((d, i) => {
          const itens = porHorario(doDia.get(d.iso) ?? []);
          const fimDeSemana = [0, 6].includes(deIso(d.iso).getDay());
          const ehHoje = d.iso === hoje;
          const ativo = d.iso === selecionado;
          return (
            <div key={d.iso} data-passo={i % 7 === 0 ? "" : undefined} className={cn("group relative h-[var(--linha)] min-w-0 border-b border-borda", i % 7 !== 0 && "border-l", fimDeSemana && "bg-fundo-suave/55")}>
              {/* O dia inteiro é clicável; os nomes e o "+" ficam por cima. */}
              <button
                type="button"
                aria-pressed={ativo}
                aria-current={ehHoje ? "date" : undefined}
                aria-label={`${formatarData(d.iso)}${itens.length > 0 ? `, ${itens.length === 1 ? "1 encomenda" : `${itens.length} encomendas`}` : ""}`}
                className={cn("absolute inset-0 group-hover:bg-realce", ativo && "bg-realce ring-1 ring-inset ring-borda-forte/50")}
                onClick={() => aoSelecionar(d.iso)}
              />
              <div className="pointer-events-none relative flex h-full flex-col gap-0.5 overflow-hidden p-1">
                <span className="mb-0.5 flex items-center gap-1" aria-hidden="true">
                  <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-[0.8rem] tabular-nums", ehHoje ? "bg-primaria font-semibold text-primaria-texto" : d.iso < hoje ? "text-suave" : "font-medium")}>{d.dia}</span>
                  {d.inicioDeMes && <span className="text-[0.65rem] font-medium uppercase text-suave">{siglaDoMes(d.iso)}</span>}
                </span>
                {itens.slice(0, POR_DIA).map(({ encomenda, situacao }) => (
                  <EtiquetaDaEntrega key={encomenda.id} encomenda={encomenda} situacao={situacao} aoAbrir={aoAbrir} />
                ))}
                {itens.length > POR_DIA && <span className="px-1.5 text-[0.68rem] leading-3 text-suave">+{itens.length - POR_DIA} mais</span>}
              </div>
              <button
                type="button"
                aria-label={`Criar em ${formatarData(d.iso)}`}
                data-menu-gatilho=""
                aria-haspopup="menu"
                aria-expanded={menuAbertoEm === d.iso}
                className="absolute right-1 top-1 inline-flex size-6 items-center justify-center rounded-full bg-primaria text-primaria-texto opacity-0 hover:brightness-110 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100"
                onClick={(e) => aoCriar(d.iso, e)}
              >
                <IconeMais width={14} height={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
