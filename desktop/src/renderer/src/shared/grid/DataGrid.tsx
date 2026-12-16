import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type MutableRefObject, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/campos";
import { Segmentado } from "@/shared/ui/Segmentado";
import { corresponde, ehMac, useAtalho, useTeclasDoAtalho } from "@/app/atalhos";
import { EsqueletoDaGrid } from "./EsqueletoDaGrid";
import { AcaoDaLinha, AcoesDaLinha } from "@/shared/ui/AcoesDaLinha";
import { MenuDeAcoes, type ItemDoMenu } from "@/shared/ui/MenuDeAcoes";
import { IconeBusca, IconeMais, IconeTresPontos, IconeAgrupar, IconeSeta, IconeSoma } from "@/shared/ui/icones";
import { Carregando, EstadoErro, EstadoVazio } from "@/shared/ui/Estados";
import { useAbaAtiva } from "@/app/navegacao";
import { cn } from "@/shared/lib/utils";
import { useBuscaPedida } from "@/shared/lib/buscaPedida";
import {
  alterarBusca,
  alternarOrdenacao,
  gravarEstatisticasAbertas,
  lerEstatisticasAbertas,
  colunasVisiveis,
  configInicial,
  definirFiltro,
  limparDependentes,
  definirLargura,
  larguraDaColuna,
  textoDoGrupo,
  limparFiltros,
  ordemCompleta,
  reordenar,
  paramsIniciais,
  temFiltroAtivo,
  totalDePaginas,
  type ColunaGrid,
  type ConfigGrid,
  type PaginaGrid,
  type RamoDaArvore,
  type ParamsGrid,
  type Visao,
} from "./logica";
import { linhasParaExportar } from "./exportar";
import { useNotificarSeHouver } from "@/shared/ui/Toasts";
import { abrirImpressao } from "@/shared/impressao/fila";
import { PainelDeFiltros } from "./FiltrosDaGrid";
import { BotaoAtualizar } from "./BotaoAtualizar";
import { OpcoesDaGrid } from "./OpcoesDaGrid";
import { RodapeDaGrid } from "./RodapeDaGrid";
import { useCargaDaGrid } from "./useCargaDaGrid";
import { VoltarDoDesvio } from "@/shared/ui/VoltarDoDesvio";

export { ErroDeCarregamento } from "./useCargaDaGrid";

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
  /** No menu, a ação vira um grupo: ao passar o mouse, estas abrem ao lado. */
  filhos?: Omit<AcaoDaGrid, "secundaria" | "filhos">[];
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
  /** Enter, ou o clique no espaço livre da linha, abre o registro. Clicar no texto não abre: dá para selecionar e copiar. */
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
  /** Os totais da lista, acima da tabela. O botão Σ da barra recolhe e expande (a escolha fica guardada por grid). */
  estatisticas?: ReactNode;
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

