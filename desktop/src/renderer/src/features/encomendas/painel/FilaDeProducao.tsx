import { useCallback, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Selo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarEncomendas, obterEncomenda, type Encomenda, type EncomendaResumo } from "@/features/encomendas/registros/api";
import { DetalheDaEncomenda } from "@/features/encomendas/registros/DetalheDaEncomenda";
import { ProducaoDaEncomenda } from "@/features/encomendas/registros/ProducaoDaEncomenda";
import { RAIZ_DAS_ENCOMENDAS, rotuloDoStatus } from "@/features/encomendas/registros/valores";
import { faltaFabricarNaFila, montarFila, STATUS_NA_FILA, temParaEntregar } from "./fila";

/**
 * Fila de produção do Início: as encomendas que esperam produção ou entrega, da previsão mais próxima para a mais distante.
 * Registrar produção abre o mesmo diálogo da encomenda; "Abrir" leva ao detalhe, de onde se entrega.
 */
export function FilaDeProducao() {
  const notificar = useNotificar();
  const [fila, setFila] = useState<EncomendaResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [produzindo, setProduzindo] = useState<Encomenda | null>(null);

  const carregar = useCallback(() => {
    Promise.all(
      STATUS_NA_FILA.map((status) => carregarEncomendas({ busca: "", filtros: { status }, ordenar: [{ coluna: "previsao", direcao: "asc" }], pagina: 1, tamanho: 50 })),
    )
      .then((paginas) => {
        setFila(montarFila(paginas.map((p) => p.itens)));
        setFalhou(false);
      })
      .catch(() => setFalhou(true));
  }, []);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DAS_ENCOMENDAS, carregar);

  async function abrirProducao(id: string) {
    const { registro } = await obterEncomenda(id);
    if (registro) setProduzindo(registro);
    else notificar({ tipo: "erro", texto: "Não foi possível abrir a encomenda." });
  }

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar a fila" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />;
  if (!fila) return <Carregando rotulo="Carregando a fila de produção" />;
  if (fila.length === 0) return <EstadoVazio titulo="Nada na fila" descricao="Não há encomendas esperando produção ou entrega." />;

  return (
    <section aria-label="Fila de produção" className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Fila de produção</h2>
      <ul className="flex flex-col divide-y divide-borda border-y border-borda">
        {fila.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {e.referencia} · {e.cliente}
              </p>
              <p className="text-xs text-suave">
                Entrega até {formatarData(e.previsaoDeEntrega)} · {Number(e.fabricadas)} fabricadas e {Number(e.entregues)} entregues de {Number(e.pedidas)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {e.prazo === "Atrasada" ? <Selo tom="perigo">Atrasada</Selo> : e.prazo === "Proxima" ? <Selo tom="alerta">Perto do prazo</Selo> : <Selo>{rotuloDoStatus(e.status)}</Selo>}
              {faltaFabricarNaFila(e) > 0 && (
                <Button variante="contorno" tamanho="pequeno" aria-label={`Registrar produção da ${e.referencia}`} onClick={() => void abrirProducao(e.id)}>
                  Registrar produção
                </Button>
              )}
              <Button tamanho="pequeno" variante={temParaEntregar(e) ? "primaria" : "contorno"} aria-label={`Abrir a ${e.referencia}`} onClick={() => setAberta(e.id)}>
                {temParaEntregar(e) ? "Entregar" : "Abrir"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <DetalheDaEncomenda encomendaId={aberta} aoFechar={() => setAberta(null)} aoMudar={carregar} />
      <ProducaoDaEncomenda encomenda={produzindo} aoFechar={() => setProduzindo(null)} aoRegistrada={carregar} />
    </section>
  );
}
