import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/campos";
import { Popover } from "@/components/Popover";
import { AcaoDaLinha, AcoesDaLinha } from "@/components/AcoesDaLinha";
import { MenuDeAcoes, type ItemDoMenu } from "@/components/MenuDeAcoes";
import { IconeBusca, IconeColunas, IconeDireita, IconeEsquerda, IconeFiltro, IconeMais, IconeOlho, IconeTresPontos, IconeAgrupar, IconeArrastar, IconeLixeira, IconeRestaurar, IconeSalvar, IconeSeta, IconeSetaCima } from "@/components/icones";
import { Carregando, EstadoErro, EstadoVazio } from "@/components/Estados";
import { useAbaAtiva } from "@/lib/navegacao";
import { classificarFalha, type ErroDeTela } from "@/lib/erros";
import { cn } from "@/lib/utils";
import {
  TAMANHOS_DE_PAGINA,
  alterarBusca,
  alternarColuna,
  alternarOrdenacao,
  colunasVisiveis,
  configInicial,
  definirFiltro,
  definirLargura,
  larguraDaColuna,
  LARGURA_MAXIMA,
  LARGURA_MINIMA,
  ordenarComAgrupamento,
  textoDoGrupo,
  gravarVisoes,
  irParaPagina,
  lerVisoes,
  limparFiltros,
  mudarTamanho,
  moverColuna,
  ordemCompleta,
  paramsIniciais,
  periodoDe,
  removerVisao,
  salvarVisao,
  temFiltroAtivo,
  totalDePaginas,
  valorDePeriodo,
  type ColunaGrid,
  type ConfigGrid,
  type PaginaGrid,
  type ParamsGrid,
  type Visao,
} from "./logica";

/** Move o item `id` para a posição `para` da lista (arrastar e soltar). */
function reordenar(lista: string[], id: string, para: number): string[] {
  const sem = lista.filter((x) => x !== id);
  sem.splice(para, 0, id);
  return sem;
}

/** Lance esta exceção em `carregar` quando já souber o que mostrar (por exemplo, a resposta HTTP classificada). */
export class ErroDeCarregamento extends Error {
  constructor(public readonly erro: ErroDeTela) {
    super(erro.titulo);
  }
}

/** Ação de uma linha. As principais viram botões na primeira coluna; as demais ficam no menu "mais opções". Todas entram no menu do botão direito. */
export interface AcaoDaGrid {
  id: string;
  rotulo: string;
  icone: ReactNode;
  aoClicar: () => void;
  /** Nome nos menus (botão direito e três pontos): curto, sem o nome do registro. Sem ele, vale `rotulo`. */
  rotuloDoMenu?: string;
  /** Vai só para o menu "mais opções" (três pontos), sem botão na linha. */
  secundaria?: boolean;
  tom?: "perigo" | "info" | "alerta" | "sucesso" | "amarelo";
  indisponivelPorque?: string;
}

interface Props<T> {
  /** Identifica a grid para guardar as visões salvas (ex.: "clientes"). */
  chave: string;
  titulo: string;
  colunas: ColunaGrid<T>[];
  carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>;
  idDaLinha: (linha: T) => string;
  aoAbrir?: (linha: T) => void;
  /** Ações da linha: primeira coluna da grid e menu do botão direito. `recarregar` atualiza a página atual. */
  acoes?: (linha: T, recarregar: () => void) => AcaoDaGrid[];
  mensagemVazia?: string;
  atrasoDaBuscaMs?: number;
  /** Filtros aplicados na primeira vez (por exemplo, só clientes ativos). O usuário pode mudar e salvar em uma visão. */
  filtrosIniciais?: Record<string, string>;
  /** Botão redondo de criar registro, na barra da grid (abre o cadastro). */
  novo?: { rotulo: string; aoClicar: () => void };
}

/**
 * Grid padrão: busca em tempo real, filtros por coluna, ordenação, paginação no servidor, colunas
 * configuráveis e visões salvas. O servidor decide o que devolver; aqui só cuidamos de pedir e exibir.
 */
