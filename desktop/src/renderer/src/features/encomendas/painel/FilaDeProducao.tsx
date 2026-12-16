import { useEntregarEncomenda } from "@/app/entrega/useEntregarEncomenda";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Selo } from "@/shared/ui/selo";
import { useNotificar } from "@/shared/ui/Toasts";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarEncomendas, obterEncomenda, type Encomenda, type EncomendaResumo } from "@/features/encomendas/registros/api";
import { DetalheDaEncomenda } from "@/features/encomendas/registros/DetalheDaEncomenda";
import { ProducaoDaEncomenda } from "@/features/encomendas/registros/ProducaoDaEncomenda";
import { RAIZ_DAS_ENCOMENDAS, rotuloDoStatus, situacaoDaEncomenda } from "@/features/encomendas/registros/valores";
import { useAcoesDaEncomenda, type AcaoNoDetalhe } from "@/features/encomendas/registros/acoes";
import { faltaFabricarNaFila, montarFila, STATUS_NA_FILA, temParaEntregar } from "./fila";

/**
 * Fila de produção do Início: as encomendas que esperam produção ou entrega, da previsão mais próxima para a mais distante.
 * Registrar produção abre o mesmo diálogo da encomenda; "Abrir" leva ao detalhe, de onde se entrega.
 */
export function FilaDeProducao() {
  const notificar = useNotificar();
  const entregar = useEntregarEncomenda();
  const [fila, setFila] = useState<EncomendaResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberta, setAberta] = useState<{ id: string; acao?: AcaoNoDetalhe } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; encomenda: EncomendaResumo } | null>(null);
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

  const acoes = useAcoesDaEncomenda({ abrir: (id, acao) => setAberta({ id, acao }), aoMudar: carregar });
  const fecharMenu = useCallback(() => setMenu(null), []);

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
          <li
            key={e.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
            onContextMenu={(ev) => {
              ev.preventDefault();
              setMenu({ x: ev.clientX, y: ev.clientY, encomenda: e });
            }}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {e.referencia} · {e.cliente}
              </p>
              <p className="text-xs text-suave">
                Entrega até {formatarData(e.previsaoDeEntrega)} · {Number(e.fabricadas)} prontas e {Number(e.entregues)} entregues de {Number(e.pedidas)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {e.prazo === "Atrasada" ? <Selo tom="perigo">Atrasada</Selo> : e.prazo === "Proxima" ? <Selo tom="alerta">Perto do prazo</Selo> : <Selo>{rotuloDoStatus(e.status)}</Selo>}
              {!situacaoDaEncomenda(e).motivoParaNaoIniciar && (
                <Button variante="contorno" tamanho="pequeno" aria-label={`Colocar a ${e.referencia} em produção`} onClick={() => acoes(e).flatMap((a) => a.filhos ?? a).find((a) => a.id === "iniciar")?.aoClicar()}>
                  Colocar em produção
                </Button>
              )}
              {faltaFabricarNaFila(e) > 0 && (
                <Button variante="contorno" tamanho="pequeno" aria-label={`Registrar produção da ${e.referencia}`} onClick={() => void abrirProducao(e.id)}>
                  Registrar produção
                </Button>
              )}
              <Button tamanho="pequeno" variante={temParaEntregar(e) ? "primaria" : "contorno"} aria-label={temParaEntregar(e) ? `Fazer a venda da ${e.referencia}` : `Abrir a ${e.referencia}`} onClick={() => (temParaEntregar(e) ? void entregar(e.id) : setAberta({ id: e.id }))}>
                {temParaEntregar(e) ? "Fazer a venda" : "Abrir"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {menu && <MenuDeAcoes x={menu.x} y={menu.y} rotulo={`Ações da ${menu.encomenda.referencia}`} aoFechar={fecharMenu} itens={acoes(menu.encomenda).map((a) => ({ ...a, rotulo: a.rotuloDoMenu ?? a.rotulo }))} />}
      <DetalheDaEncomenda encomendaId={aberta?.id ?? null} acaoInicial={aberta?.acao} aoFechar={() => setAberta(null)} aoMudar={carregar} />
      <ProducaoDaEncomenda encomenda={produzindo} aoFechar={() => setProduzindo(null)} aoRegistrada={carregar} />
    </section>
  );
}
