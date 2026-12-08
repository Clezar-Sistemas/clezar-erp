import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type MutableRefObject, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Segmentado } from "@/shared/ui/Segmentado";
import { Popover } from "@/shared/ui/Popover";
import { AcaoDaLinha, AcoesDaLinha } from "@/shared/ui/AcoesDaLinha";
import { MenuDeAcoes, type ItemDoMenu } from "@/shared/ui/MenuDeAcoes";
import { IconeBusca, IconeColunas, IconeFiltro, IconeMais, IconeOlho, IconeTresPontos, IconeAgrupar, IconeArrastar, IconeLixeira, IconeRestaurar, IconeSalvar, IconeSeta, IconeSetaCima } from "@/shared/ui/icones";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/Estados";
import { useAbaAtiva } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";
import { useBuscaPedida } from "@/shared/lib/buscaPedida";
import {
  alterarBusca,
  alternarColuna,
  alternarOrdenacao,
  colunasVisiveis,
  configInicial,
  definirFiltro,
  limparDependentes,
  definirLargura,
  larguraDaColuna,
  textoDoGrupo,
  gravarVisoes,
  lerVisoes,
  limparFiltros,
  moverColuna,
  ordemCompleta,
  paramsIniciais,
  removerVisao,
  salvarVisao,
  temFiltroAtivo,
  totalDePaginas,
  type ColunaGrid,
  type ConfigGrid,
  type PaginaGrid,
  type RamoDaArvore,
  type ParamsGrid,
  type Visao,
} from "./logica";
import { CampoLargura, FiltroDaColuna } from "./FiltrosDaGrid";
import { RodapeDaGrid } from "./RodapeDaGrid";
import { useCargaDaGrid } from "./useCargaDaGrid";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

export { ErroDeCarregamento } from "./useCargaDaGrid";

/** Move o item `id` para a posição `para` da lista (arrastar e soltar). */
function reordenar(lista: string[], id: string, para: number): string[] {
  const sem = lista.filter((x) => x !== id);
  sem.splice(para, 0, id);
  return sem;
}


/** Ação de uma linha. As principais viram botões na segunda coluna; as demais ficam no menu "mais opções" (três pontos), na primeira. Todas entram no menu do botão direito. */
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

/** Ação sobre as linhas marcadas (barra que aparece em cima quando há seleção). `limpar` desmarca tudo. */
export interface AcaoEmLote<T> {
  id: string;
  rotulo: string;
  icone?: ReactNode;
  aoClicar: (linhas: T[], limpar: () => void) => void;
}

interface Props<T> {
  /** Identifica a grid para guardar as visões salvas (ex.: "clientes"). */
  chave: string;
  titulo: string;
  colunas: ColunaGrid<T>[];
  carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>;
  idDaLinha: (linha: T) => string;
  /** Enter na linha abre o registro. Não há duplo clique: ele seleciona a palavra, para quem quer copiar (Ctrl+C). */
  aoAbrir?: (linha: T) => void;
  /** Ações da linha: primeira coluna da grid e menu do botão direito. `recarregar` atualiza a página atual. */
  acoes?: (linha: T, recarregar: () => void) => AcaoDaGrid[];
  mensagemVazia?: string;
  /** Ação oferecida quando a lista está vazia de verdade (sem busca nem filtro), por exemplo "Criar os mais comuns". `recarregar` atualiza a lista. */
  acaoVazia?: (recarregar: () => void) => ReactNode;
  atrasoDaBuscaMs?: number;
  /** Filtros aplicados na primeira vez (por exemplo, só clientes ativos). O usuário pode mudar e salvar em uma visão. */
  filtrosIniciais?: Record<string, string>;
  /** Botão redondo de criar registro, na barra da grid (abre o cadastro). */
  novo?: { rotulo: string; aoClicar: () => void };
  /** Botões da tela ao lado do "+" (ex.: importar de um arquivo). */
  extrasDaBarra?: ReactNode;
  /** Recebe a função que recarrega a lista: para quem muda os dados fora da grid (um diálogo que lança ou baixa) e precisa atualizá-la. */
  recarregarRef?: MutableRefObject<(() => void) | null>;
  /**
   * Lista em árvore (a linha vem logo antes das suas subitens, com `nivel` maior): cada linha com subitens pode ser recolhida.
   * Só vale na ordem natural, sem ordenar nem agrupar, que é a única em que a árvore se mantém.
   */
  arvore?: { nivel: (linha: T) => number };
  /** Linha expansível: a célula recebe a seta (`ramo`) e, aberta, o que esta função devolve aparece embaixo da linha, na largura toda. */
  detalhe?: (linha: T) => ReactNode;
  /**
   * Primeira coluna com caixa de marcar. As marcadas valem em todas as páginas e buscas (até desmarcar) e alimentam as
   * `acoes` da barra de cima. `rotulo` dá o nome acessível de cada caixa.
   */
  selecao?: { rotulo: (linha: T) => string; acoes: AcaoEmLote<T>[] };
}

