import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/campos";
import { Dialogo } from "@/components/Dialogo";
import { IconeBusca, IconeColunas, IconeDireita, IconeEsquerda, IconeFiltro, IconeMais, IconeOlho, IconeSeta, IconeSetaCima } from "@/components/icones";
import { Carregando, EstadoErro, EstadoVazio } from "@/components/Estados";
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

/** Lance esta exceção em `carregar` quando já souber o que mostrar (por exemplo, a resposta HTTP classificada). */
export class ErroDeCarregamento extends Error {
  constructor(public readonly erro: ErroDeTela) {
    super(erro.titulo);
  }
}

interface Props<T> {
  /** Identifica a grid para guardar as visões salvas (ex.: "clientes"). */
  chave: string;
  titulo: string;
  colunas: ColunaGrid<T>[];
  carregar: (params: ParamsGrid, sinal: AbortSignal) => Promise<PaginaGrid<T>>;
  idDaLinha: (linha: T) => string;
  aoAbrir?: (linha: T) => void;
  mensagemVazia?: string;
  atrasoDaBuscaMs?: number;
  /** Filtros aplicados na primeira vez (por exemplo, só clientes ativos). O usuário pode mudar e salvar em uma visão. */
  filtrosIniciais?: Record<string, string>;
  /** Botão redondo de criar registro, na barra da grid (abre o cadastro; `dica` mostra o atalho). */
  novo?: { rotulo: string; aoClicar: () => void; dica?: string };
}

/**
 * Grid padrão: busca em tempo real, filtros por coluna, ordenação, paginação no servidor, colunas
 * configuráveis e visões salvas. O servidor decide o que devolver; aqui só cuidamos de pedir e exibir.
 */
