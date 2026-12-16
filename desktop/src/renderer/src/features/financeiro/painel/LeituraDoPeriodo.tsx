import { useCallback, useEffect, useRef, useState } from "react";
import { useNavegacao } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { Barras } from "@/shared/ui/Barras";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Indicador } from "@/shared/ui/Indicador";
import { Segmentado } from "@/shared/ui/Segmentado";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarFluxoDeCaixa, type FluxoDeCaixa } from "@/features/financeiro/consultas/api";
import { RAIZ_DO_TITULO } from "@/features/financeiro/titulos/valores";
import { emFaixas } from "./colunas";
import { janelaDoPeriodo, PERIODOS_DO_PAINEL, saldoPrevisto, type PeriodoDoPainel } from "./periodo";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

/** Leitura do período: o saldo de hoje e o previsto, o que entra e sai nos próximos dias e o que já venceu. */
export function LeituraDoPeriodo({ hoje }: { hoje: string }) {
  const { abrir } = useNavegacao();
  const [periodo, setPeriodo] = useState<PeriodoDoPainel>("mes");
  const [dados, setDados] = useState<FluxoDeCaixa | null>(null);
  const [falhou, setFalhou] = useState(false);

  const ultimo = useRef(0);
  const carregar = useCallback(() => {
    const pedido = ++ultimo.current;
    const { de, ate } = janelaDoPeriodo(hoje, PERIODOS_DO_PAINEL.find((p) => p.id === periodo)!.dias);
    carregarFluxoDeCaixa(de, ate)
      .then((r) => {
        if (pedido !== ultimo.current) return;
        if (r.ok) setDados(r.dados);
        setFalhou(!r.ok);
      })
      .catch(() => pedido === ultimo.current && setFalhou(true));
  }, [hoje, periodo]);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DO_TITULO.receber, carregar);
  useAoMudar(RAIZ_DO_TITULO.pagar, carregar);

  const faixas = dados ? emFaixas(dados.dias, periodo === "trimestre" ? 7 : 1) : [];
  const diferenca = dados ? saldoPrevisto(Number(dados.totalAReceber), Number(dados.totalAPagar)) : 0;

  return (
    <section aria-label="Leitura do período" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Leitura do período</h2>
        <Segmentado rotulo="Período" semRotulo opcoes={PERIODOS_DO_PAINEL.map((p) => ({ valor: p.id, rotulo: p.rotulo }))} valor={periodo} aoMudar={(v) => setPeriodo(v as PeriodoDoPainel)} />
      </div>

      {falhou ? (
        <EstadoVazio titulo="Não foi possível carregar o financeiro" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />
      ) : !dados ? (
        <Carregando rotulo="Carregando o financeiro" linhas={3} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Saldo em contas hoje" valor={emReais(dados.saldoAtual)} tom={Number(dados.saldoAtual) < 0 ? "perigo" : "normal"} />
            <Indicador rotulo="A receber no período" valor={emReais(dados.totalAReceber)} />
            <Indicador rotulo="A pagar no período" valor={emReais(dados.totalAPagar)} />
            <Indicador rotulo={`Saldo previsto em ${formatarData(dados.ate)}`} valor={emReais(dados.saldoProjetado)} tom={Number(dados.saldoProjetado) < 0 ? "perigo" : "normal"} detalhe={`${diferenca >= 0 ? "+" : ""}${emReais(diferenca)} no período`} />
          </div>

          <div className="grid gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-borda bg-cartao p-4 lg:col-span-3">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Entradas e saídas previstas{periodo === "trimestre" ? " por semana" : ""}</h3>
                <span className="flex gap-3 text-xs text-suave">
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 rounded-full bg-acao-verde" />
                    Entradas
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 rounded-full bg-perigo" />
                    Saídas
                  </span>
                </span>
              </div>
              <Barras
                titulo="Entradas e saídas previstas"
                cores={["bg-acao-verde", "bg-perigo"]}
                colunas={faixas.map((f) => ({ chave: f.de, rotulo: formatarData(f.de).slice(0, 5), dica: `${formatarData(f.de)}${f.ate !== f.de ? ` a ${formatarData(f.ate)}` : ""}: entra ${emReais(f.entra)}, sai ${emReais(f.sai)}`, valores: [f.entra, f.sai] }))}
              />
              <Button variante="contorno" tamanho="pequeno" className="mt-3" onClick={() => void abrir("financeiro/fluxo-de-caixa")}>
                Ver o fluxo de caixa
              </Button>
            </div>
            <div className="flex flex-col gap-3">
              <Indicador rotulo="Recebimentos vencidos" valor={emReais(dados.atrasadoAReceber)} tom={Number(dados.atrasadoAReceber) > 0 ? "perigo" : "normal"} detalhe="Ver contas a receber" aoClicar={() => void abrir("financeiro/contas-a-receber")} />
              <Indicador rotulo="Contas a pagar vencidas" valor={emReais(dados.atrasadoAPagar)} tom={Number(dados.atrasadoAPagar) > 0 ? "perigo" : "normal"} detalhe="Ver contas a pagar" aoClicar={() => void abrir("financeiro/contas-a-pagar")} />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
