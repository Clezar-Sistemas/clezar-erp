import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeDireita, IconeEsquerda, IconeMais } from "@/shared/ui/icones";
import { valorDePeriodo } from "@/shared/grid/logica";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { sugerir } from "@/shared/lib/sugestoes";
import { cn } from "@/shared/lib/utils";
import { useNavegacao } from "@/app/navegacao";
import { carregarEncomendas, type EncomendaResumo } from "@/features/encomendas/registros/api";
import { RAIZ_DAS_ENCOMENDAS, rotuloDoStatus } from "@/features/encomendas/registros/valores";
import { agruparPorDia, diasDaJanela, faixaDaJanela, inicioDaJanela, paraIso, pontosDoDia, SEMANAS_DA_JANELA, siglaDoMes, SITUACOES_DO_CALENDARIO, somarDias, type SituacaoNoCalendario } from "./calendario";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";

const COR_DO_PONTO: Record<SituacaoNoCalendario, string> = { novo: "bg-suave", producao: "bg-acao-amarelo", parcial: "bg-alerta", pronta: "bg-acao-verde", atrasada: "bg-perigo" };
const TOM_DO_SELO: Record<SituacaoNoCalendario, TomDoSelo> = { novo: "neutro", producao: "alerta", parcial: "alerta", pronta: "sucesso", atrasada: "perigo" };
const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const rotuloDaSituacao = (s: SituacaoNoCalendario) => SITUACOES_DO_CALENDARIO.find((x) => x.id === s)!.rotulo;

/**
 * Calendário de entregas do Início: cinco semanas com um ponto por situação das encomendas de cada dia (a previsão de entrega). Clicar
 * num dia mostra as encomendas dele ao lado; passar o mouse num dia mostra um "+" no canto para criar uma venda, uma ficha ou uma
 * encomenda (esta já com a previsão naquele dia).
 */
