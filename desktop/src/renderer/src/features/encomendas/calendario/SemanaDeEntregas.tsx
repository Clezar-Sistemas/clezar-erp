import type { MouseEvent } from "react";
import { IconeMais } from "@/shared/ui/icones";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { deIso, DIAS_DE_FOLGA, horasDaSemana, linhaDaSemana, porHorario, POS_EXPEDIENTE, somarDias, type EncomendaNoDia } from "./calendario";
import { COR_DA_SITUACAO } from "./cores";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

interface Props {
  inicio: string;
  hoje: string;
  selecionado: string;
  doDia: Map<string, EncomendaNoDia[]>;
  aoSelecionar: (dia: string) => void;
  aoAbrir: (encomendaId: string) => void;
  /** O `ref` da rolagem para o lado, que corre pelos dias. */
  rolagem?: (no: HTMLElement | null) => void;
  /** O "+" do dia: quem abre o menu é o calendário. */
  aoCriar: (dia: string, evento: MouseEvent<HTMLButtonElement>) => void;
}

/** A semana por horário: uma coluna por dia e uma linha por hora; o que não tem hora combinada fica na primeira linha. */
export function SemanaDeEntregas({ inicio, hoje, selecionado, doDia, aoSelecionar, aoAbrir, aoCriar, rolagem }: Props) {
  const dias = Array.from({ length: 7 + 2 * DIAS_DE_FOLGA }, (_, i) => somarDias(inicio, i - DIAS_DE_FOLGA));
  const todas = dias.flatMap((d) => doDia.get(d) ?? []);
  const linhas = [...(todas.some((i) => linhaDaSemana(i.encomenda) === null) ? [null] : []), ...horasDaSemana(todas), POS_EXPEDIENTE];

  return (
    // Ocupa a altura que sobra na janela: as horas a dividem, e com muitas delas a rolagem é só aqui dentro.
    <div ref={rolagem} className="relative h-[calc(100vh-27rem)] min-h-64 overflow-auto overscroll-contain [overflow-anchor:none] [scrollbar-width:none]">
      {/* Sete dias cabem na largura; os da folga ficam fora dela, de um lado e do outro. A coluna da hora fica presa. */}
      <table className="h-full table-fixed border-collapse text-sm" style={{ width: `calc(7rem + max(100% - 7rem, 35rem) * ${dias.length} / 7)` }}>
        <caption className="sr-only">Entregas da semana por horário</caption>
        <thead className="sticky top-0 z-20 bg-cartao">
          <tr className="h-16">
            <th scope="col" className="sticky left-0 z-10 w-28 bg-cartao">
              <span className="sr-only">Hora</span>
            </th>
            {dias.map((d) => (
              <th key={d} scope="col" data-passo="" className="group relative p-0.5 font-normal">
                <button
                  type="button"
                  aria-pressed={d === selecionado}
                  aria-label={formatarData(d)}
                  className={cn("flex w-full flex-col items-center rounded-xl py-1.5 group-hover:bg-realce", d === selecionado && "bg-realce", d === hoje && "ring-2 ring-primaria")}
                  onClick={() => aoSelecionar(d)}
                >
                  <span className="text-xs text-suave">{DIAS[deIso(d).getDay()]}</span>
                  <span className="text-base font-medium">{deIso(d).getDate()}</span>
                </button>
                <button
                  type="button"
                  data-menu-gatilho=""
                  aria-label={`Criar em ${formatarData(d)}`}
                  aria-haspopup="menu"
                  className="absolute right-0 top-0 inline-flex size-7 items-center justify-center rounded-full bg-primaria text-primaria-texto opacity-0 hover:brightness-110 focus-visible:opacity-100 group-hover:opacity-100"
                  onClick={(e) => aoCriar(d, e)}
                >
                  <IconeMais width={16} height={16} />
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((hora) => (
            <tr key={hora ?? "sem"} className="border-t border-borda">
              <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-cartao py-2 pr-2 text-right align-top text-xs font-normal text-suave">
                {hora === null ? "Sem hora" : hora === POS_EXPEDIENTE ? "Pós-expediente" : `${String(hora).padStart(2, "0")}:00`}
              </th>
              {dias.map((d) => (
                <td key={d} className="h-12 border-l border-borda p-0.5 align-top">
                  {porHorario((doDia.get(d) ?? []).filter((i) => linhaDaSemana(i.encomenda) === hora)).map(({ encomenda, situacao }) => (
                    <button
                      key={encomenda.id}
                      type="button"
                      title={`${encomenda.referencia} · ${encomenda.cliente}`}
                      className="mb-0.5 flex w-full items-start gap-1.5 rounded-lg bg-realce px-1.5 py-1 text-left text-xs hover:brightness-95"
                      onClick={() => aoAbrir(encomenda.id)}
                    >
                      <span aria-hidden="true" className={cn("mt-1 size-2 shrink-0 rounded-full", COR_DA_SITUACAO[situacao])} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {encomenda.horaDeEntrega ? `${encomenda.horaDeEntrega.slice(0, 5)} ` : ""}
                          {encomenda.referencia}
                        </span>
                        <span className="block truncate text-suave">{encomenda.cliente}</span>
                      </span>
                    </button>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
