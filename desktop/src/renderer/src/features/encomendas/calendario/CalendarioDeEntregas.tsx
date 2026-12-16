import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Selo, type TomDoSelo } from "@/shared/ui/selo";
import { IconeDireita, IconeEsquerda, IconeMais } from "@/shared/ui/icones";
import { valorDePeriodo } from "@/shared/grid/logica";
import { formatarData } from "@/shared/lib/formatos";
import { useAoMudar } from "@/shared/lib/mudancas";
import { sugerir } from "@/shared/lib/sugestoes";
import { cn } from "@/shared/lib/utils";
import { useRolagemContinua } from "@/shared/lib/useRolagemContinua";
import { useNavegacao } from "@/app/navegacao";
import { carregarEncomendas, type EncomendaResumo } from "@/features/encomendas/registros/api";
import { DetalheDaEncomenda } from "@/features/encomendas/registros/DetalheDaEncomenda";
import { RAIZ_DAS_ENCOMENDAS, rotuloDoStatus } from "@/features/encomendas/registros/valores";
import { agruparPorDia, diasDaJanela, faixaDaJanela, inicioDaJanela, inicioDaSemana, paraIso, porHorario, DIAS_DE_FOLGA, SEMANAS_DA_JANELA, SEMANAS_DE_FOLGA, SITUACOES_DO_CALENDARIO, somarDias, type SituacaoNoCalendario } from "./calendario";
import { IconeDoModulo } from "@/app/iconesDeModulo";
import { DicaDeAjuda } from "@/shared/ui/DicaDeAjuda";
import { MenuDeAcoes } from "@/shared/ui/MenuDeAcoes";
import { COR_DA_SITUACAO } from "./cores";
import { MesDeEntregas } from "./MesDeEntregas";
import { SemanaDeEntregas } from "./SemanaDeEntregas";

const TOM_DO_SELO: Record<SituacaoNoCalendario, TomDoSelo> = { novo: "neutro", producao: "alerta", parcial: "alerta", pronta: "sucesso", atrasada: "perigo" };
const rotuloDaSituacao = (s: SituacaoNoCalendario) => SITUACOES_DO_CALENDARIO.find((x) => x.id === s)!.rotulo;
const OPCOES_DE_CRIAR = [
  { rotulo: "Nova venda", modulo: "vendas", rota: "vendas/vendas/nova" },
  { rotulo: "Nova ficha", modulo: "fichas", rota: "fichas/fichas/nova" },
  { rotulo: "Nova encomenda", modulo: "encomendas", rota: "encomendas/encomendas/nova" },
];
const VISOES = [
  { id: "mes", rotulo: "Mês" },
  { id: "semana", rotulo: "Semana" },
] as const;

const POR_PAGINA = 100;

/** Todas as encomendas previstas no período: com a folga da rolagem, ele pode passar de uma página. */
async function carregarTodas(de: string, ate: string): Promise<EncomendaResumo[]> {
  const itens: EncomendaResumo[] = [];
  for (let pagina = 1; ; pagina++) {
    const resposta = await carregarEncomendas({ busca: "", filtros: { previsao: valorDePeriodo(de, ate) }, ordenar: [{ coluna: "previsao", direcao: "asc" }], pagina, tamanho: POR_PAGINA });
    itens.push(...resposta.itens);
    if (resposta.itens.length < POR_PAGINA || itens.length >= Number(resposta.total)) return itens;
  }
}

