import { useCallback, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Selo } from "@/shared/ui/selo";
import { formatarCentavos } from "@/shared/inputs/dinheiro";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarVendas, type VendaResumo } from "@/features/vendas/registros/api";
import { DetalheDaVenda } from "@/features/vendas/registros/DetalheDaVenda";
import { RAIZ_DAS_VENDAS, rotuloDaOrigem } from "@/features/vendas/registros/valores";

const emReais = (valor: number | string) => formatarCentavos(Math.round(Number(valor) * 100));

/** Soma o que foi vendido (as canceladas não contam) e quantas vendas valem. */
export function resumoDoDia(vendas: Pick<VendaResumo, "status" | "total" | "pecas">[]): { vendas: number; pecas: number; total: number } {
  const validas = vendas.filter((v) => v.status !== "Cancelada");
  return { vendas: validas.length, pecas: validas.reduce((s, v) => s + Number(v.pecas), 0), total: validas.reduce((s, v) => s + Math.round(Number(v.total) * 100), 0) / 100 };
}

/** As vendas de hoje, com o total do dia. Clicar abre a venda. */
export function VendasDoDia({ hoje }: { hoje: string }) {
  const [vendas, setVendas] = useState<VendaResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);

  const carregar = useCallback(() => {
    carregarVendas({ busca: "", filtros: { data: `${hoje}..${hoje}` }, ordenar: [{ coluna: "numero", direcao: "desc" }], pagina: 1, tamanho: 100 })
      .then((p) => {
        setVendas(p.itens);
        setFalhou(false);
      })
      .catch(() => setFalhou(true));
  }, [hoje]);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DAS_VENDAS, carregar);

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar as vendas" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />;
  if (!vendas) return <Carregando rotulo="Carregando as vendas do dia" />;

  const resumo = resumoDoDia(vendas);
  return (
    <section aria-label="Vendas do dia" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Vendas do dia</h2>
        <p className="text-sm text-suave">
          {resumo.vendas} venda(s) · {resumo.pecas} peça(s) · <span className="font-medium text-texto">{emReais(resumo.total)}</span>
        </p>
      </div>
      {vendas.length === 0 ? (
        <p className="border-t border-borda pt-3 text-sm text-suave">Nenhuma venda hoje ainda.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-borda border-y border-borda">
          {vendas.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {v.referencia} · {v.pessoa}
                </p>
                <p className="text-xs text-suave">
                  {rotuloDaOrigem(v.origem)} · {Number(v.pecas)} peça(s)
                </p>
              </div>
              <div className="flex items-center gap-3">
                {v.status === "Cancelada" && <Selo tom="perigo">Cancelada</Selo>}
                <span className={v.status === "Cancelada" ? "text-sm text-suave line-through" : "text-sm font-medium"}>{emReais(v.total)}</span>
                <Button variante="contorno" tamanho="pequeno" aria-label={`Abrir ${v.referencia}`} onClick={() => setAberta(v.id)}>
                  Abrir
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <DetalheDaVenda vendaId={aberta} aoFechar={() => setAberta(null)} aoCancelada={carregar} />
    </section>
  );
}
