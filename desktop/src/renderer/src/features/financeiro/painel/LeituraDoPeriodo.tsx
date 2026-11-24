import { useCallback, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { valorDePeriodo, type ParamsGrid } from "@/shared/grid/logica";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarTotais, type TotaisDeTitulos } from "@/features/financeiro/titulos/api";
import { RAIZ_DO_TITULO } from "@/features/financeiro/titulos/valores";
import { janelaDoPeriodo, PERIODOS_DO_PAINEL, saldoPrevisto, type PeriodoDoPainel } from "./periodo";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));
const params = (vencimento: string): ParamsGrid => ({ busca: "", filtros: { vencimento }, ordenar: [], pagina: 1, tamanho: 1 });

/** Leitura do período: o que há a receber e a pagar nos próximos dias, o que já venceu e o saldo previsto. */
export function LeituraDoPeriodo({ hoje }: { hoje: string }) {
  const [periodo, setPeriodo] = useState<PeriodoDoPainel>("mes");
  const [dados, setDados] = useState<{ receber: TotaisDeTitulos; pagar: TotaisDeTitulos } | null>(null);
  const [falhou, setFalhou] = useState(false);

  const carregar = useCallback(() => {
    const { de, ate } = janelaDoPeriodo(hoje, PERIODOS_DO_PAINEL.find((p) => p.id === periodo)!.dias);
    const pedido = params(valorDePeriodo(de, ate));
    Promise.all([carregarTotais("receber", pedido), carregarTotais("pagar", pedido)])
      .then(([receber, pagar]) => {
        if (receber && pagar) {
          setDados({ receber, pagar });
          setFalhou(false);
        } else setFalhou(true);
      })
      .catch(() => setFalhou(true));
  }, [hoje, periodo]);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DO_TITULO.receber, carregar);
  useAoMudar(RAIZ_DO_TITULO.pagar, carregar);

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar o financeiro" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />;
  if (!dados) return <Carregando rotulo="Carregando o financeiro" linhas={3} />;

  const saldo = saldoPrevisto(Number(dados.receber.aVencer), Number(dados.pagar.aVencer));
  return (
    <section aria-label="Leitura do período" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Leitura do período</h2>
        <div role="group" aria-label="Período" className="flex gap-1">
          {PERIODOS_DO_PAINEL.map((p) => (
            <Button key={p.id} tamanho="pequeno" variante={p.id === periodo ? "primaria" : "contorno"} aria-pressed={p.id === periodo} onClick={() => setPeriodo(p.id)}>
              {p.rotulo}
            </Button>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
        <Cartao rotulo="A receber no período" valor={emReais(dados.receber.aVencer)} />
        <Cartao rotulo="A pagar no período" valor={emReais(dados.pagar.aVencer)} />
        <Cartao rotulo="Saldo previsto" valor={emReais(saldo)} tom={saldo < 0 ? "perigo" : "normal"} />
        <Cartao rotulo="Recebimentos vencidos" valor={emReais(dados.receber.vencido)} tom={Number(dados.receber.vencido) > 0 ? "perigo" : "normal"} />
        <Cartao rotulo="Contas a pagar vencidas" valor={emReais(dados.pagar.vencido)} tom={Number(dados.pagar.vencido) > 0 ? "perigo" : "normal"} />
      </dl>
    </section>
  );
}

function Cartao({ rotulo, valor, tom = "normal" }: { rotulo: string; valor: string; tom?: "normal" | "perigo" }) {
  return (
    <div className="rounded-2xl border border-borda bg-cartao p-4 shadow-cartao">
      <dt className="text-xs text-suave">{rotulo}</dt>
      <dd className={tom === "perigo" ? "mt-1 text-xl font-semibold text-perigo" : "mt-1 text-xl font-semibold"}>{valor}</dd>
    </div>
  );
}