export function DataGrid<T>({ chave, titulo, colunas, carregar, idDaLinha, aoAbrir, mensagemVazia = "Nada cadastrado ainda.", atrasoDaBuscaMs = 300, filtrosIniciais, novo }: Props<T>) {
  const [config, setConfig] = useState<ConfigGrid>(() => configInicial(colunas));
  const [params, setParams] = useState<ParamsGrid>(() => paramsIniciais({ filtros: filtrosIniciais }));
  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [pagina, setPagina] = useState<PaginaGrid<T> | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<ErroDeTela | null>(null);
  const [visoes, setVisoes] = useState<Visao[]>(() => lerVisoes(chave));
  const [menu, setMenu] = useState<"colunas" | "visoes" | null>(null);
  const [nomeDaVisao, setNomeDaVisao] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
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
      .current(params, controle.signal)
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
  }, [params, tentativa]);

  const visiveis = useMemo(() => colunasVisiveis(colunas, config), [colunas, config]);
  const total = pagina?.total ?? 0;
  const paginas = totalDePaginas(total, params.tamanho);

  const mudarParams = useCallback((novo: (p: ParamsGrid) => ParamsGrid) => setParams(novo), []);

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
    <section aria-label={titulo} className="flex h-full min-h-0 flex-col overflow-hidden">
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
            title={novo.dica ? `${novo.rotulo} (${novo.dica})` : novo.rotulo}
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
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90"
            aria-label="Visões"
            title="Visões salvas"
            onClick={() => setMenu("visoes")}
          >
            <IconeOlho width={18} height={18} />
          </button>
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center rounded-full text-texto hover:bg-realce active:scale-90"
            aria-label="Colunas"
            title="Colunas"
            onClick={() => setMenu("colunas")}
          >
            <IconeColunas width={18} height={18} />
          </button>
        </div>
      </div>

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
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{titulo}</caption>
            <thead className="sticky top-0 z-10 bg-fundo-suave text-left text-xs text-suave">
              <tr>
                {visiveis.map((coluna) => {
                  const posicao = params.ordenar.findIndex((o) => o.coluna === coluna.id);
                  const ordem = posicao >= 0 ? params.ordenar[posicao]!.direcao : null;
                  const comVarias = params.ordenar.length > 1;
                  return (
                    <th
                      key={coluna.id}
                      scope="col"
                      aria-sort={ordem === "asc" ? "ascending" : ordem === "desc" ? "descending" : coluna.ordenavel ? "none" : undefined}
                      className={cn("h-11 select-none px-3 font-semibold", coluna.alinharDireita && "text-right")}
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
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody ref={corpo}>
              {pagina?.itens.map((linha) => (
                <tr
                  key={idDaLinha(linha)}
                  tabIndex={aoAbrir ? 0 : undefined}
                  onDoubleClick={() => aoAbrir?.(linha)}
                  onKeyDown={(e) => aoTeclarNaLinha(e, linha)}
                  className="h-12 border-t border-borda hover:bg-realce focus-visible:bg-realce"
                >
                  {visiveis.map((coluna) => (
                    <td key={coluna.id} className={cn("px-3", coluna.alinharDireita && "text-right tabular-nums")}>
                      {coluna.celula(linha)}
                    </td>
                  ))}
                </tr>
              ))}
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

      <Dialogo aberto={menu === "colunas"} aoFechar={() => setMenu(null)} titulo="Colunas">
        <ul className="flex flex-col gap-1">
          {ordemTodas.map((id, indice) => {
            const coluna = colunas.find((c) => c.id === id)!;
            return (
              <li key={id} className="flex items-center gap-2">
                <label className="flex flex-1 items-center gap-2 text-sm">
                  <input type="checkbox" checked={!config.ocultas.includes(id)} onChange={() => setConfig((c) => ({ ...c, ocultas: alternarColuna(c.ocultas, id, ordemTodas) }))} />
                  {coluna.titulo}
                </label>
                <Button variante="fantasma" tamanho="pequeno" aria-label={`Mover ${coluna.titulo} para cima`} motivoDesabilitado={indice === 0 ? "Já é a primeira coluna." : undefined} onClick={() => setConfig((c) => ({ ...c, ordemColunas: moverColuna(ordemTodas, id, -1) }))}>
                  ↑
                </Button>
                <Button variante="fantasma" tamanho="pequeno" aria-label={`Mover ${coluna.titulo} para baixo`} motivoDesabilitado={indice === ordemTodas.length - 1 ? "Já é a última coluna." : undefined} onClick={() => setConfig((c) => ({ ...c, ordemColunas: moverColuna(ordemTodas, id, 1) }))}>
                  ↓
                </Button>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 flex justify-end">
          <Button onClick={() => setMenu(null)}>Concluir</Button>
        </div>
      </Dialogo>

      <Dialogo aberto={menu === "visoes"} aoFechar={() => setMenu(null)} titulo="Visões salvas">
        {visoes.length === 0 ? (
          <p className="text-sm text-suave">Nenhuma visão salva. Ajuste colunas, filtros e ordem e salve abaixo.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {visoes.map((visao) => (
              <li key={visao.nome} className="flex items-center gap-2">
                <Button variante="contorno" className="flex-1 justify-start" onClick={() => aplicarVisao(visao)}>
                  {visao.nome}
                </Button>
                <Button
                  variante="fantasma"
                  tamanho="pequeno"
                  aria-label={`Excluir a visão ${visao.nome}`}
                  onClick={() => {
                    const restantes = removerVisao(visoes, visao.nome);
                    setVisoes(restantes);
                    gravarVisoes(chave, restantes);
                  }}
                >
                  Excluir
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            salvarVisaoAtual();
          }}
        >
          <Input aria-label="Nome da visão" placeholder="Nome da nova visão" value={nomeDaVisao} onChange={(e) => setNomeDaVisao(e.target.value)} />
          <Button type="submit" motivoDesabilitado={nomeDaVisao.trim() ? undefined : "Dê um nome à visão."}>
            Salvar
          </Button>
        </form>
        <div className="mt-6 flex justify-end">
          <Button variante="contorno" onClick={() => setMenu(null)}>
            Fechar
          </Button>
        </div>
      </Dialogo>
    </section>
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