export function DataGrid<T>({ chave, titulo, colunas, carregar, idDaLinha, aoAbrir, acoes, mensagemVazia = "Nada cadastrado ainda.", atrasoDaBuscaMs = 300, filtrosIniciais, novo }: Props<T>) {
  const [config, setConfig] = useState<ConfigGrid>(() => configInicial(colunas));
  const [params, setParams] = useState<ParamsGrid>(() => paramsIniciais({ filtros: filtrosIniciais }));
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [pagina, setPagina] = useState<PaginaGrid<T> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [visoes, setVisoes] = useState<Visao[]>(() => lerVisoes(chave));
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [colunaArrastada, setColunaArrastada] = useState<string | null>(null);
  const [alvoDoArrasto, setAlvoDoArrasto] = useState<string | null>(null);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set());
  const [menu, setMenu] = useState<"colunas" | "visoes" | "agrupar" | null>(null);
  const [nomeDaVisao, setNomeDaVisao] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
  const [menuDaLinha, setMenuDaLinha] = useState<{ x: number; y: number; itens: ItemDoMenu[]; origem: string; aoLado: boolean } | null>(null);
  const idBusca = useId();
  const corpo = useRef<HTMLTableSectionElement>(null);

  // Busca digitada → params, depois de uma pausa (uma consulta por pausa, não por tecla).
  useEffect(() => {
    const espera = setTimeout(() => setParams((p) => alterarBusca(p, buscaDigitada)), atrasoDaBuscaMs);
    return () => clearTimeout(espera);
  }, [buscaDigitada, atrasoDaBuscaMs]);

  // Carrega quando os parâmetros mudam. Resposta de pedido antigo nunca sobrescreve a do pedido atual.
  const carregarRef = useRef(carregar);
  carregarRef.current = carregar;
  useEffect(() => {
    const controle = new AbortController();
    setCarregando(true);
    setErro(null);
    carregarRef
      .current({ ...params, ordenar: ordenarComAgrupamento(params.ordenar, config.agrupar) }, controle.signal)
      .then((resultado) => {
        if (controle.signal.aborted) return;
        setPagina(resultado);
        setCarregando(false);
      })
      .catch((falha: unknown) => {
        if (controle.signal.aborted) return;
        setErro(falha instanceof ErroDeCarregamento ? falha.erro : classificarFalha(falha));
        setCarregando(false);
      });
    return () => controle.abort();
  }, [params, tentativa, config.agrupar]);

  const visiveis = useMemo(() => colunasVisiveis(colunas, config), [colunas, config]);
  const colunaDoGrupo = config.agrupar ? colunas.find((c) => c.id === config.agrupar && c.agrupavel) : undefined;
  const colunasAgrupaveis = colunas.filter((c) => c.agrupavel && c.ordenavel);

  function agruparPor(id: string | null) {
    setConfig((c) => ({ ...c, agrupar: id }));
    setRecolhidos(new Set());
    setParams((p) => ({ ...p, pagina: 1 }));
    setMenu(null);
  }

  /** Cada título de grupo da página abre e fecha sozinho: guarda quais estão recolhidos. */
  function alternarGrupo(texto: string) {
    setRecolhidos((atuais) => {
      const novo = new Set(atuais);
      if (!novo.delete(texto)) novo.add(texto);
      return novo;
    });
  }
  const larguraTotal = visiveis.reduce((soma, c) => soma + larguraDaColuna(c, config), 0) + (acoes ? 136 : 0);
  const comecarRedimensao = (coluna: ColunaGrid<T>, inicioX: number) => {
    const larguraInicial = larguraDaColuna(coluna, config);
    const mover = (e: PointerEvent) => setConfig((c) => definirLargura(c, coluna.id, larguraInicial + (e.clientX - inicioX)));
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };

  const total = pagina?.total ?? 0;
  const paginas = totalDePaginas(total, params.tamanho);

  const mudarParams = useCallback((novo: (p: ParamsGrid) => ParamsGrid) => setParams(novo), []);

  const recarregar = useCallback(() => setTentativa((t) => t + 1), []);
  // A aba da lista fica viva atrás das outras: ao voltar a ela (ex.: depois de salvar um cadastro), mostra o que mudou.
  const abaAtiva = useAbaAtiva();
  const eraAtiva = useRef(abaAtiva);
  useEffect(() => {
    if (abaAtiva && !eraAtiva.current) recarregar();
    eraAtiva.current = abaAtiva;
  }, [abaAtiva, recarregar]);

  const fecharMenuDaLinha = useCallback(() => setMenuDaLinha(null), []);

  /**
   * `aoLado`: menu dos três pontos, aberto ao lado do botão e centrado nele. Sem isso (botão direito), abre no cursor,
   * só com os nomes curtos, sem ícones.
   */
  function abrirMenuDaLinha(x: number, y: number, acoesDoMenu: AcaoDaGrid[], origem: string, aoLado = false) {
    const itens = acoesDoMenu.map((a) => ({ id: a.id, rotulo: a.rotuloDoMenu ?? a.rotulo, icone: aoLado ? a.icone : undefined, aoClicar: a.aoClicar, tom: a.tom, indisponivelPorque: a.indisponivelPorque }));
    setMenuDaLinha({ x, y, itens, origem, aoLado });
  }

  function configAtual(): ConfigGrid {
    return { ...config, ordenar: params.ordenar, filtros: params.filtros, tamanho: params.tamanho };
  }

  function aplicarVisao(visao: Visao) {
    setConfig(visao.config);
    setBuscaDigitada("");
    setParams({ ...paramsIniciais(visao.config), pagina: 1 });
    setMenu(null);
  }

  function salvarVisaoAtual() {
    const novas = salvarVisao(visoes, nomeDaVisao, configAtual());
    setVisoes(novas);
    gravarVisoes(chave, novas);
    setNomeDaVisao("");
  }

  function aoTeclarNaLinha(evento: KeyboardEvent<HTMLTableRowElement>, linha: T) {
    if (evento.key === "Enter") aoAbrir?.(linha);
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      const alvo = evento.key === "ArrowDown" ? evento.currentTarget.nextElementSibling : evento.currentTarget.previousElementSibling;
      (alvo as HTMLElement | null)?.focus();
    }
  }

  const filtraveis = colunas.filter((c) => c.filtro);
  const ordemTodas = ordemCompleta(colunas, config);

  return (
    <section aria-label={titulo} className="relative flex h-full min-h-0 flex-col overflow-hidden">
      {colunaArrastada && (
        // Ponto de soltar: aparece só durante o arrasto de um título de coluna, sobre a barra de cima; soltar agrupa por ela.
        <div
          role="region"
          aria-label="Soltar para agrupar"
          onDragOver={(e) => {
            if (colunas.find((c) => c.id === colunaArrastada)?.agrupavel) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (colunas.find((c) => c.id === colunaArrastada)?.agrupavel) agruparPor(colunaArrastada);
            setColunaArrastada(null);
            setAlvoDoArrasto(null);
          }}
          className={cn(
            "absolute inset-x-3 top-1 z-20 flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-dashed text-sm font-medium",
            colunas.find((c) => c.id === colunaArrastada)?.agrupavel ? "border-primaria/50 bg-cartao text-primaria shadow-md" : "border-borda-forte bg-cartao text-suave",
          )}
        >
          <IconeAgrupar width={18} height={18} />
          {colunas.find((c) => c.id === colunaArrastada)?.agrupavel
            ? `Solte aqui para agrupar por ${colunas.find((c) => c.id === colunaArrastada)!.titulo}`
            : `Não dá para agrupar por ${colunas.find((c) => c.id === colunaArrastada)?.titulo ?? "esta coluna"}`}
        </div>
      )}
      <div className="flex shrink-0 items-center gap-2 px-3 py-2">
        <button
          type="button"
          className="inline-flex h-9 items-center gap-0.5 rounded-padrao px-1.5 text-texto hover:text-primaria active:scale-90"
          aria-expanded={filtrosAbertos}
          aria-label={filtrosAbertos ? "Recolher filtros" : "Abrir filtros"}
          title={filtrosAbertos ? "Recolher filtros" : "Filtros"}
          onClick={() => setFiltrosAbertos((a) => !a)}
        >
          <IconeFiltro width={16} height={16} />
          {filtrosAbertos ? <IconeSetaCima /> : <IconeSeta />}
        </button>
        {novo && (
          <button
            type="button"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primaria text-primaria-texto hover:brightness-110 active:scale-90"
            aria-label={novo.rotulo}
            title={novo.rotulo}
            onClick={novo.aoClicar}
          >
            <IconeMais width={16} height={16} />
          </button>
        )}
        <div className="relative w-72 min-w-0">
          <Input
            id={idBusca}
            type="search"
            aria-label="Buscar"
            value={buscaDigitada}
            placeholder="Buscar"
            className="rounded-full border-transparent bg-fundo-suave pl-10 shadow-none focus-visible:bg-fundo"
            onChange={(e) => setBuscaDigitada(e.target.value)}
          />
          <IconeBusca className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-suave" />
        </div>
        <div className="ml-auto flex items-center gap-1">
          {colunasAgrupaveis.length > 0 && (
            <Popover
              aberto={menu === "agrupar"}
              aoFechar={() => setMenu(null)}
              titulo="Agrupar por"
              gatilho={
                <button
                  type="button"
                  className={cn(
                    "inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90 aria-expanded:bg-realce",
                    colunaDoGrupo && "bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] text-primaria",
                  )}
                  aria-label="Agrupar"
                  aria-expanded={menu === "agrupar"}
                  title={colunaDoGrupo ? `Agrupado por ${colunaDoGrupo.titulo}` : "Agrupar linhas"}
                  onClick={() => setMenu((m) => (m === "agrupar" ? null : "agrupar"))}
                >
                  <IconeAgrupar width={18} height={18} />
                </button>
              }
            >
              <ul className="flex flex-col" role="radiogroup" aria-label="Agrupar por">
                {[{ id: null as string | null, titulo: "Sem agrupamento" }, ...colunasAgrupaveis].map((opcao) => (
                  <li key={opcao.id ?? "nenhum"} className="border-b border-borda last:border-b-0">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={(colunaDoGrupo?.id ?? null) === opcao.id}
                      className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left text-sm"
                      onClick={() => agruparPor(opcao.id)}
                    >
                      <span aria-hidden="true" className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-borda-forte", (colunaDoGrupo?.id ?? null) === opcao.id && "border-marca bg-marca")}>
                        {(colunaDoGrupo?.id ?? null) === opcao.id && <span className="size-2 rounded-full bg-primaria-texto" />}
                      </span>
                      {opcao.titulo}
                    </button>
                  </li>
                ))}
              </ul>
            </Popover>
          )}
          <Popover
            aberto={menu === "visoes"}
            aoFechar={() => setMenu(null)}
            titulo="Visualizações salvas"
            gatilho={
              <button
                type="button"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90 aria-expanded:bg-realce"
                aria-label="Visualizações"
                aria-expanded={menu === "visoes"}
                title="Visualizações salvas"
                onClick={() => setMenu((m) => (m === "visoes" ? null : "visoes"))}
              >
                <IconeOlho width={18} height={18} />
              </button>
            }
            rodape={
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  salvarVisaoAtual();
                }}
              >
                <Input aria-label="Nome da visualização" placeholder="Nome da visualização" value={nomeDaVisao} onChange={(e) => setNomeDaVisao(e.target.value)} />
                <Button type="submit" aria-label="Salvar visualização" className="shrink-0 px-3" motivoDesabilitado={nomeDaVisao.trim() ? undefined : "Dê um nome à visualização."} dica="fim">
                  <IconeSalvar width={18} height={18} />
                </Button>
              </form>
            }
          >
            {visoes.length === 0 ? (
              <p className="py-2 text-sm text-suave">Nenhuma visualização salva.</p>
            ) : (
              <ul className="flex flex-col">
                {visoes.map((visao) => (
                  <li key={visao.nome} className="flex items-center gap-1 border-b border-borda last:border-b-0">
                    <button type="button" className="min-w-0 flex-1 cursor-pointer truncate rounded-padrao px-1 py-2.5 text-left text-sm hover:text-primaria" onClick={() => aplicarVisao(visao)}>
                      {visao.nome}
                    </button>
                    <button
                      type="button"
                      aria-label={`Excluir a visualização ${visao.nome}`}
                      title="Excluir"
                      className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:text-perigo"
                      onClick={() => {
                        const restantes = removerVisao(visoes, visao.nome);
                        setVisoes(restantes);
                        gravarVisoes(chave, restantes);
                      }}
                    >
                      <IconeLixeira width={16} height={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Popover>

          <Popover
            aberto={menu === "colunas"}
            aoFechar={() => setMenu(null)}
            titulo="Configurar colunas"
            gatilho={
              <button
                type="button"
                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90 aria-expanded:bg-realce"
                aria-label="Colunas"
                aria-expanded={menu === "colunas"}
                title="Colunas"
                onClick={() => setMenu((m) => (m === "colunas" ? null : "colunas"))}
              >
                <IconeColunas width={18} height={18} />
              </button>
            }
            rodape={
              <div className="flex gap-2">
                <Button
                  variante="contorno"
                  className="flex-1 gap-2 px-2 [&_svg]:size-4"
                  onClick={() => {
                    const padrao = configInicial(colunas);
                    setConfig((c) => ({ ...c, ordemColunas: padrao.ordemColunas, ocultas: padrao.ocultas, larguras: {} }));
                  }}
                >
                  <IconeRestaurar />
                  Restaurar padrão
                </Button>
                <Button className="flex-1 gap-2 px-2 [&_svg]:size-4" onClick={() => setMenu(null)}>
                  <IconeSalvar />
                  Concluir
                </Button>
              </div>
            }
          >
            <ul className="flex flex-col">
              {ordemTodas.map((id, indice) => {
                const coluna = colunas.find((c) => c.id === id)!;
                return (
                  <li
                    key={id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      setArrastando(id);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (arrastando && arrastando !== id) setConfig((c) => ({ ...c, ordemColunas: reordenar(ordemTodas, arrastando, indice) }));
                      setArrastando(null);
                    }}
                    onDragEnd={() => setArrastando(null)}
                    className={cn("flex items-center gap-2 border-b border-borda last:border-b-0", arrastando === id && "opacity-40")}
                  >
                    <button
                      type="button"
                      aria-label={`Mover ${coluna.titulo} (setas para cima e para baixo)`}
                      title="Arraste para mudar a ordem"
                      className="inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-padrao text-suave hover:text-texto active:cursor-grabbing"
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                          e.preventDefault();
                          setConfig((c) => ({ ...c, ordemColunas: moverColuna(ordemTodas, id, e.key === "ArrowUp" ? -1 : 1) }));
                        }
                      }}
                    >
                      <IconeArrastar />
                    </button>
                    <label className="flex flex-1 cursor-pointer items-center gap-3 py-2.5 text-sm">
                      <input type="checkbox" className="peer sr-only" checked={!config.ocultas.includes(id)} onChange={() => setConfig((c) => ({ ...c, ocultas: alternarColuna(c.ocultas, id, ordemTodas) }))} />
                      <span
                        aria-hidden="true"
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-borda-forte text-transparent transition-colors peer-checked:border-marca peer-checked:bg-marca peer-checked:text-primaria-texto peer-focus-visible:shadow-[0_0_0_2px_var(--cartao),0_0_0_4px_var(--foco)]"
                      >
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m5 12.5 4.5 4.5L19 7.5" />
                        </svg>
                      </span>
                      {coluna.titulo}
                    </label>
                    <CampoLargura titulo={coluna.titulo} valor={larguraDaColuna(coluna, config)} aoMudar={(px) => setConfig((c) => definirLargura(c, id, px))} />
                  </li>
                );
              })}
            </ul>
          </Popover>
        </div>
      </div>

      {colunaDoGrupo && (
        <div className="flex shrink-0 items-center gap-2 px-3 pb-2 text-xs text-suave">
          Agrupado por
          <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] py-0.5 pl-3 pr-1 text-sm font-medium text-primaria">
            {colunaDoGrupo.titulo}
            <button type="button" aria-label="Remover agrupamento" title="Remover agrupamento" className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-realce" onClick={() => agruparPor(null)}>
              ×
            </button>
          </span>
        </div>
      )}

      {filtrosAbertos && (filtraveis.length > 0 || temFiltroAtivo(params, filtrosIniciais)) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pb-3 pt-1">
          {filtraveis.map((coluna) => (
            <FiltroDaColuna key={coluna.id} coluna={coluna} valor={params.filtros[coluna.id] ?? ""} aoMudar={(v) => mudarParams((p) => definirFiltro(p, coluna.id, v))} />
          ))}
          {temFiltroAtivo(params, filtrosIniciais) && (
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-suave hover:bg-realce hover:text-texto"
              onClick={() => {
                setBuscaDigitada("");
                mudarParams((p) => limparFiltros(p, filtrosIniciais));
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      )}

      <div className={cn("min-h-0 flex-1 overflow-auto border-t border-borda", carregando && pagina && "opacity-60")} aria-busy={carregando}>
        {erro ? (
          <EstadoErro
            erro={erro}
            aoTentarNovamente={() => setTentativa((t) => t + 1)}
            acao={
              // Pedido recusado (ordenação ou filtro que o servidor não aceita): tentar de novo repetiria o erro, então oferece a saída.
              erro.tipo === "validacao" ? (
                <Button
                  variante="contorno"
                  onClick={() => {
                    setBuscaDigitada("");
                    mudarParams((p) => ({ ...limparFiltros(p, filtrosIniciais), ordenar: [] }));
                  }}
                >
                  Limpar ordenação e filtros
                </Button>
              ) : undefined
            }
          />
        ) : carregando && !pagina ? (
          <Carregando rotulo={`Carregando ${titulo}`} />
        ) : pagina && pagina.itens.length === 0 ? (
          temFiltroAtivo(params, filtrosIniciais) ? (
            <EstadoVazio
              titulo="Nenhum resultado"
              descricao="Nada corresponde à busca e aos filtros atuais."
              acao={
                <Button
                  variante="contorno"
                  onClick={() => {
                    setBuscaDigitada("");
                    mudarParams((p) => limparFiltros(p, filtrosIniciais));
                  }}
                >
                  Limpar filtros
                </Button>
              }
            />
          ) : (
            <EstadoVazio titulo={mensagemVazia} />
          )
        ) : (
          <table className="border-collapse text-sm" style={{ tableLayout: "fixed", width: "100%", minWidth: larguraTotal }}>
            <caption className="sr-only">{titulo}</caption>
            <thead className="sticky top-0 z-10 bg-fundo-suave text-left text-xs text-suave">
              <tr>
                {acoes && (
                  <th scope="col" style={{ width: 136 }} className="h-11 select-none whitespace-nowrap px-3 font-semibold">
                    Ações
                  </th>
                )}
                {visiveis.map((coluna) => {
                  const posicao = params.ordenar.findIndex((o) => o.coluna === coluna.id);
                  const ordem = posicao >= 0 ? params.ordenar[posicao]!.direcao : null;
                  const comVarias = params.ordenar.length > 1;
                  return (
                    <th
                      key={coluna.id}
                      scope="col"
                      // O nome da coluna é só o título (a alça de redimensionar, dentro dela, tem nome próprio).
                      aria-label={coluna.titulo}
                      aria-sort={ordem === "asc" ? "ascending" : ordem === "desc" ? "descending" : coluna.ordenavel ? "none" : undefined}
                      style={{ width: larguraDaColuna(coluna, config) }}
                      draggable
                      title="Arraste para mudar a coluna de lugar ou para o quadro de agrupar"
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", coluna.id);
                        setColunaArrastada(coluna.id);
                      }}
                      onDragOver={(e) => {
                        if (!colunaArrastada || colunaArrastada === coluna.id) return;
                        e.preventDefault();
                        setAlvoDoArrasto(coluna.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (colunaArrastada && colunaArrastada !== coluna.id) setConfig((c) => ({ ...c, ordemColunas: reordenar(ordemTodas, colunaArrastada, ordemTodas.indexOf(coluna.id)) }));
                        setColunaArrastada(null);
                        setAlvoDoArrasto(null);
                      }}
                      onDragEnd={() => {
                        setColunaArrastada(null);
                        setAlvoDoArrasto(null);
                      }}
                      className={cn(
                        // O "|" entre as colunas é a própria alça de redimensionar (no fim do título): fica fino e cinza, e ao
                        // passar o mouse ele mesmo engrossa e ganha cor, sem criar outro traço ao lado.
                        "relative h-11 select-none overflow-hidden whitespace-nowrap px-3 font-semibold",
                        coluna.alinharDireita && "text-right",
                        colunaArrastada === coluna.id && "opacity-40",
                        alvoDoArrasto === coluna.id && "shadow-[inset_3px_0_0_var(--primaria)]",
                      )}
                    >
                      {coluna.ordenavel ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-padrao hover:text-texto"
                          title="Clique para ordenar e clique de novo para inverter. Shift+clique soma outra coluna à ordenação."
                          // Shift+clique não pode selecionar texto da tabela.
                          onMouseDown={(e) => e.shiftKey && e.preventDefault()}
                          onClick={(e) => mudarParams((p) => alternarOrdenacao(p, coluna.id, e.shiftKey))}
                        >
                          {coluna.titulo}
                          {/* Sem ordenação não há seta (o título já é clicável); o espaço dela fica reservado para o cabeçalho não pular quando a seta aparecer. */}
                          <span aria-hidden="true" className={cn(!ordem && "invisible")}>
                            {ordem === "desc" ? "▼" : "▲"}
                          </span>
                          {comVarias && ordem && (
                            <>
                              <span aria-hidden="true" className="inline-flex size-4 items-center justify-center rounded-full bg-primaria text-[0.65rem] leading-none text-primaria-texto">
                                {posicao + 1}
                              </span>
                              <span className="sr-only">{`, ${posicao + 1}ª coluna da ordenação`}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        coluna.titulo
                      )}
                      <span
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Largura de ${coluna.titulo}: arraste, use as setas ou clique duas vezes para voltar ao padrão`}
                        tabIndex={0}
                        title="Arraste para mudar a largura. Duplo clique volta ao padrão."
                        className="absolute inset-y-0 right-0 z-10 w-3 cursor-col-resize touch-none focus-visible:outline-none after:absolute after:inset-y-3 after:right-0 after:w-px after:bg-borda-forte after:transition-colors hover:after:w-0.5 hover:after:bg-primaria focus-visible:after:w-0.5 focus-visible:after:bg-primaria"
                        draggable={false}
                        onDragStart={(e) => {
                          // Pegar a borda é redimensionar, nunca arrastar a coluna.
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          comecarRedimensao(coluna, e.clientX);
                        }}
                        onDoubleClick={() => setConfig((c) => definirLargura(c, coluna.id, undefined))}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                            e.preventDefault();
                            setConfig((c) => definirLargura(c, coluna.id, larguraDaColuna(coluna, c) + (e.key === "ArrowRight" ? 10 : -10)));
                          }
                        }}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody ref={corpo}>
              {pagina?.itens.flatMap((linha, i, todos) => {
                const grupo = colunaDoGrupo ? textoDoGrupo(colunaDoGrupo, linha) : null;
                const abreGrupo = colunaDoGrupo !== undefined && (i === 0 || textoDoGrupo(colunaDoGrupo, todos[i - 1]!) !== grupo);
                const recolhido = grupo !== null && recolhidos.has(grupo);
                let tituloDoGrupo = null;
                if (abreGrupo && colunaDoGrupo && grupo !== null) {
                  let quantas = 0;
                  while (i + quantas < todos.length && textoDoGrupo(colunaDoGrupo, todos[i + quantas]!) === grupo) quantas++;
                  tituloDoGrupo = (
                    <tr key={`grupo:${i}`} className="border-t border-borda bg-fundo-suave">
                      <td colSpan={visiveis.length + (acoes ? 1 : 0)} className="px-3 py-0">
                        <button type="button" aria-expanded={!recolhido} className="flex h-10 w-full cursor-pointer items-center gap-2 text-left text-sm" onClick={() => alternarGrupo(grupo)}>
                          <IconeSeta className={cn("shrink-0 text-suave transition-transform", recolhido && "-rotate-90")} />
                          <span className="text-suave">{colunaDoGrupo.titulo}:</span>
                          <span className="font-semibold">{grupo || "—"}</span>
                          <span className="rounded-full bg-realce px-2 py-0.5 text-xs text-suave">{quantas}</span>
                        </button>
                      </td>
                    </tr>
                  );
                }
                const daLinha = acoes?.(linha, recarregar) ?? [];
                const principais = daLinha.filter((a) => !a.secundaria);
                const secundarias = daLinha.filter((a) => a.secundaria);
                const linhaEl = (
                <tr
                  key={idDaLinha(linha)}
                  tabIndex={aoAbrir ? 0 : undefined}
                  onDoubleClick={() => aoAbrir?.(linha)}
                  onKeyDown={(e) => aoTeclarNaLinha(e, linha)}
                  onContextMenu={
                    daLinha.length > 0
                      ? (e: MouseEvent) => {
                          e.preventDefault();
                          abrirMenuDaLinha(e.clientX, e.clientY, daLinha, `contexto:${idDaLinha(linha)}`);
                        }
                      : undefined
                  }
                  className="h-12 border-t border-borda hover:bg-realce focus-visible:bg-realce"
                >
                  {acoes && (
                    <td className="px-3">
                      <AcoesDaLinha>
                        {principais.map((a) => (
                          <AcaoDaLinha key={a.id} icone={a.icone} rotulo={a.rotulo} aoClicar={a.aoClicar} tom={a.tom} indisponivelPorque={a.indisponivelPorque} />
                        ))}
                        {secundarias.length > 0 && (
                          <AcaoDaLinha
                            icone={<IconeTresPontos />}
                            rotulo="Mais opções"
                            gatilhoDeMenu
                            // Abre ao lado do botão, com ele no meio da borda esquerda da caixa; clicar de novo com o menu aberto fecha.
                            aoClicar={(botao) =>
                              menuDaLinha?.origem === `mais:${idDaLinha(linha)}`
                                ? setMenuDaLinha(null)
                                : abrirMenuDaLinha(botao.right + 6, botao.top + botao.height / 2, secundarias, `mais:${idDaLinha(linha)}`, true)
                            }
                          />
                        )}
                      </AcoesDaLinha>
                    </td>
                  )}
                  {visiveis.map((coluna) => (
                    <td key={coluna.id} className={cn("overflow-hidden text-ellipsis whitespace-nowrap px-3", coluna.alinharDireita && "text-right tabular-nums")}>
                      {coluna.celula(linha)}
                    </td>
                  ))}
                </tr>
                );
                return [tituloDoGrupo, recolhido ? null : linhaEl];
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-borda px-3 py-1.5 text-xs text-suave">
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2">
            Itens por página
            <select
              className="h-8 rounded-padrao border border-borda-forte bg-fundo px-2 text-texto"
              value={params.tamanho}
              onChange={(e) => mudarParams((p) => mudarTamanho(p, Number(e.target.value)))}
            >
              {TAMANHOS_DE_PAGINA.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <span aria-live="polite">{pagina ? (total === 0 ? "0 itens" : `${(params.pagina - 1) * params.tamanho + 1}-${Math.min(params.pagina * params.tamanho, total)} de ${total} ${total === 1 ? "item" : "itens"}`) : ""}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-medium text-texto">{pagina ? `Página ${Math.min(params.pagina, paginas)} de ${paginas}` : ""}</span>
          <Button
            variante="contorno"
            tamanho="pequeno"
            dica="fim"
            lado="acima"
            className="gap-1"
            motivoDesabilitado={params.pagina <= 1 ? "Você já está na primeira página." : undefined}
            onClick={() => mudarParams((p) => irParaPagina(p, p.pagina - 1, total))}
          >
            <IconeEsquerda />
            Voltar
          </Button>
          <Button
            variante="contorno"
            tamanho="pequeno"
            dica="fim"
            lado="acima"
            className="gap-1"
            motivoDesabilitado={params.pagina >= paginas ? "Você já está na última página." : undefined}
            onClick={() => mudarParams((p) => irParaPagina(p, p.pagina + 1, total))}
          >
            Avançar
            <IconeDireita />
          </Button>
        </div>
      </div>

      {menuDaLinha && <MenuDeAcoes x={menuDaLinha.x} y={menuDaLinha.y} itens={menuDaLinha.itens} aoFechar={fecharMenuDaLinha} rotulo="Ações da linha" centrarEmY={menuDaLinha.aoLado} />}
    </section>
  );
}

/** Largura da coluna em px: digitar vale ao sair do campo ou com Enter (digitando "1" a caminho de "120" não pode virar 60 no meio). */
function CampoLargura({ titulo, valor, aoMudar }: { titulo: string; valor: number; aoMudar: (px: number) => void }) {
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);
  const confirmar = () => {
    const px = Number(texto);
    if (Number.isFinite(px) && texto.trim() !== "") aoMudar(px);
    else setTexto(String(valor));
  };
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-suave">
      <input
        type="number"
        inputMode="numeric"
        min={LARGURA_MINIMA}
        max={LARGURA_MAXIMA}
        aria-label={`Largura de ${titulo} em pixels`}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), confirmar())}
        className="h-8 w-16 rounded-full border border-borda bg-fundo-suave px-2 text-center text-sm tabular-nums text-suave focus-visible:border-foco focus-visible:text-texto focus-visible:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      px
    </span>
  );
}

function FiltroDaColuna<T>({ coluna, valor, aoMudar }: { coluna: ColunaGrid<T>; valor: string; aoMudar: (valor: string) => void }) {
  const id = useId();
  const [digitado, setDigitado] = useState(valor);

  // Filtro de texto também espera uma pausa; quando o valor muda por fora (ex.: "Limpar filtros"), acompanha.
  useEffect(() => setDigitado(valor), [valor]);
  useEffect(() => {
    if (digitado === valor) return;
    const espera = setTimeout(() => aoMudar(digitado), 300);
    return () => clearTimeout(espera);
  }, [digitado, valor, aoMudar]);

  if (!coluna.filtro) return null;
  const pilula = "h-8 rounded-full border-transparent bg-fundo-suave px-3 text-xs shadow-none";

  if (coluna.filtro.tipo === "alternancia") {
    return (
      <div role="group" aria-label={coluna.titulo} className="flex items-center gap-1.5 text-xs">
        <span className="shrink-0 text-suave">{coluna.titulo}</span>
        {coluna.filtro.opcoes.map((o) => {
          const ligado = valor === o.valor;
          return (
            <button
              key={o.valor}
              type="button"
              aria-pressed={ligado}
              className={cn(
                "h-8 rounded-full px-3 text-xs font-medium",
                ligado
                  ? o.tom === "perigo"
                    ? "bg-perigo-suave text-perigo ring-1 ring-perigo"
                    : o.tom === "alerta"
                      ? "bg-alerta-suave text-alerta ring-1 ring-alerta"
                      : "bg-fundo-suave text-texto ring-1 ring-borda-forte"
                  : "bg-fundo-suave text-suave hover:text-texto",
              )}
              onClick={() => aoMudar(ligado ? "" : o.valor)}
            >
              {o.rotulo}
            </button>
          );
        })}
      </div>
    );
  }

  if (coluna.filtro.tipo === "periodo") {
    const { de, ate } = periodoDe(valor);
    return (
      <div role="group" aria-label={coluna.titulo} className="flex items-center gap-1.5 text-xs">
        <span className="shrink-0 text-suave">{coluna.titulo}</span>
        <Input type="date" aria-label={`${coluna.titulo}: de`} value={de} max={ate || undefined} onChange={(e) => aoMudar(valorDePeriodo(e.target.value, ate))} className={cn(pilula, "w-36")} />
        <span className="text-suave">até</span>
        <Input type="date" aria-label={`${coluna.titulo}: até`} value={ate} min={de || undefined} onChange={(e) => aoMudar(valorDePeriodo(de, e.target.value))} className={cn(pilula, "w-36")} />
      </div>
    );
  }

  return (
    <label className="flex items-center gap-1.5 text-xs" htmlFor={id}>
      <span className="shrink-0 text-suave">{coluna.titulo}</span>
      {coluna.filtro.tipo === "selecao" ? (
        <select id={id} className={cn("rounded-full border px-3 text-xs text-texto", pilula, "h-8 w-auto")} value={valor} onChange={(e) => aoMudar(e.target.value)}>
          <option value="">Todos</option>
          {coluna.filtro.opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      ) : (
        <Input id={id} value={digitado} onChange={(e) => setDigitado(e.target.value)} className={cn(pilula, "w-36")} />
      )}
    </label>
  );
}