/**
 * Calendário de entregas do Início: cinco semanas com as encomendas de cada dia, pelo nome do cliente, ou uma semana por horário. Clicar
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
  const [visao, setVisao] = useState<"mes" | "semana">("mes");
  const [semana, setSemana] = useState(() => inicioDaSemana(hoje));
  const [aberta, setAberta] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ dia: string; hora?: string; x: number; y: number } | null>(null);

  const dias = useMemo(() => diasDaJanela(somarDias(inicio, -SEMANAS_DE_FOLGA * 7), SEMANAS_DA_JANELA + 2 * SEMANAS_DE_FOLGA), [inicio]);
  const doDia = useMemo(() => agruparPorDia(encomendas), [encomendas]);

  // Rolando, os pedidos saem um atrás do outro: só a resposta do último vale.
  const ultimoPedido = useRef(0);
  const carregar = useCallback(() => {
    const pedido = ++ultimoPedido.current;
    const de = visao === "mes" ? somarDias(inicio, -SEMANAS_DE_FOLGA * 7) : somarDias(semana, -DIAS_DE_FOLGA);
    const ate = somarDias(de, (visao === "mes" ? (SEMANAS_DA_JANELA + 2 * SEMANAS_DE_FOLGA) * 7 : 7 + 2 * DIAS_DE_FOLGA) - 1);
    carregarTodas(de, ate)
      .then((itens) => {
        if (pedido !== ultimoPedido.current) return;
        setEncomendas(itens);
        setFalhou(false);
      })
      .catch(() => pedido === ultimoPedido.current && setFalhou(true));
  }, [inicio, semana, visao]);
  useEffect(carregar, [carregar]);
  useAoMudar(RAIZ_DAS_ENCOMENDAS, carregar);

  const fecharMenu = useCallback(() => setMenu(null), []);
  const criar = (rota: string, dia: string, hora?: string) => {
    if (rota === "encomendas/encomendas/nova") {
      sugerir("encomenda.previsao", dia);
      if (hora) sugerir("encomenda.hora", hora);
    }
    void abrir(rota);
  };
  // O menu abre onde o mouse está; pelo teclado (sem posição), logo abaixo do botão.
  function abrirMenu(dia: string, evento: MouseEvent<HTMLButtonElement>, hora?: string) {
    const caixa = evento.currentTarget.getBoundingClientRect();
    const doMouse = evento.clientX !== 0 || evento.clientY !== 0;
    setMenu({ dia, hora, x: doMouse ? evento.clientX : caixa.left, y: doMouse ? evento.clientY : caixa.bottom });
  }

  const itensDoSelecionado = porHorario(doDia.get(selecionado) ?? []);
  /** Volta a janela (do mês e da semana) para hoje e já escolhe o dia. */
  function irParaHoje() {
    setInicio(inicioDaJanela(hoje));
    setSemana(inicioDaSemana(hoje));
    setSelecionado(hoje);
  }
  const andar = (sentido: 1 | -1) => (visao === "mes" ? setInicio((i) => somarDias(i, sentido * SEMANAS_DA_JANELA * 7)) : setSemana((s) => somarDias(s, sentido * 7)));
  // Rolando, o mês corre por linhas (semanas) e a semana, por colunas (dias); as setas continuam pulando a janela toda.
  const rolarMes = useRolagemContinua("y", SEMANAS_DE_FOLGA, (semanas) => setInicio((i) => somarDias(i, semanas * 7)));
  const rolarSemana = useRolagemContinua("x", DIAS_DE_FOLGA, (n) => setSemana((s) => somarDias(s, n)));
  function verPor(nova: "mes" | "semana") {
    // A semana aberta é a do dia escolhido.
    if (nova === "semana") setSemana(inicioDaSemana(selecionado));
    setVisao(nova);
  }

  return (
    // No mês, a lista do dia fica ao lado numa coluna estreita e o calendário leva o resto; na semana, as encomendas já aparecem nos dias, e
    // ele ocupa tudo.
    <div className={cn("grid grid-cols-1 gap-8", visao === "mes" && "lg:grid-cols-[minmax(0,1fr)_20rem]")}>
      <section aria-label="Calendário de entregas" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="whitespace-nowrap text-lg font-semibold">Calendário de entregas</h2>
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" className="mr-2 rounded-full border border-borda px-4 py-1.5 text-sm hover:bg-realce" onClick={irParaHoje}>
              Hoje
            </button>
            <div role="group" aria-label="Ver por" className="mr-2 flex rounded-full border border-borda p-0.5 text-sm">
              {VISOES.map((v) => (
                <button key={v.id} type="button" aria-pressed={visao === v.id} className={cn("rounded-full px-3 py-1", visao === v.id ? "bg-realce font-medium" : "text-suave")} onClick={() => verPor(v.id)}>
                  {v.rotulo}
                </button>
              ))}
            </div>
            <button type="button" aria-label="Semanas anteriores" className="inline-flex size-9 items-center justify-center rounded-full hover:bg-realce" onClick={() => andar(-1)}>
              <IconeEsquerda />
            </button>
            <span className="min-w-48 whitespace-nowrap text-center text-sm text-suave">{visao === "mes" ? faixaDaJanela(inicio) : faixaDaJanela(semana, 1)}</span>
            <button type="button" aria-label="Próximas semanas" className="inline-flex size-9 items-center justify-center rounded-full hover:bg-realce" onClick={() => andar(1)}>
              <IconeDireita />
            </button>
          </div>
        </div>
        {visao === "semana" ? (
          <SemanaDeEntregas inicio={semana} hoje={hoje} selecionado={selecionado} doDia={doDia} aoSelecionar={setSelecionado} aoAbrir={setAberta} aoCriar={abrirMenu} rolagem={rolarSemana} />
        ) : (
          <MesDeEntregas hoje={hoje} dias={dias} selecionado={selecionado} doDia={doDia} rolagem={rolarMes} menuAbertoEm={menu?.dia} aoSelecionar={setSelecionado} aoAbrir={setAberta} aoCriar={abrirMenu} />
        )}
        {menu && (
          <MenuDeAcoes
            x={menu.x}
            y={menu.y}
            rotulo={`Criar em ${formatarData(menu.dia)}${menu.hora ? ` às ${menu.hora}` : ""}`}
            aoFechar={fecharMenu}
            itens={OPCOES_DE_CRIAR.map((o) => ({
              id: o.rota,
              rotulo: o.rotulo,
              icone: (
                <span data-modulo={o.modulo} className="inline-flex [&_svg]:size-4 [&_svg]:text-[var(--modulo-icone,var(--primaria))]">
                  <IconeDoModulo id={o.modulo} />
                </span>
              ),
              aoClicar: () => criar(o.rota, menu.dia, menu.hora),
            }))}
          />
        )}

        <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
          {SITUACOES_DO_CALENDARIO.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2 rounded-full", COR_DA_SITUACAO[s.id])} />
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

      {visao === "mes" && (
      <section aria-label="Encomendas do dia" className="flex min-h-64 flex-col gap-3 lg:border-l lg:border-borda lg:pl-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold">Encomendas do dia</h2>
          <DicaDeAjuda texto="Clique num dia para ver as encomendas previstas, no nome de um cliente para abrir a encomenda, ou passe o mouse num dia e use o + para criar." />
        </div>
        <p className="text-sm text-suave">{itensDoSelecionado.length === 0 ? `Nenhuma encomenda para ${formatarData(selecionado)}.` : `Previstas para ${formatarData(selecionado)}`}</p>
        {itensDoSelecionado.length > 0 && (
          <ul className="flex flex-col divide-y divide-borda border-y border-borda">
            {itensDoSelecionado.map(({ encomenda, situacao }) => (
              <li key={encomenda.id}>
                <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 text-left hover:bg-realce" onClick={() => setAberta(encomenda.id)}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {encomenda.referencia} · {encomenda.cliente}
                    </span>
                    <span className="block text-xs text-suave">
                      {encomenda.horaDeEntrega ? `${encomenda.horaDeEntrega.slice(0, 5)} · ` : ""}
                      {Number(encomenda.fabricadas)} prontas de {Number(encomenda.pedidas)}
                    </span>
                  </span>
                  <Selo tom={TOM_DO_SELO[situacao]}>{situacao === "atrasada" ? "Atrasada" : situacao === "parcial" ? rotuloDaSituacao(situacao) : rotuloDoStatus(encomenda.status)}</Selo>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Button variante="contorno" className="mt-auto w-full" onClick={() => void abrir("encomendas/encomendas")}>
          Ver todas as encomendas
        </Button>
      </section>
      )}
      <DetalheDaEncomenda encomendaId={aberta} aoFechar={() => setAberta(null)} aoMudar={carregar} />
    </div>
  );
}