export function DataGrid<T>({ chave, titulo, colunas, carregar, idDaLinha, aoAbrir, acoes, mensagemVazia = "Nada cadastrado ainda.", acaoVazia, atrasoDaBuscaMs = 300, filtrosIniciais, novo, extrasDaBarra, estatisticas, recarregarRef, arvore, detalhe, selecao }: Props<T>) {
  const [config, setConfig] = useState<ConfigGrid>(() => configInicial(colunas));
  const [params, setParams] = useState<ParamsGrid>(() => paramsIniciais({ filtros: filtrosIniciais }));
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [colunaArrastada, setColunaArrastada] = useState<string | null>(null);
  const [alvoDoArrasto, setAlvoDoArrasto] = useState<string | null>(null);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(() => new Set());
  const [detalhesAbertos, setDetalhesAbertos] = useState<Set<string>>(() => new Set());
  const [marcadas, setMarcadas] = useState<Map<string, T>>(() => new Map());
  const [ramosRecolhidos, setRamosRecolhidos] = useState<Set<string>>(() => new Set());
  const [menuDaLinha, setMenuDaLinha] = useState<{ x: number; y: number; itens: ItemDoMenu[]; origem: string; aoLado: boolean } | null>(null);
  const [comEstatisticas, setComEstatisticas] = useState(() => lerEstatisticasAbertas(chave));
  function alternarEstatisticas() {
    setComEstatisticas(!comEstatisticas);
    gravarEstatisticasAbertas(chave, !comEstatisticas);
  }
  const corpo = useRef<HTMLTableSectionElement>(null);
  const notificar = useNotificarSeHouver();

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

  async function exportar() {
    try {
      const linhas = await linhasParaExportar(visiveis, carregar, params);
      abrirImpressao({
        tipo: "relatorio",
        titulo,
        campos: [],
        colunas: visiveis.map((c) => ({ titulo: c.titulo, numero: c.alinharDireita })),
        linhas: linhas.slice(1),
        totais: [["Registros", String(linhas.length - 1)]],
      });
    } catch {
      notificar({ tipo: "erro", texto: "Não foi possível exportar a lista." });
    }
  }

  function agruparPor(id: string | null) {
    setConfig((c) => ({ ...c, agrupar: id }));
    setRecolhidos(new Set());
    setParams((p) => ({ ...p, pagina: 1 }));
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

  // Aberto pelo teclado (Shift+Enter), o menu devolve o cursor à linha ao fechar: dá para seguir com as setas.
  const linhaDoMenuDoTeclado = useRef<string | null>(null);
  const fecharMenuDaLinha = useCallback(() => {
    setMenuDaLinha(null);
    const id = linhaDoMenuDoTeclado.current;
    linhaDoMenuDoTeclado.current = null;
    if (id) requestAnimationFrame(() => linhasDaTelaRef.current().find((l) => l.dataset["linha"] === id)?.focus());
  }, []);

  /**
   * `aoLado`: menu dos três pontos, aberto ao lado do botão e centrado nele. Sem isso (botão direito), abre no cursor.
   * Nos dois, nomes curtos (sem o do registro) e com o ícone de cada ação.
   */
  function abrirMenuDaLinha(x: number, y: number, acoesDoMenu: AcaoDaGrid[], origem: string, aoLado = false) {
    const paraItem = (a: AcaoDaGrid): ItemDoMenu => ({ id: a.id, rotulo: a.rotuloDoMenu ?? a.rotulo, icone: a.icone, aoClicar: a.aoClicar, tom: a.tom, indisponivelPorque: a.indisponivelPorque, filhos: a.filhos?.map(paraItem) });
    const itens = acoesDoMenu.map(paraItem);
    setMenuDaLinha({ x, y, itens, origem, aoLado });
  }

  function configAtual(): ConfigGrid {
    return { ...config, ordenar: params.ordenar, filtros: params.filtros, tamanho: params.tamanho };
  }

  function aplicarVisao(visao: Visao) {
    setConfig(visao.config);
    setBuscaDigitada("");
    setParams({ ...paramsIniciais(visao.config), pagina: 1 });
  }

  /** Abre pelo clique no espaço livre da linha: não no conteúdo (que se seleciona), nem em controles, nem ao terminar de selecionar um texto. */
  function aoClicarNaLinha(evento: MouseEvent, linha: T) {
    const alvo = evento.target as Element;
    if (!evento.currentTarget.contains(alvo) || alvo.closest("[data-conteudo], button, a, input, label") || window.getSelection()?.toString()) return;
    aoAbrir?.(linha);
  }

  // Teclado da lista: as setas andam pelas linhas (já na abertura da tela, sem clicar antes), Enter abre e Shift+Enter abre as ações.
  // As teclas são as que a pessoa escolheu em "Atalhos de teclado".
  const secao = useRef<HTMLElement>(null);
  const linhasDaTelaRef = useRef<() => HTMLTableRowElement[]>(() => []);
  const buscaRef = useRef<HTMLInputElement>(null);
  const teclasDeDescer = useTeclasDoAtalho("lista.proxima");
  const linhasDaTela = () => Array.from(corpo.current?.querySelectorAll<HTMLTableRowElement>("tr[data-linha]") ?? []);
  linhasDaTelaRef.current = linhasDaTela;
  // Painéis escondidos (uma aba do Início atrás de outra) não respondem ao teclado.
  const visivel = () => secao.current !== null && secao.current.closest("[hidden], [inert]") === null;
  const linhaFocada = () => {
    const el = document.activeElement;
    return el instanceof HTMLTableRowElement && el.dataset["linha"] !== undefined ? el : null;
  };
  function andar(passo: 1 | -1): void | false {
    const linhas = linhasDaTela();
    if (!visivel() || linhas.length === 0) return false;
    const atual = linhaFocada();
    const indice = atual ? linhas.indexOf(atual) + passo : passo === 1 ? 0 : linhas.length - 1;
    linhas[Math.min(Math.max(indice, 0), linhas.length - 1)]!.focus();
  }
  const linhaDe = (el: HTMLTableRowElement) => pagina?.itens.find((l) => idDaLinha(l) === el.dataset["linha"]);
  useAtalho("lista.proxima", () => andar(1));
  useAtalho("lista.anterior", () => andar(-1));
  useAtalho("lista.abrir", () => {
    const el = linhaFocada();
    const linha = el && linhaDe(el);
    if (!aoAbrir || !linha) return false;
    aoAbrir(linha);
  });
  useAtalho("lista.acoes", () => {
    const el = linhaFocada();
    const linha = el && linhaDe(el);
    const daLinha = linha ? (acoes?.(linha, recarregar) ?? []) : [];
    if (!el || !linha || daLinha.length === 0) return false;
    const caixa = el.getBoundingClientRect();
    linhaDoMenuDoTeclado.current = idDaLinha(linha);
    abrirMenuDaLinha(caixa.left + 72, caixa.top + caixa.height / 2, daLinha, `contexto:${idDaLinha(linha)}`, true);
  });
  useAtalho("lista.buscar", () => {
    if (!visivel() || !buscaRef.current) return false;
    buscaRef.current.focus();
    buscaRef.current.select();
  });
  useAtalho("lista.atualizar", () => (visivel() ? recarregar() : false));
  useAtalho("novo", () => (novo && visivel() ? novo.aoClicar() : false));

  // O filtro principal (`emPilulas`, a situação) fica à vista ao lado da busca; os outros, no painel "Filtros".
  const principal = colunas.flatMap((c) =>
    c.filtro?.tipo === "selecao" && c.filtro.emPilulas && Array.isArray(c.filtro.opcoes)
      ? [{ coluna: c, opcoes: [...c.filtro.opcoes, { valor: "", rotulo: c.filtro.todos ?? "Todos" }] }]
      : [],
  )[0];
  const noPainel = colunas.filter((c) => c.filtro && c.id !== principal?.coluna.id);
  const filtrar = (id: string, valor: string) => mudarParams((p) => limparDependentes(definirFiltro(p, id, valor), colunas, id));
  const limparTudo = () => {
    setBuscaDigitada("");
    mudarParams((p) => limparFiltros(p, filtrosIniciais));
  };
  const ordemTodas = ordemCompleta(colunas, config);

  return (
    <section ref={secao} aria-label={titulo} className="relative flex h-full min-h-0 flex-col overflow-hidden">
      {comEstatisticas && estatisticas}
      <div className="painel-da-grade surgir relative mx-3 mt-3 flex min-h-0 flex-1 flex-col rounded-3xl border border-borda">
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
      <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 py-3">
        <VoltarDoDesvio />
        {novo && (
          <button
            type="button"
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primaria text-primaria-texto hover:brightness-110 active:scale-90"
            aria-label={novo.rotulo}
            title={novo.rotulo}
            onClick={novo.aoClicar}
          >
            <IconeMais width={18} height={18} />
          </button>
        )}
        {extrasDaBarra}
        <div className="relative w-60 max-w-full shrink-0">
          <Input
            ref={buscaRef}
            type="search"
            aria-label="Buscar"
            value={buscaDigitada}
            // Seta para baixo na busca desce para a primeira linha.
            onKeyDown={(e) => {
              if (corresponde(e, teclasDeDescer, ehMac()) && andar(1) !== false) e.preventDefault();
            }}
            className="h-10 rounded-full border-transparent bg-campo pl-11 shadow-none focus-visible:bg-cartao"
            onChange={(e) => {
              setBuscaDigitada(e.target.value);
              // Quem volta a pesquisar deixou de escolher linhas: a marcação sai.
              if (marcadas.size > 0) limparMarcas();
            }}
          />
          <IconeBusca width={18} height={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-suave" />
        </div>
        <BotaoAtualizar carregando={carregando} aoAtualizar={recarregar} />
        {principal && (
          <Segmentado
            semRotulo
            rotulo={principal.coluna.titulo}
            opcoes={principal.opcoes}
            valor={params.filtros[principal.coluna.id] ?? ""}
            aoMudar={(v) => filtrar(principal.coluna.id, v)}
          />
        )}
        {noPainel.length > 0 && <PainelDeFiltros colunas={noPainel} filtros={params.filtros} aoMudar={filtrar} aoLimpar={limparTudo} />}
        {selecao?.acoes.map((a) => (
          <button
            key={a.id}
            type="button"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-texto hover:bg-realce active:scale-95 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:active:scale-100"
            aria-disabled={marcadas.size === 0}
            title={marcadas.size === 0 ? "Marque ao menos uma linha na lista." : undefined}
            onClick={() => marcadas.size > 0 && a.aoClicar([...marcadas.values()], limparMarcas)}
          >
            {a.icone}
            {a.rotulo}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          {estatisticas && (
            <button
              type="button"
              className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto aria-pressed:bg-realce aria-pressed:text-texto"
              aria-label="Estatísticas"
              aria-pressed={comEstatisticas}
              title={comEstatisticas ? "Recolher estatísticas" : "Mostrar estatísticas"}
              onClick={alternarEstatisticas}
            >
              <IconeSoma width={18} height={18} />
            </button>
          )}
          <OpcoesDaGrid
            chave={chave}
            colunas={colunas}
            config={config}
            mudarConfig={setConfig}
            grupo={colunaDoGrupo}
            aoAgrupar={agruparPor}
            configAtual={configAtual}
            aoAplicarVisao={aplicarVisao}
            aoExportar={() => void exportar()}
          />
        </div>
      </div>

      {/* Margem, e não padding: as colunas presas param antes do padding, e o conteúdo rolado aparecia nessa fresta. */}
      <div className={cn("mx-2 min-h-0 flex-1 overflow-auto rounded-b-3xl", carregando && pagina && "opacity-60")} aria-busy={carregando}>
        {carregando && pagina && <div role="progressbar" aria-label="Atualizando a lista" className="barra-atualizando sticky top-0 z-10" />}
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
          <EsqueletoDaGrid
            rotulo={`Carregando ${titulo}`}
            colunas={visiveis.map((c) => ({ id: c.id, titulo: c.titulo, largura: larguraDaColuna(c, config), alinharDireita: c.alinharDireita }))}
            larguraDaSelecao={larguraDaSelecao}
            larguraDasAcoes={acoes ? LARGURA_DAS_ACOES : 0}
            larguraTotal={larguraTotal}
          />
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
                  data-linha={idDaLinha(linha)}
                  // Enquanto o menu da linha está aberto, ela segue realçada (o foco foi para o menu).
                  data-menu-aberto={menuDaLinha?.origem.endsWith(`:${idDaLinha(linha)}`) || undefined}
                  tabIndex={aoAbrir || acoes ? 0 : undefined}
                  onClick={aoAbrir ? (e: MouseEvent) => aoClicarNaLinha(e, linha) : undefined}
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
                    <td data-conteudo="" className={cn(CELULA_FIXA, "left-0 px-3 shadow-[inset_-1px_0_0_var(--borda)]")}>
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
                      <td data-conteudo="" className={cn(CELULA_FIXA, "left-0 px-1 shadow-[inset_-1px_0_0_var(--borda)]")} style={{ left: larguraDaSelecao }}>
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
                      <td data-conteudo="" className={cn(CELULA_FIXA, "px-3 shadow-[inset_-1px_0_0_var(--borda)]")} style={{ left: larguraDaSelecao + larguraDoMenu }}>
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
                      {/* O conteúdo é para ler e copiar: clicar nele não abre o registro; o resto da célula e da linha, sim. */}
                      {/* A folga (margem negativa e recheio) é onde cabe a caixa dos vínculos, que passa do texto e senão sairia cortada. */}
                      <span data-conteudo="" className="-mx-1.5 -my-0.5 inline-block max-w-[calc(100%+0.75rem)] overflow-hidden text-ellipsis px-1.5 py-0.5 align-middle">
                        {coluna.celula(linha, ramo)}
                      </span>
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

      <RodapeDaGrid
        params={params}
        pagina={pagina}
        total={total}
        paginas={paginas}
        mudarParams={mudarParams}
        marcacao={
          selecao && marcadas.size > 0 ? (
            <div role="group" aria-label="Linhas marcadas" className="flex items-center gap-1">
              <span className="mr-1 font-medium tabular-nums text-texto">{marcadas.size === 1 ? "1 marcada" : `${marcadas.size} marcadas`}</span>
              <button type="button" className="inline-flex h-8 cursor-pointer items-center rounded-full px-3 hover:bg-realce hover:text-texto" onClick={limparMarcas}>
                Limpar marcação
              </button>
            </div>
          ) : undefined
        }
      />

      {menuDaLinha && <MenuDeAcoes x={menuDaLinha.x} y={menuDaLinha.y} itens={menuDaLinha.itens} aoFechar={fecharMenuDaLinha} rotulo="Ações da linha" centrarEmY={menuDaLinha.aoLado} />}
    </section>
  );
}
