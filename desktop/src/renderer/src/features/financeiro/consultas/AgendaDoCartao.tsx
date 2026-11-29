import { Carregando } from "@/shared/ui/Estados";
import { formatarData } from "@/shared/lib/formatos";
import { reais } from "@/features/financeiro/titulos/valores";
import { carregarAgendaDoCartao } from "./api";
import { PeriodoDaConsulta, useConsultaDePeriodo } from "./useConsultaDePeriodo";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

function Resumo({ rotulo, valor }: { rotulo: string; valor: number | string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-padrao border border-borda bg-cartao px-4 py-3">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className="text-lg font-semibold tabular-nums">{reais(valor)}</dd>
    </div>
  );
}

/** Quanto o cartão deve cair em cada dia, por meio de pagamento (operadora): o bruto, a taxa retida e o líquido que entra na conta. */
export function AgendaDoCartao() {
  const consulta = useConsultaDePeriodo(carregarAgendaDoCartao);
  const agenda = consulta.dados;

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-start gap-2">
        <VoltarDoDesvio />
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Agenda do cartão</h1>
          <p className="text-sm text-suave">O que as operadoras ainda vão depositar, por dia e meio de pagamento. Considera só o que está em aberto.</p>
        </div>
      </header>

      <PeriodoDaConsulta {...consulta} />

      {!agenda ? (
        <Carregando rotulo="Carregando a agenda do cartão" linhas={4} />
      ) : (
        <>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            <Resumo rotulo="Bruto" valor={agenda.totalBruto} />
            <Resumo rotulo="Taxa das operadoras" valor={agenda.totalTaxa} />
            <Resumo rotulo="Líquido a receber" valor={agenda.totalLiquido} />
          </dl>

          {agenda.dias.length === 0 ? (
            <p className="text-sm text-suave">Nenhum recebimento de cartão em aberto neste período.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-borda">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Recebimentos do cartão por dia e meio de pagamento</caption>
                <thead>
                  <tr className="bg-fundo-suave text-left text-xs text-suave">
                    <th scope="col" className="px-3 py-2 font-medium">Dia</th>
                    <th scope="col" className="px-3 py-2 font-medium">Meio de pagamento</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Títulos</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Bruto</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Taxa</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Líquido</th>
                  </tr>
                </thead>
                <tbody>
                  {agenda.dias.map((d) => (
                    <tr key={`${d.data}-${d.meioDePagamentoId ?? d.meioDePagamento}`} className="border-t border-borda">
                      <th scope="row" className="px-3 py-1.5 text-left font-medium">{formatarData(d.data)}</th>
                      <td className="px-3 py-1.5">{d.meioDePagamento}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{d.titulos}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{reais(d.bruto)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-suave">{reais(d.taxa)}</td>
                      <td className="px-3 py-1.5 text-right font-medium tabular-nums">{reais(d.liquido)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