export function CalendarioDeEntregas() {
  const { abrir } = useNavegacao();
  const hoje = paraIso(new Date());
  const [inicio, setInicio] = useState(() => inicioDaJanela(hoje));
  const [selecionado, setSelecionado] = useState(hoje);
  const [encomendas, setEncomendas] = useState<EncomendaResumo[]>([]);
  const [falhou, setFalhou] = useState(false);
  const [menuDoDia, setMenuDoDia] = useState<string | null>(null);
  const area = useRef<HTMLDivElement>(null);

  const dias = useMemo(() => diasDaJanela(inicio), [inicio]);
  const doDia = useMemo(() => agruparPorDia(encomendas), [encomendas]);

  const carregar = useCallback(() => {
    const ate = somarDias(inicio, SEMANAS_DA_JANELA * 7 - 1);
    carregarEncomendas({ busca: "", filtros: { previsao: valorDePeriodo(inicio, ate) }, ordenar: [{ coluna: "previsao", direcao: "asc" }], pagina: 1, tamanho: 100 })
      .then((pagina) => {
        setEncomendas(pagina.itens);
        setFalhou(false);
      })
      .catch(() => setFalhou(true));
  }, [inicio]);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DAS_ENCOMENDAS, carregar);

  // O menu do "+" fecha com Esc ou clicando fora.
  useEffect(() => {
    if (!menuDoDia) return;
    const fora = (e: MouseEvent) => {
      if (!area.current?.contains(e.target as Node)) setMenuDoDia(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuDoDia(null);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [menuDoDia]);

  const criar = (rota: string, dia: string) => {
    setMenuDoDia(null);
    if (rota === "encomendas/encomendas/nova") sugerir("encomenda.previsao", dia);
    void abrir(rota);
  };

  const itensDoSelecionado = doDia.get(selecionado) ?? [];
  const naHoje = inicio === inicioDaJanela(hoje);

  return (
    // O calendário leva a maior parte da largura (o dia ganha espaço para os pontos); a lista do dia fica ao lado.
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-label="Calendário de entregas" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="whitespace-nowrap text-lg font-semibold">Calendário de entregas</h2>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Semanas anteriores" className="inline-flex size-9 items-center justify-center rounded-full hover:bg-realce" onClick={() => setInicio((i) => somarDias(i, -SEMANAS_DA_JANELA * 7))}>
              <IconeEsquerda />
            </button>
            <span className="min-w-48 whitespace-nowrap text-center text-sm text-suave">{faixaDaJanela(inicio)}</span>
            <button type="button" aria-label="Próximas semanas" className="inline-flex size-9 items-center justify-center rounded-full hover:bg-realce" onClick={() => setInicio((i) => somarDias(i, SEMANAS_DA_JANELA * 7))}>
              <IconeDireita />
            </button>
          </div>
        </div>
        {!naHoje && (
          <Button variante="fantasma" tamanho="pequeno" className="self-start" onClick={() => setInicio(inicioDaJanela(hoje))}>
            Voltar para hoje
          </Button>
        )}

        <div ref={area} className="grid grid-cols-7 gap-1">
          {DIAS_DA_SEMANA.map((nome) => (
            <span key={nome} className="py-1 text-center text-xs text-suave">
              {nome}
            </span>
          ))}
          {dias.map((d) => {
            const itens = doDia.get(d.iso) ?? [];
            const pontos = pontosDoDia(itens);
            const ehHoje = d.iso === hoje;
            const ativo = d.iso === selecionado;
            return (
              <div key={d.iso} className="group relative">
                <button
                  type="button"
                  aria-pressed={ativo}
                  aria-label={`${formatarData(d.iso)}${itens.length > 0 ? `, ${itens.length === 1 ? "1 encomenda" : `${itens.length} encomendas`}` : ""}`}
                  className={cn(
                    // A altura acompanha a janela (de 4rem a 7rem), para o calendário preencher a tela em vez de sobrar vazio embaixo.
                    "flex h-[clamp(4rem,11vh,7rem)] w-full flex-col items-center justify-center gap-1.5 rounded-xl text-base font-medium transition-colors hover:bg-realce",
                    ativo && "bg-realce",
                    ehHoje && "ring-2 ring-primaria",
                    itens.length === 0 && "text-suave",
                  )}
                  onClick={() => setSelecionado(d.iso)}
                >
                  <span className="relative">
                    {d.inicioDeMes && <span className="absolute -left-5 -top-2 text-[0.6rem] font-normal uppercase text-suave">{siglaDoMes(d.iso)}</span>}
                    {d.dia}
                  </span>
                  <span className="flex h-2 items-center gap-1" aria-hidden="true">
                    {pontos.map((p) => (
                      <span key={p} className={cn("size-2 rounded-full", COR_DO_PONTO[p])} />
                    ))}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Criar em ${formatarData(d.iso)}`}
                  aria-haspopup="menu"
                  aria-expanded={menuDoDia === d.iso}
                  className="absolute right-0.5 top-0.5 inline-flex size-5 items-center justify-center rounded-full bg-primaria text-primaria-texto opacity-0 transition-opacity hover:brightness-110 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100"
                  onClick={() => setMenuDoDia((atual) => (atual === d.iso ? null : d.iso))}
                >
                  <IconeMais width={12} height={12} />
                </button>
                {menuDoDia === d.iso && (
                  <div role="menu" aria-label={`Criar em ${formatarData(d.iso)}`} className="menu-descendo absolute right-0 top-full z-20 mt-1 w-44 rounded-padrao border border-borda bg-cartao p-1 shadow-cartao">
                    {[
                      { rotulo: "Nova venda", modulo: "vendas", rota: "vendas/vendas/nova" },
                      { rotulo: "Nova ficha", modulo: "fichas", rota: "fichas/fichas/nova" },
                      { rotulo: "Nova encomenda", modulo: "encomendas", rota: "encomendas/encomendas/nova" },
                    ].map((opcao) => (
                      <button key={opcao.rota} type="button" role="menuitem" data-modulo={opcao.modulo} className="flex h-9 w-full items-center gap-2 rounded-padrao [&_svg]:size-4 [&_svg]:text-[var(--modulo-icone,var(--primaria))] px-2 text-left text-sm hover:bg-realce" onClick={() => criar(opcao.rota, d.iso)}>
                        <IconeDoModulo id={opcao.modulo} />
                        {opcao.rotulo}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
          {SITUACOES_DO_CALENDARIO.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2 rounded-full", COR_DO_PONTO[s.id])} />
              {s.rotulo}
            </li>
          ))}
        </ul>
        {falhou && (
          <p role="alert" className="text-sm text-perigo">
            Não foi possível carregar as encomendas deste período.
          </p>
        )}
      </section>

      <section aria-label="Encomendas do dia" className="flex min-h-64 flex-col gap-3 lg:border-l lg:border-borda lg:pl-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold">Encomendas do dia</h2>
          <DicaDeAjuda texto="Clique em uma data com pontos para ver as encomendas previstas, ou passe o mouse numa data e use o + para criar." />
        </div>
        <p className="text-sm text-suave">{itensDoSelecionado.length === 0 ? `Nenhuma encomenda para ${formatarData(selecionado)}.` : `Previstas para ${formatarData(selecionado)}`}</p>
        {itensDoSelecionado.length > 0 && (
          <ul className="flex flex-col divide-y divide-borda border-y border-borda">
            {itensDoSelecionado.map(({ encomenda, situacao }) => (
              <li key={encomenda.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {encomenda.referencia} · {encomenda.cliente}
                  </p>
                  <p className="text-xs text-suave">
                    {Number(encomenda.fabricadas)} fabricadas de {Number(encomenda.pedidas)}
                  </p>
                </div>
                <Selo tom={TOM_DO_SELO[situacao]}>{situacao === "atrasada" ? "Atrasada" : situacao === "parcial" ? rotuloDaSituacao(situacao) : rotuloDoStatus(encomenda.status)}</Selo>
              </li>
            ))}
          </ul>
        )}
        <Button variante="contorno" className="mt-auto w-full" onClick={() => void abrir("encomendas/encomendas")}>
          Ver todas as encomendas
        </Button>
      </section>
    </div>
  );
}
