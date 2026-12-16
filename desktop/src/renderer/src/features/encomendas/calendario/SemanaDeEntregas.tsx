import type { MouseEvent } from "react";
import { IconeMais } from "@/shared/ui/icones";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { deIso, DIAS_DE_FOLGA, horasDaSemana, linhaDaSemana, porHorario, POS_EXPEDIENTE, siglaDoMes, somarDias, type EncomendaNoDia } from "./calendario";
import { EtiquetaDaEntrega } from "./EtiquetaDaEntrega";
import { ALTURA_DA_LINHA } from "./MesDeEntregas";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
/** "09:00" para as linhas de uma hora; as outras não combinam hora nenhuma. */
const horaDaLinha = (linha: number | string | null) => (typeof linha !== "number" ? undefined : `${String(linha).padStart(2, "0")}:00`);
const ehFolga = (dia: string) => [0, 6].includes(deIso(dia).getDay());

interface Props {
  inicio: string;
  hoje: string;
  selecionado: string;
  doDia: Map<string, EncomendaNoDia[]>;
  aoSelecionar: (dia: string) => void;
  aoAbrir: (encomendaId: string) => void;
  /** O `ref` da rolagem para o lado, que corre pelos dias. */
  rolagem?: (no: HTMLElement | null) => void;
  /** O "+" de cada horário: quem abre o menu é o calendário. Sem hora na linha "Sem hora" e no pós-expediente. */
  aoCriar: (dia: string, evento: MouseEvent<HTMLButtonElement>, hora?: string) => void;
}

/** A semana por horário: uma coluna por dia e uma linha por hora; o que não tem hora combinada fica na primeira linha. */
export function SemanaDeEntregas({ inicio, hoje, selecionado, doDia, aoSelecionar, aoAbrir, aoCriar, rolagem }: Props) {
  const dias = Array.from({ length: 7 + 2 * DIAS_DE_FOLGA }, (_, i) => somarDias(inicio, i - DIAS_DE_FOLGA));
  const todas = dias.flatMap((d) => doDia.get(d) ?? []);
  const linhas = [...(todas.some((i) => linhaDaSemana(i.encomenda) === null) ? [null] : []), ...horasDaSemana(todas), POS_EXPEDIENTE];

  return (
    // A mesma moldura e a mesma altura do mês: as horas a dividem, e com muitas delas a rolagem é só aqui dentro.
    <div className={cn("overflow-hidden rounded-2xl border border-borda bg-cartao", ALTURA_DA_LINHA)}>
      <div ref={rolagem} className="relative h-[calc(var(--linha)*5+1.8rem)] overflow-auto overscroll-contain [overflow-anchor:none] [scrollbar-width:none]">
        {/* Sete dias cabem na largura; os da folga ficam fora dela, de um lado e do outro. A coluna da hora fica presa. */}
        <table className="h-full table-fixed border-collapse text-sm" style={{ width: `calc(6.5rem + max(100% - 6.5rem, 35rem) * ${dias.length} / 7)` }}>
          <caption className="sr-only">Entregas da semana por horário</caption>
          <thead className="sticky top-0 z-20 bg-cartao shadow-[0_1px_0_var(--borda)]">
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-[6.5rem] bg-cartao">
                <span className="sr-only">Hora</span>
              </th>
              {dias.map((d) => (
                <th key={d} scope="col" data-passo="" className="border-l border-borda p-0 font-normal">
                  <button
                    type="button"
                    aria-pressed={d === selecionado}
                    aria-current={d === hoje ? "date" : undefined}
                    aria-label={formatarData(d)}
                    className={cn("flex h-[1.8rem] w-full items-center gap-1.5 px-2.5 hover:bg-realce", ehFolga(d) && "bg-fundo-suave/55", d === selecionado && "bg-realce ring-1 ring-inset ring-borda-forte/50")}
                    onClick={() => aoSelecionar(d)}
                  >
                    <span className="text-[0.7rem] font-medium uppercase tracking-wide text-suave">{DIAS[deIso(d).getDay()]}</span>
                    <span className={cn("inline-flex size-5 items-center justify-center rounded-full text-[0.75rem] tabular-nums", d === hoje ? "bg-primaria font-semibold text-primaria-texto" : d < hoje ? "text-suave" : "font-medium")}>{deIso(d).getDate()}</span>
                    {deIso(d).getDate() === 1 && <span className="text-[0.65rem] font-medium uppercase text-suave">{siglaDoMes(d)}</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((hora) => (
              <tr key={hora ?? "sem"} className="border-b border-borda last:border-b-0">
                <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-cartao px-2.5 py-1.5 text-left align-top text-xs font-normal text-suave">
                  {hora === null ? "Sem hora" : hora === POS_EXPEDIENTE ? "Pós-expediente" : `${String(hora).padStart(2, "0")}:00`}
                </th>
                {dias.map((d) => (
                  <td key={d} className={cn("group relative h-12 border-l border-borda p-1 align-top hover:bg-realce", ehFolga(d) && "bg-fundo-suave/55")}>
                    <div className="flex flex-col gap-0.5">
                      {porHorario((doDia.get(d) ?? []).filter((i) => linhaDaSemana(i.encomenda) === hora)).map(({ encomenda, situacao }) => (
                        <EtiquetaDaEntrega key={encomenda.id} encomenda={encomenda} situacao={situacao} detalhe={[encomenda.horaDeEntrega?.slice(0, 5), encomenda.referencia].filter(Boolean).join(" ")} aoAbrir={aoAbrir} />
                      ))}
                    </div>
                    <button
                      type="button"
                      data-menu-gatilho=""
                      aria-label={`Criar em ${formatarData(d)}${horaDaLinha(hora) ? ` às ${horaDaLinha(hora)}` : hora === POS_EXPEDIENTE ? " no pós-expediente" : " sem hora"}`}
                      aria-haspopup="menu"
                      className="absolute right-1 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full bg-primaria text-primaria-texto opacity-0 hover:brightness-110 focus-visible:opacity-100 group-hover:opacity-100"
                      onClick={(e) => aoCriar(d, e, horaDaLinha(hora))}
                    >
                      <IconeMais width={14} height={14} />
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
