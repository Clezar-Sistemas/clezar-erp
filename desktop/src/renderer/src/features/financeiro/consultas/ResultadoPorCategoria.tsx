import { Carregando } from "@/shared/ui/Estados";
import { cn } from "@/shared/lib/utils";
import { reais } from "@/features/financeiro/titulos/valores";
import { carregarResultadoPorCategoria, type LinhaDoResultado } from "./api";
import { diaDaquiA, PeriodoDaConsulta, useConsultaDePeriodo } from "./useConsultaDePeriodo";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

function Resumo({ rotulo, valor, destaque }: { rotulo: string; valor: number | string; destaque?: boolean }) {
  const negativo = Number(valor) < 0;
  return (
    <div className="flex flex-col gap-0.5 rounded-padrao border border-borda bg-cartao px-4 py-3">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={cn("text-lg font-semibold tabular-nums", negativo && "text-perigo", destaque && !negativo && "text-sucesso")}>{reais(valor)}</dd>
    </div>
  );
}

function Tabela({ titulo, linhas, total }: { titulo: string; linhas: LinhaDoResultado[]; total: number | string }) {
  return (
    <section aria-label={titulo} className="flex min-w-72 flex-1 flex-col gap-2">
      <h2 className="text-sm font-medium">{titulo}</h2>
      {linhas.length === 0 ? (
        <p className="text-sm text-suave">Nada neste período.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-borda">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{titulo} por categoria</caption>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.categoriaId ?? "sem"} className="border-t border-borda first:border-t-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal">{l.categoria}</th>
                  <td className="px-3 py-1.5 text-right tabular-nums">{reais(l.valor)}</td>
                </tr>
              ))}
              <tr className="border-t border-borda bg-fundo-suave font-medium">
                <th scope="row" className="px-3 py-1.5 text-left font-medium">Total</th>
                <td className="px-3 py-1.5 text-right tabular-nums">{reais(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/**
 * O resultado do período pelo caixa: o que de fato entrou e saiu (pelas baixas, na data em que foram feitas), por categoria. As taxas que
 * as operadoras retiveram aparecem à parte; baixa estornada não conta. Começa no mês de hoje.
 */
export function ResultadoPorCategoria() {
  const consulta = useConsultaDePeriodo(carregarResultadoPorCategoria, { de: `${diaDaquiA(0).slice(0, 7)}-01`, ate: diaDaquiA(0) });
  const r = consulta.dados;

  return (
    <div className="flex flex-col gap-5 p-6">
      <header className="flex items-start gap-2">
        <VoltarDoDesvio />
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Resultado por categoria</h1>
          <p className="text-sm text-suave">O que entrou e saiu de fato no período, por categoria. Conta o que foi recebido e pago, não o que ainda vai vencer.</p>
        </div>
      </header>

      <PeriodoDaConsulta {...consulta} />

      {!r ? (
        <Carregando rotulo="Carregando o resultado" linhas={4} />
      ) : (
        <>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
            <Resumo rotulo="Receitas" valor={r.totalReceitas} />
            <Resumo rotulo="Taxas das operadoras" valor={r.totalTaxas} />
            <Resumo rotulo="Despesas" valor={r.totalDespesas} />
            <Resumo rotulo="Resultado" valor={r.resultado} destaque />
          </dl>
          <div className="flex flex-wrap gap-6">
            <Tabela titulo="Receitas" linhas={r.receitas} total={r.totalReceitas} />
            <Tabela titulo="Despesas" linhas={r.despesas} total={r.totalDespesas} />
          </div>
        </>
      )}
    </div>
  );
}