/**
 * Grid padrão: busca em tempo real, filtros por coluna, ordenação, paginação no servidor, colunas
 * configuráveis e visões salvas. O servidor decide o que devolver; aqui só cuidamos de pedir e exibir.
 */
/** As duas colunas fixas à esquerda, justas ao ícone: o menu (três pontos, só o botão) e as ações principais (abrir). */
const LARGURA_DO_MENU = 36;
const LARGURA_DAS_ACOES = 56;
const LARGURA_DA_SELECAO = 40;

/** Célula presa à esquerda: fundo opaco. O realce da linha vem de global.css (.tabela-de-consulta), igual para todas as células. */
const CELULA_FIXA = "sticky bg-fundo-suave";

export function DataGrid<T>({ chave, titulo, colunas, carregar, idDaLinha, aoAbrir, acoes, mensagemVazia = "Nada cadastrado ainda.", acaoVazia, atrasoDaBuscaMs = 300, filtrosIniciais, novo, extrasDaBarra, recarregarRef, arvore, detalhe, selecao }: Props<T>) {
  const [config, setConfig] = useState<ConfigGrid>(() => configInicial(colunas));
  const [params, setParams] = useState<ParamsGrid>(() => paramsIniciais({ filtros: filtrosIniciais }));
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [visoes, setVisoes] = useState<Visao[]>(() => lerVisoes(chave));
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [colunaArrastada, setColunaArrastada] = useState<string | null>(null);
  const [alvoDoArrasto, setAlvoDoArrasto] = useState<string | null>(null);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set());
  const [detalhesAbertos, setDetalhesAbertos] = useState<Set<string>>(() => new Set());
  const [marcadas, setMarcadas] = useState<Map<string, T>>(() => new Map());
  const [ramosRecolhidos, setRamosRecolhidos] = useState<Set<string>>(() => new Set());
  const [menu, setMenu] = useState<"colunas" | "visoes" | "agrupar" | null>(null);
  const [nomeDaVisao, setNomeDaVisao] = useState("");
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
  const [menuDaLinha, setMenuDaLinha] = useState<{ x: number; y: number; itens: ItemDoMenu[]; origem: string; aoLado: boolean } | null>(null);
  const idBusca = useId();
  // Com linhas marcadas a busca perde a vez: recolhe para a lupa (a pessoa pode reabri-la, e digitar desmarca o que estava marcado).
  const [buscaReaberta, setBuscaReaberta] = useState(false);
  const campoDeBusca = useRef<HTMLInputElement>(null);
  const corpo = useRef<HTMLTableSectionElement>(null);

  // Busca digitada → params, depois de uma pausa (uma consulta por pausa, não por tecla).
  useEffect(() => {
    const espera = setTimeout(() => setParams((p) => alterarBusca(p, buscaDigitada)), atrasoDaBuscaMs);
    return () => clearTimeout(espera);
  }, [buscaDigitada, atrasoDaBuscaMs]);

  // Busca vinda de fora (um vínculo clicado em outra tela): vale na hora, sem os filtros que estavam, para o registro aparecer.
  const buscarPorPedido = useCallback((texto: string) => {
    setBuscaDigitada(texto);
    setParams((p) => ({ ...p, busca: texto, filtros: {}, pagina: 1 }));
  }, []);
  useBuscaPedida(chave, buscarPorPedido);

  const buscaRecolhida = selecao !== undefined && marcadas.size > 0 && !buscaReaberta;
  useEffect(() => {
    if (marcadas.size === 0) setBuscaReaberta(false);
  }, [marcadas.size]);
  useEffect(() => {
    if (buscaReaberta) campoDeBusca.current?.focus();
  }, [buscaReaberta]);

  const { pagina, carregando, erro, recarregar } = useCargaDaGrid(carregar, params, config.agrupar ?? null);
  useEffect(() => {
    if (!recarregarRef) return;
    recarregarRef.current = recarregar;
    return () => {
      recarregarRef.current = null;
    };
  }, [recarregarRef, recarregar]);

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
  function alternarRamo(id: string) {
    setRamosRecolhidos((atuais) => {
      const novo = new Set(atuais);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  }
  const emArvore = arvore !== undefined && !colunaDoGrupo && params.ordenar.length === 0;
  function alternarDetalhe(id: string) {
    setDetalhesAbertos((atuais) => {
      const novo = new Set(atuais);
      if (!novo.delete(id)) novo.add(id);
      return novo;
    });
  }
  // A coluna do menu (três pontos) só existe quando alguma linha da página tem ação secundária: senão seria uma coluna vazia.
  const temMenu = acoes !== undefined && (pagina?.itens.some((r) => acoes(r, recarregar).some((a) => a.secundaria)) ?? false);
  // Colunas presas à esquerda, da esquerda para a direita: caixa de marcar, menu (três pontos) e ações principais.
  const larguraDaSelecao = selecao ? LARGURA_DA_SELECAO : 0;
  const larguraDoMenu = temMenu ? LARGURA_DO_MENU : 0;
  const colunasDeAcao = (selecao ? 1 : 0) + (acoes ? (temMenu ? 2 : 1) : 0);
  const larguraTotal = visiveis.reduce((soma, c) => soma + larguraDaColuna(c, config), 0) + larguraDaSelecao + (acoes ? larguraDoMenu + LARGURA_DAS_ACOES : 0);
  const itensDaPagina = pagina?.itens ?? [];
  const marcadasNaPagina = itensDaPagina.filter((l) => marcadas.has(idDaLinha(l))).length;
  function alternarMarca(linha: T) {
    setMarcadas((atuais) => {
      const novo = new Map(atuais);
      const id = idDaLinha(linha);
      if (!novo.delete(id)) novo.set(id, linha);
      return novo;
    });
  }
  function marcarPagina(marcar: boolean) {
    setMarcadas((atuais) => {
      const novo = new Map(atuais);
      for (const l of itensDaPagina) {
        if (marcar) novo.set(idDaLinha(l), l);
        else novo.delete(idDaLinha(l));
      }
      return novo;
    });
  }
  const limparMarcas = () => setMarcadas(new Map());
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

  // A aba da lista fica viva atrás das outras: ao voltar a ela (ex.: depois de salvar um cadastro), mostra o que mudou.
  const abaAtiva = useAbaAtiva();
  const eraAtiva = useRef(abaAtiva);
  useEffect(() => {
    if (abaAtiva && !eraAtiva.current) recarregar();
    eraAtiva.current = abaAtiva;
  }, [abaAtiva, recarregar]);

  const fecharMenuDaLinha = useCallback(() => setMenuDaLinha(null), []);

  /**
   * `aoLado`: menu dos três pontos, aberto ao lado do botão e centrado nele. Sem isso (botão direito), abre no cursor.
   * Nos dois, nomes curtos (sem o do registro) e com o ícone de cada ação.
   */
  function abrirMenuDaLinha(x: number, y: number, acoesDoMenu: AcaoDaGrid[], origem: string, aoLado = false) {
    const itens = acoesDoMenu.map((a) => ({ id: a.id, rotulo: a.rotuloDoMenu ?? a.rotulo, icone: a.icone, aoClicar: a.aoClicar, tom: a.tom, indisponivelPorque: a.indisponivelPorque }));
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
  // Filtro marcado com `emPilulas` fica ao lado da busca; o resto fica na linha de filtros, que recolhe.
  const segmentados = filtraveis.flatMap((c) =>
    c.filtro?.tipo === "selecao" && c.filtro.emPilulas && Array.isArray(c.filtro.opcoes)
      ? [{ coluna: c, opcoes: [{ valor: "", rotulo: "Todos" }, ...c.filtro.opcoes] }]
      : [],
  );
  const naLinha = filtraveis.filter((c) => !segmentados.some((x) => x.coluna.id === c.id));
  const filtrar = (id: string, valor: string) => mudarParams((p) => limparDependentes(definirFiltro(p, id, valor), colunas, id));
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
            colunas.find((c) => c.id === colunaArrastada)?.agrupavel ? "border-primaria/50 bg-cartao text-tinta shadow-md" : "border-borda-forte bg-cartao text-suave",
          )}
        >
          <IconeAgrupar width={18} height={18} />
          {colunas.find((c) => c.id === colunaArrastada)?.agrupavel
            ? `Solte aqui para agrupar por ${colunas.find((c) => c.id === colunaArrastada)!.titulo}`
            : `Não dá para agrupar por ${colunas.find((c) => c.id === colunaArrastada)?.titulo ?? "esta coluna"}`}
        </div>
      )}
      <div className="painel-da-grade surgir mx-3 mt-3 flex min-h-0 flex-1 flex-col rounded-3xl border border-borda">
      <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 py-3">
        <VoltarDoDesvio />
        {naLinha.length > 0 && (
        <button
          type="button"
          className="inline-flex h-10 items-center gap-0.5 rounded-padrao px-2 text-texto hover:text-tinta active:scale-90"
          aria-expanded={filtrosAbertos}
          aria-label={filtrosAbertos ? "Recolher filtros" : "Abrir filtros"}
          title={filtrosAbertos ? "Recolher filtros" : "Filtros"}
          onClick={() => setFiltrosAbertos((a) => !a)}
        >
          <IconeFiltro width={18} height={18} />
          {filtrosAbertos ? <IconeSetaCima width={17} height={17} /> : <IconeSeta width={17} height={17} />}
        </button>
        )}
        {novo && (
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primaria text-primaria-texto hover:brightness-110 active:scale-90"
            aria-label={novo.rotulo}
            title={novo.rotulo}
            onClick={novo.aoClicar}
          >
            <IconeMais width={18} height={18} />
          </button>
        )}
        {extrasDaBarra}
        <div className={cn("relative max-w-full shrink-0 overflow-hidden rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none", buscaRecolhida ? "w-10" : "w-60")}>
          <Input
            id={idBusca}
            ref={campoDeBusca}
            type="search"
            aria-label="Buscar"
            value={buscaDigitada}
            tabIndex={buscaRecolhida ? -1 : undefined}
            className={cn("h-10 rounded-full border-transparent bg-campo pl-11 shadow-none transition-opacity duration-200 focus-visible:bg-cartao", buscaRecolhida && "pointer-events-none opacity-0")}
            onChange={(e) => {
              setBuscaDigitada(e.target.value);
              // Quem volta a pesquisar deixou de escolher linhas: a marcação sai.
              if (marcadas.size > 0) limparMarcas();
            }}
          />
          {buscaRecolhida ? (
            <button type="button" className="absolute inset-0 inline-flex cursor-pointer items-center justify-center rounded-full bg-campo text-suave hover:text-texto active:scale-95" aria-label="Abrir a busca" title="Buscar" onClick={() => setBuscaReaberta(true)}>
              <IconeBusca width={18} height={18} />
            </button>
          ) : (
            <IconeBusca width={18} height={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-suave" />
          )}
        </div>
        {segmentados.map(({ coluna, opcoes }) => (
          <Segmentado key={coluna.id} rotulo={coluna.titulo} opcoes={opcoes} valor={params.filtros[coluna.id] ?? ""} aoMudar={(v) => filtrar(coluna.id, v)} />
        ))}
        {selecao && marcadas.size > 0 && (
          <div role="group" aria-label="Ações para as linhas marcadas" className="flex shrink-0 items-center gap-1 rounded-full bg-cartao py-0.5 pl-3 pr-1 text-sm">
            <span className="mr-1 font-medium tabular-nums">{marcadas.size === 1 ? "1 marcada" : `${marcadas.size} marcadas`}</span>
            {selecao.acoes.map((a) => (
              <button
                key={a.id}
                type="button"
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-cartao px-3 text-sm font-medium shadow-sm hover:bg-realce active:scale-95"
                onClick={() => a.aoClicar([...marcadas.values()], limparMarcas)}
              >
                {a.icone}
                {a.rotulo}
              </button>
            ))}
            <button type="button" className="inline-flex h-8 cursor-pointer items-center rounded-full px-3 text-xs text-suave hover:bg-realce hover:text-texto" onClick={limparMarcas}>
              Limpar marcação
            </button>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
        {/* Consultar de novo com os filtros de agora, sem recarregar o app inteiro (⌘R): a lupa se mexe enquanto procura. */}
        <button
          type="button"
          className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-95 disabled:cursor-default"
          aria-label="Consultar"
          title="Consultar de novo com os filtros atuais"
          disabled={carregando}
          onClick={recarregar}
        >
          <IconeBusca width={18} height={18} className={cn(carregando && "lupa-procurando")} />
        </button>
          {colunasAgrupaveis.length > 0 && (
            <Popover
              aberto={menu === "agrupar"}
              aoFechar={() => setMenu(null)}
              titulo="Agrupar por"
              gatilho={
                <button
                  type="button"
                  className={cn(
                    "inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90 aria-expanded:bg-realce",
                    colunaDoGrupo && "bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] text-tinta",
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
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90 aria-expanded:bg-realce"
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
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  salvarVisaoAtual();
                }}
              >
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-suave">
                  Nome da visualização
                  <Input value={nomeDaVisao} onChange={(e) => setNomeDaVisao(e.target.value)} />
                </label>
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
                    <button type="button" className="min-w-0 flex-1 cursor-pointer truncate rounded-padrao px-1 py-2.5 text-left text-sm hover:text-tinta" onClick={() => aplicarVisao(visao)}>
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
                className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90 aria-expanded:bg-realce"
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
          <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_oklab,var(--primaria)_12%,transparent)] py-0.5 pl-3 pr-1 text-sm font-medium text-tinta">
            {colunaDoGrupo.titulo}
            <button type="button" aria-label="Remover agrupamento" title="Remover agrupamento" className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-realce" onClick={() => agruparPor(null)}>
              ×
            </button>
          </span>
        </div>
      )}

      {((filtrosAbertos && naLinha.length > 0) || temFiltroAtivo(params, filtrosIniciais)) && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pb-3 pt-1">
          {filtrosAbertos && naLinha.map((coluna) => (
            <FiltroDaColuna
              key={coluna.id}
              coluna={coluna}
              valor={params.filtros[coluna.id] ?? ""}
              filtros={params.filtros}
              aoMudar={(v) => filtrar(coluna.id, v)}
            />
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

      <div className={cn("min-h-0 flex-1 overflow-auto rounded-b-3xl px-2", carregando && pagina && "opacity-60")} aria-busy={carregando}>
        {erro ? (
          <EstadoErro
            erro={erro}
            aoTentarNovamente={recarregar}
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
            <EstadoVazio titulo={mensagemVazia} acao={acaoVazia?.(recarregar)} />
          )
        ) : (
          <table className="tabela-de-consulta border-separate border-spacing-0 text-sm" style={{ tableLayout: "fixed", width: "100%", minWidth: larguraTotal }}>
            <caption className="sr-only">{titulo}</caption>
            <thead className="sticky top-0 z-10 bg-cartao text-left text-xs text-suave">
              <tr>
                {selecao && (
                  <th scope="col" style={{ width: LARGURA_DA_SELECAO }} className="sticky left-0 z-20 h-11 select-none bg-cartao px-3 shadow-[inset_-1px_0_0_var(--borda)]">
                    <input
                      type="checkbox"
                      aria-label="Marcar todas desta página"
                      className="size-4 cursor-pointer accent-primaria align-middle"
                      checked={itensDaPagina.length > 0 && marcadasNaPagina === itensDaPagina.length}
                      ref={(el) => {
                        if (el) el.indeterminate = marcadasNaPagina > 0 && marcadasNaPagina < itensDaPagina.length;
                      }}
                      onChange={(e) => marcarPagina(e.target.checked)}
                    />
                  </th>
                )}
                {acoes && (
                  <>
                    {/* Duas colunas presas à esquerda quando a tabela rola na horizontal: o menu (três pontos) e as ações principais
                        (abrir). O z-20 as põe acima das alças de redimensionar (z-10): as colunas de dados passam por baixo delas, e
                        as alças não podem aparecer por cima. */}
                    {temMenu && (
                      <th scope="col" style={{ width: LARGURA_DO_MENU, left: larguraDaSelecao }} className="sticky left-0 z-20 h-11 select-none bg-cartao px-1 font-semibold shadow-[inset_-1px_0_0_var(--borda)]">
                        <span className="sr-only">Menu</span>
                      </th>
                    )}
                    <th scope="col" style={{ width: LARGURA_DAS_ACOES, left: larguraDaSelecao + larguraDoMenu }} className="sticky z-20 h-11 select-none whitespace-nowrap bg-cartao px-3 text-center font-semibold shadow-[inset_-1px_0_0_var(--borda)]">
                      Ação
                    </th>
                  </>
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
                        // Sem linhas entre as colunas: a alça de redimensionar, no fim do título, só aparece ao passar o mouse.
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
                        className="absolute inset-y-0 right-0 z-10 w-3 cursor-col-resize touch-none focus-visible:outline-none after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-transparent after:transition-colors hover:after:w-0.5 hover:after:bg-primaria focus-visible:after:w-0.5 focus-visible:after:bg-primaria"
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
                {/* Sem largura: com a tabela em 100% e todas as colunas de largura fixa, a sobra seria repartida entre elas
                    (inclusive a de ações); esta coluna, no fim, a absorve, e as de verdade ficam coladas à esquerda, a primeira junto das ações. */}
                <th aria-hidden="true" className="p-0" />
              </tr>
            </thead>
            <tbody ref={corpo}>
              {pagina?.itens.flatMap((linha, i, todos) => {
                // Em árvore, some a linha que está dentro de um ramo recolhido: percorre as de cima até achar uma de nível menor.
                let ramo: RamoDaArvore | undefined;
                if (emArvore) {
                  const nivel = arvore.nivel(linha);
                  let limite = nivel;
                  for (let j = i - 1; j >= 0; j--) {
                    const nj = arvore.nivel(todos[j]!);
                    if (nj < limite) {
                      limite = nj;
                      if (ramosRecolhidos.has(idDaLinha(todos[j]!))) return [];
                    }
                  }
                  const id = idDaLinha(linha);
                  ramo = { temFilhas: i + 1 < todos.length && arvore.nivel(todos[i + 1]!) > nivel, recolhida: ramosRecolhidos.has(id), alternar: () => alternarRamo(id) };
                }
                const grupo = colunaDoGrupo ? textoDoGrupo(colunaDoGrupo, linha) : null;
                const abreGrupo = colunaDoGrupo !== undefined && (i === 0 || textoDoGrupo(colunaDoGrupo, todos[i - 1]!) !== grupo);
                const recolhido = grupo !== null && recolhidos.has(grupo);
                let tituloDoGrupo = null;
                if (abreGrupo && colunaDoGrupo && grupo !== null) {
                  let quantas = 0;
                  while (i + quantas < todos.length && textoDoGrupo(colunaDoGrupo, todos[i + quantas]!) === grupo) quantas++;
                  tituloDoGrupo = (
                    <tr key={`grupo:${i}`} className="border-t border-borda bg-cartao">
                      <td colSpan={visiveis.length + colunasDeAcao + 1} className="px-3 py-0">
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
                if (detalhe) {
                  const id = idDaLinha(linha);
                  ramo = { temFilhas: true, recolhida: !detalhesAbertos.has(id), alternar: () => alternarDetalhe(id) };
                }
                const daLinha = acoes?.(linha, recarregar) ?? [];
                const principais = daLinha.filter((a) => !a.secundaria);
                const secundarias = daLinha.filter((a) => a.secundaria);
                const linhaEl = (
                <tr
                  key={idDaLinha(linha)}
                  tabIndex={aoAbrir ? 0 : undefined}
                  onKeyDown={(e) => aoTeclarNaLinha(e, linha)}
                  onContextMenu={
                    daLinha.length > 0
                      ? (e: MouseEvent) => {
                          e.preventDefault();
                          abrirMenuDaLinha(e.clientX, e.clientY, daLinha, `contexto:${idDaLinha(linha)}`);
                        }
                      : undefined
                  }
                  className="group h-12 border-t border-borda"
                >
                  {selecao && (
                    <td className={cn(CELULA_FIXA, "left-0 px-3 shadow-[inset_-1px_0_0_var(--borda)]")}>
                      <input
                        type="checkbox"
                        aria-label={selecao.rotulo(linha)}
                        className="size-4 cursor-pointer accent-primaria align-middle"
                        checked={marcadas.has(idDaLinha(linha))}
                        onChange={() => alternarMarca(linha)}
                      />
                    </td>
                  )}
                  {acoes && (
                    <>
                      {/* Presas à esquerda, com fundo opaco para a rolagem não passar por baixo (o realce da linha vai por cima). */}
                      {temMenu && (
                      <td className={cn(CELULA_FIXA, "left-0 px-1 shadow-[inset_-1px_0_0_var(--borda)]")} style={{ left: larguraDaSelecao }}>
                        <AcoesDaLinha centralizada>
                          {secundarias.length > 0 && (
                            <AcaoDaLinha
                              icone={<IconeTresPontos />}
                              rotulo="Mais opções"
                              gatilhoDeMenu
                              // Abre ao lado do botão, com ele no meio da borda esquerda da caixa; clicar de novo com o menu aberto fecha. O ícone ocupa só o
                              // meio do botão (28px), então a caixa entra 2px nele para os pontos ficarem a ~10px do menu, e não a ~20px.
                              aoClicar={(botao) =>
                                menuDaLinha?.origem === `mais:${idDaLinha(linha)}`
                                  ? setMenuDaLinha(null)
                                  : abrirMenuDaLinha(botao.right - 2, botao.top + botao.height / 2, secundarias, `mais:${idDaLinha(linha)}`, true)
                              }
                            />
                          )}
                        </AcoesDaLinha>
                      </td>
                      )}
                      <td className={cn(CELULA_FIXA, "px-3 shadow-[inset_-1px_0_0_var(--borda)]")} style={{ left: larguraDaSelecao + larguraDoMenu }}>
                        <AcoesDaLinha centralizada>
                          {principais.map((a) => (
                            <AcaoDaLinha key={a.id} icone={a.icone} rotulo={a.rotulo} aoClicar={a.aoClicar} tom={a.tom} indisponivelPorque={a.indisponivelPorque} />
                          ))}
                        </AcoesDaLinha>
                      </td>
                    </>
                  )}
                  {visiveis.map((coluna) => (
                    <td key={coluna.id} className={cn("overflow-hidden text-ellipsis whitespace-nowrap px-3", coluna.alinharDireita && "text-right tabular-nums")}>
                      {coluna.celula(linha, ramo)}
                    </td>
                  ))}
                  <td aria-hidden="true" className="p-0" />
                </tr>
                );
                const emDetalhe =
                  detalhe && ramo && !ramo.recolhida ? (
                    <tr key={`detalhe:${idDaLinha(linha)}`} className="border-t border-borda bg-cartao">
                      <td colSpan={visiveis.length + colunasDeAcao + 1} className="px-3 py-3">
                        {detalhe(linha)}
                      </td>
                    </tr>
                  ) : null;
                return [tituloDoGrupo, recolhido ? null : linhaEl, recolhido ? null : emDetalhe];
              })}
            </tbody>
          </table>
        )}
      </div>

      </div>

      <RodapeDaGrid params={params} pagina={pagina} total={total} paginas={paginas} mudarParams={mudarParams} />

      {menuDaLinha && <MenuDeAcoes x={menuDaLinha.x} y={menuDaLinha.y} itens={menuDaLinha.itens} aoFechar={fecharMenuDaLinha} rotulo="Ações da linha" centrarEmY={menuDaLinha.aoLado} />}
    </section>
  );
}
