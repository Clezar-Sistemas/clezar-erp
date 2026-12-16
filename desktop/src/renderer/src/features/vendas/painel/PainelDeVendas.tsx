import { useCallback, useEffect, useRef, useState } from "react";
import { useNavegacao } from "@/app/navegacao";
import { Button } from "@/shared/ui/button";
import { Barras } from "@/shared/ui/Barras";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Indicador } from "@/shared/ui/Indicador";
import { Segmentado } from "@/shared/ui/Segmentado";
import { Selo } from "@/shared/ui/selo";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarResumoDeVendas, carregarTotaisDeVendas, carregarVendas, type ResumoDeVendas, type VendaResumo } from "@/features/vendas/registros/api";
import { DetalheDaVenda } from "@/features/vendas/registros/DetalheDaVenda";
import { RAIZ_DAS_VENDAS, rotuloDaOrigem } from "@/features/vendas/registros/valores";
import { diasEntre, janelaDeVendas, PERIODOS_DE_VENDAS, type PeriodoDeVendas } from "./periodos";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));
const NA_LISTA = 50;

interface Dados {
  resumo: ResumoDeVendas;
  pecas: number;
  vendas: VendaResumo[];
  quantas: number;
  de: string;
  ate: string;
}

/** As vendas de um período fixo: os números, o ritmo por dia, como se recebeu e a lista. Clicar numa venda a abre. */
export function PainelDeVendas({ hoje }: { hoje: string }) {
  const { abrir } = useNavegacao();
  const [periodo, setPeriodo] = useState<PeriodoDeVendas>("hoje");
  const [dados, setDados] = useState<Dados | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);

  // Trocando de período depressa, só a resposta do último pedido vale.
  const ultimo = useRef(0);
  const carregar = useCallback(() => {
    const pedido = ++ultimo.current;
    const { de, ate } = janelaDeVendas(hoje, periodo);
    const params = { busca: "", filtros: { data: `${de}..${ate}` }, ordenar: [{ coluna: "numero", direcao: "desc" as const }], pagina: 1, tamanho: NA_LISTA };
    Promise.all([carregarResumoDeVendas(de, ate), carregarTotaisDeVendas(params), carregarVendas(params)])
      .then(([resumo, totais, pagina]) => {
        if (pedido !== ultimo.current) return;
        if (!resumo.ok || !totais) return setFalhou(true);
        setDados({ resumo: resumo.dados, pecas: Number(totais.pecas), vendas: pagina.itens, quantas: Number(pagina.total), de, ate });
        setFalhou(false);
      })
      .catch(() => pedido === ultimo.current && setFalhou(true));
  }, [hoje, periodo]);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DAS_VENDAS, carregar);

  const porDia = new Map(dados?.resumo.porDia.map((d) => [d.data, d]));
  const dias = dados ? diasEntre(dados.de, dados.ate) : [];
  const maiorMeio = Math.max(...(dados?.resumo.porMeio.map((m) => Number(m.total)) ?? []), 1);

  return (
    <section aria-label="Vendas" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Vendas</h2>
        <Segmentado rotulo="Período" semRotulo opcoes={PERIODOS_DE_VENDAS} valor={periodo} aoMudar={(v) => setPeriodo(v as PeriodoDeVendas)} />
      </div>

      {falhou ? (
        <EstadoVazio titulo="Não foi possível carregar as vendas" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />
      ) : !dados ? (
        <Carregando rotulo="Carregando as vendas" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Total vendido" valor={emReais(dados.resumo.total)} />
            <Indicador rotulo="Vendas" valor={Number(dados.resumo.vendas)} />
            <Indicador rotulo="Ticket médio" valor={emReais(dados.resumo.ticketMedio)} />
            <Indicador rotulo="Peças" valor={dados.pecas} />
          </div>

          {Number(dados.resumo.vendas) > 0 && (
            <div className="grid gap-3 lg:grid-cols-3">
              {dias.length > 1 && (
                <div className="rounded-2xl border border-borda bg-cartao p-4 lg:col-span-2">
                  <h3 className="mb-3 text-sm font-medium">Por dia</h3>
                  <Barras
                    titulo="Vendido por dia"
                    cores={["bg-primaria"]}
                    colunas={dias.map((d) => ({ chave: d, rotulo: formatarData(d).slice(0, 5), dica: `${formatarData(d)}: ${emReais(porDia.get(d)?.total ?? 0)} em ${Number(porDia.get(d)?.vendas ?? 0)} venda(s)`, valores: [Number(porDia.get(d)?.total ?? 0)] }))}
                  />
                </div>
              )}
              <div className={dias.length > 1 ? "rounded-2xl border border-borda bg-cartao p-4" : "rounded-2xl border border-borda bg-cartao p-4 lg:col-span-3"}>
                <h3 className="mb-3 text-sm font-medium">Como se recebeu</h3>
                <ul aria-label="Recebimento por meio" className="flex flex-col gap-2.5">
                  {dados.resumo.porMeio.map((m) => (
                    <li key={m.meio} className="text-sm">
                      <span className="flex justify-between gap-3">
                        <span className="truncate">{m.meio}</span>
                        <span className="tabular-nums">{emReais(m.total)}</span>
                      </span>
                      <span aria-hidden="true" className="mt-1 block h-1.5 rounded-full bg-campo">
                        <span className="block h-full rounded-full bg-primaria" style={{ width: `${(Number(m.total) / maiorMeio) * 100}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {dados.vendas.length === 0 ? (
            <EstadoVazio titulo="Nenhuma venda no período" descricao="Escolha outro período ou registre uma venda." />
          ) : (
            <ul aria-label="Lista de vendas" className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-cartao">
              {dados.vendas.map((v) => (
                <li key={v.id}>
                  <button type="button" className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-realce" onClick={() => setAberta(v.id)}>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{v.pessoa}</span>
                      <span className="block text-xs text-suave">
                        {v.referencia} · {formatarData(v.data)} · {rotuloDaOrigem(v.origem)} · {Number(v.pecas)} peça(s)
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      {v.status === "Cancelada" && <Selo tom="perigo">Cancelada</Selo>}
                      <span className={v.status === "Cancelada" ? "text-sm tabular-nums text-suave line-through" : "text-sm font-semibold tabular-nums"}>{emReais(v.total)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {dados.quantas > dados.vendas.length && (
            <Button variante="contorno" className="self-center" onClick={() => void abrir("vendas/vendas")}>
              Ver todas as {dados.quantas} vendas
            </Button>
          )}
        </>
      )}
      <DetalheDaVenda vendaId={aberta} aoFechar={() => setAberta(null)} aoCancelada={carregar} />
    </section>
  );
}
