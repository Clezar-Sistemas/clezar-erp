import { useEntregarEncomenda } from "@/app/entrega/useEntregarEncomenda";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Carregando, EstadoVazio } from "@/shared/ui/Estados";
import { Selo } from "@/shared/ui/selo";
import { BarraDeProgresso } from "@/shared/ui/BarraDeProgresso";
import { Indicador } from "@/shared/ui/Indicador";
import { cn } from "@/shared/lib/utils";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { carregarEncomendas, type EncomendaResumo } from "@/features/encomendas/registros/api";
import { DetalheDaEncomenda } from "@/features/encomendas/registros/DetalheDaEncomenda";
import { useAbrirProducao } from "@/features/encomendas/producao/useAbrirProducao";
import { RAIZ_DAS_ENCOMENDAS, rotuloDoStatus } from "@/features/encomendas/registros/valores";
import { useAcoesDaEncomenda, type AcaoNoDetalhe } from "@/features/encomendas/registros/acoes";
import { faltaFabricarNaFila, montarFila, STATUS_NA_FILA, temParaEntregar } from "./fila";

type Filtro = "todas" | "atrasadas" | "perto" | "prontas";
const FILTROS: Record<Filtro, (e: EncomendaResumo) => boolean> = {
  todas: () => true,
  atrasadas: (e) => e.prazo === "Atrasada",
  perto: (e) => e.prazo === "Proxima",
  prontas: (e) => temParaEntregar(e),
};
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * Fila de produção do Início: as encomendas que esperam produção ou entrega, da previsão mais próxima para a mais distante.
 * Os cartões de cima filtram. Cada linha mostra o próximo passo num botão; clicar nela abre a encomenda e as demais ações ficam no "⋯".
 */
export function FilaDeProducao() {
  const entregar = useEntregarEncomenda();
  const abrirProducao = useAbrirProducao();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [fila, setFila] = useState<EncomendaResumo[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aberta, setAberta] = useState<{ id: string; acao?: AcaoNoDetalhe } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; encomenda: EncomendaResumo } | null>(null);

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

  if (falhou) return <EstadoVazio titulo="Não foi possível carregar a fila" descricao="Tente de novo em instantes." acao={<Button onClick={carregar}>Tentar de novo</Button>} />;
  if (!fila) return <Carregando rotulo="Carregando a fila de produção" />;
  if (fila.length === 0) return <EstadoVazio titulo="Nada na fila" descricao="Não há encomendas esperando produção ou entrega." />;

  const visiveis = fila.filter(FILTROS[filtro]);
  const quantas = (f: Filtro) => fila.filter(FILTROS[f]).length;

  return (
    <section aria-label="Fila de produção" className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Fila de produção</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador rotulo="Na fila" valor={fila.length} ativo={filtro === "todas"} aoClicar={() => setFiltro("todas")} />
        <Indicador rotulo="Atrasadas" valor={quantas("atrasadas")} tom={quantas("atrasadas") > 0 ? "perigo" : "normal"} ativo={filtro === "atrasadas"} aoClicar={() => setFiltro("atrasadas")} />
        <Indicador rotulo="Perto do prazo" valor={quantas("perto")} tom={quantas("perto") > 0 ? "alerta" : "normal"} ativo={filtro === "perto"} aoClicar={() => setFiltro("perto")} />
        <Indicador rotulo="Prontas para vender" valor={quantas("prontas")} tom={quantas("prontas") > 0 ? "sucesso" : "normal"} ativo={filtro === "prontas"} aoClicar={() => setFiltro("prontas")} />
      </div>

      {visiveis.length === 0 ? (
        <EstadoVazio titulo="Nenhuma encomenda neste filtro" descricao="Escolha outro cartão acima." />
      ) : (
        <ul aria-label="Encomendas na fila" className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-cartao">
          {visiveis.map((e) => {
            const pedidas = Number(e.pedidas);
            const prontas = Math.min(Number(e.fabricadas), pedidas);
            const passo = temParaEntregar(e)
              ? { rotulo: "Fazer a venda", nome: `Fazer a venda da ${e.referencia}`, variante: "primaria" as const, aoClicar: () => void entregar(e.id) }
              : faltaFabricarNaFila(e) > 0
                ? { rotulo: "Registrar o que ficou pronto", nome: `Registrar o que ficou pronto da ${e.referencia}`, variante: "contorno" as const, aoClicar: () => abrirProducao(e.id) }
                : null;
            const [, mes, dia] = e.previsaoDeEntrega.slice(0, 10).split("-");
            return (
              <li
                key={e.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 hover:bg-realce"
                onContextMenu={(ev) => {
                  ev.preventDefault();
                  setMenu({ x: ev.clientX, y: ev.clientY, encomenda: e });
                }}
              >
                <button type="button" aria-label={`Abrir a ${e.referencia}`} className="flex min-w-0 flex-[1_1_18rem] cursor-pointer items-center gap-3 text-left" onClick={() => setAberta({ id: e.id })}>
                  <span title={`Entrega em ${formatarData(e.previsaoDeEntrega)}`} className={cn("flex size-11 shrink-0 flex-col items-center justify-center rounded-xl leading-none", e.prazo === "Atrasada" ? "bg-[color-mix(in_oklab,var(--perigo)_12%,transparent)] text-perigo" : "bg-campo")}>
                    <span className="text-base font-semibold tabular-nums">{dia}</span>
                    <span className="mt-0.5 text-[0.6rem] uppercase">{MESES[Number(mes) - 1]}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{e.cliente}</span>
                    <span className="block truncate text-xs text-suave">
                      {e.referencia}
                      {Number(e.entregues) > 0 ? ` · ${Number(e.entregues)} já entregues` : ""}
                    </span>
                  </span>
                </button>
                <span className="w-44">
                  <span className="mb-1 block text-xs tabular-nums text-suave">
                    {prontas} de {pedidas} prontas
                  </span>
                  <BarraDeProgresso rotulo={`Produção da ${e.referencia}`} valor={pedidas > 0 ? Math.round((prontas / pedidas) * 100) : 0} />
                </span>
                <span className="w-32">{e.prazo === "Atrasada" ? <Selo tom="perigo">Atrasada</Selo> : e.prazo === "Proxima" ? <Selo tom="alerta">Perto do prazo</Selo> : <Selo>{rotuloDoStatus(e.status)}</Selo>}</span>
                <span className="ml-auto flex items-center gap-1.5">
                  <span className="flex w-56 justify-end">
                    {passo && (
                      <Button tamanho="pequeno" className="w-full justify-center whitespace-nowrap" variante={passo.variante} aria-label={passo.nome} onClick={passo.aoClicar}>
                        {passo.rotulo}
                      </Button>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={`Mais ações da ${e.referencia}`}
                    aria-haspopup="menu"
                    data-menu-gatilho=""
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto"
                    onClick={(ev) => {
                      const caixa = ev.currentTarget.getBoundingClientRect();
                      setMenu({ x: caixa.left, y: caixa.bottom, encomenda: e });
                    }}
                  >
                    <span aria-hidden="true">⋯</span>
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {menu && <MenuDeAcoes x={menu.x} y={menu.y} rotulo={`Ações da ${menu.encomenda.referencia}`} aoFechar={fecharMenu} itens={acoes(menu.encomenda).map((a) => ({ ...a, rotulo: a.rotuloDoMenu ?? a.rotulo }))} />}
      <DetalheDaEncomenda encomendaId={aberta?.id ?? null} acaoInicial={aberta?.acao} aoFechar={() => setAberta(null)} aoMudar={carregar} />
    </section>
  );
}
