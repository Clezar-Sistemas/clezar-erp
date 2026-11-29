import { useState } from "react";
import { Carregando } from "@/shared/ui/Estados";
import { formatarData } from "@/shared/lib/formatos";
import { cn } from "@/shared/lib/utils";
import { reais } from "@/features/financeiro/titulos/valores";
import { carregarFluxoDeCaixa, type FluxoDeCaixa as Fluxo } from "./api";
import { PeriodoDaConsulta, useConsultaDePeriodo } from "./useConsultaDePeriodo";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

function Resumo({ rotulo, valor, tom }: { rotulo: string; valor: number | string; tom?: "perigo" | "sucesso" }) {
  const negativo = Number(valor) < 0;
  return (
    <div className="flex flex-col gap-0.5 rounded-padrao border border-borda bg-cartao px-4 py-3">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={cn("text-lg font-semibold tabular-nums", (negativo || (tom === "perigo" && Number(valor) > 0)) && "text-perigo", tom === "sucesso" && !negativo && "text-sucesso")}>{reais(valor)}</dd>
    </div>
  );
}

/**
 * O fluxo de caixa projetado: o que se espera receber e pagar em cada vencimento do período e o saldo que isso deixa, a partir do saldo de
 * hoje das contas ativas. O que já venceu e continua aberto aparece à parte, no resumo: não tem dia.
 */
export function FluxoDeCaixa() {
  const consulta = useConsultaDePeriodo(carregarFluxoDeCaixa);
  const [semMovimento, setSemMovimento] = useState(false);
  const fluxo: Fluxo | null = consulta.dados;
  const dias = (fluxo?.dias ?? []).filter((d) => semMovimento || Number(d.aReceber) !== 0 || Number(d.aPagar) !== 0);

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-start gap-2">
        <VoltarDoDesvio />
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Fluxo de caixa</h1>
          <p className="text-sm text-suave">O que está em aberto, dia a dia, e o saldo que sobra. Considera só o que ainda não foi baixado.</p>
        </div>
      </header>

      <PeriodoDaConsulta {...consulta} />

      {!fluxo ? (
        <Carregando rotulo="Carregando o fluxo de caixa" linhas={4} />
      ) : (
        <>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            <Resumo rotulo="Saldo de hoje nas contas" valor={fluxo.saldoAtual} />
            <Resumo rotulo="A receber no período" valor={fluxo.totalAReceber} />
            <Resumo rotulo="A pagar no período" valor={fluxo.totalAPagar} />
            <Resumo rotulo="Saldo projetado no fim" valor={fluxo.saldoProjetado} />
            <Resumo rotulo="Atrasado a receber" valor={fluxo.atrasadoAReceber} tom="perigo" />
            <Resumo rotulo="Atrasado a pagar" valor={fluxo.atrasadoAPagar} tom="perigo" />
          </dl>

          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={semMovimento} onChange={(e) => setSemMovimento(e.target.checked)} />
            Mostrar os dias sem movimento
          </label>

          {dias.length === 0 ? (
            <p className="text-sm text-suave">Nada a receber nem a pagar neste período.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-borda">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">Fluxo de caixa por dia</caption>
                <thead>
                  <tr className="bg-fundo-suave text-left text-xs text-suave">
                    <th scope="col" className="px-3 py-2 font-medium">Dia</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">A receber</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">A pagar</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Saldo do dia</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Saldo acumulado</th>
                  </tr>
                </thead>
                <tbody>
                  {dias.map((d) => (
                    <tr key={d.data} className="border-t border-borda">
                      <th scope="row" className="px-3 py-1.5 text-left font-medium">{formatarData(d.data)}</th>
                      <td className="px-3 py-1.5 text-right tabular-nums">{Number(d.aReceber) === 0 ? "" : reais(d.aReceber)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{Number(d.aPagar) === 0 ? "" : reais(d.aPagar)}</td>
                      <td className={cn("px-3 py-1.5 text-right tabular-nums", Number(d.saldo) < 0 && "text-perigo")}>{Number(d.saldo) === 0 ? "" : reais(d.saldo)}</td>
                      <td className={cn("px-3 py-1.5 text-right font-medium tabular-nums", Number(d.saldoAcumulado) < 0 && "text-perigo")}>{reais(d.saldoAcumulado)}</td>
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
