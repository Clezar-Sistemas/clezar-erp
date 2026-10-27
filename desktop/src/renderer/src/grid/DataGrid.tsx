import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/campos";
import { Dialogo } from "@/components/Dialogo";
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
  removerVisao,
  salvarVisao,
  temFiltroAtivo,
  totalDePaginas,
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
}

/**
 * Grid padrão: busca em tempo real, filtros por coluna, ordenação, paginação no servidor, colunas
 * configuráveis e visões salvas. O servidor decide o que devolver; aqui só cuidamos de pedir e exibir.
 */
export function DataGrid<T>({ chave, titulo, colunas, carregar, idDaLinha, aoAbrir, mensagemVazia = "Nada cadastrado ainda.", atrasoDaBuscaMs = 300, filtrosIniciais }: Props<T>) {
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
    <section aria-label={titulo} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-60 flex-1 flex-col gap-1">
          <label htmlFor={idBusca} className="text-sm font-medium">
            Buscar
          </label>
          <Input id={idBusca} type="search" value={buscaDigitada} placeholder="Digite para buscar" onChange={(e) => setBuscaDigitada(e.target.value)} />
        </div>
        {filtraveis.map((coluna) => (
          <FiltroDaColuna key={coluna.id} coluna={coluna} valor={params.filtros[coluna.id] ?? ""} aoMudar={(v) => mudarParams((p) => definirFiltro(p, coluna.id, v))} />
        ))}
        {temFiltroAtivo(params, filtrosIniciais) && (
          <Button
            variante="fantasma"
            onClick={() => {
              setBuscaDigitada("");
              mudarParams((p) => limparFiltros(p, filtrosIniciais));
            }}
          >
            Limpar filtros
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          <Button variante="contorno" onClick={() => setMenu("visoes")}>
            Visões
          </Button>
          <Button variante="contorno" onClick={() => setMenu("colunas")}>
            Colunas
          </Button>
        </div>
      </div>

      <div className={cn("overflow-x-auto rounded-padrao border border-borda bg-cartao", carregando && pagina && "opacity-60")} aria-busy={carregando}>
        {erro ? (
          <EstadoErro erro={erro} aoTentarNovamente={() => setTentativa((t) => t + 1)} />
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
            <thead className="bg-fundo-suave text-left">
              <tr>
                {visiveis.map((coluna) => {
                  const ordem = params.ordenar?.coluna === coluna.id ? params.ordenar.direcao : null;
                  return (
                    <th
                      key={coluna.id}
                      scope="col"
                      aria-sort={ordem === "asc" ? "ascending" : ordem === "desc" ? "descending" : coluna.ordenavel ? "none" : undefined}
                      className={cn("px-3 py-2 font-medium", coluna.alinharDireita && "text-right")}
                    >
                      {coluna.ordenavel ? (
                        <button type="button" className="inline-flex items-center gap-1 rounded-padrao hover:bg-realce" onClick={() => mudarParams((p) => alternarOrdenacao(p, coluna.id))}>
                          {coluna.titulo}
                          <span aria-hidden="true">{ordem === "asc" ? "▲" : ordem === "desc" ? "▼" : "↕"}</span>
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
                  className="border-t border-borda hover:bg-realce focus-visible:bg-realce"
                >
                  {visiveis.map((coluna) => (
                    <td key={coluna.id} className={cn("px-3 py-2", coluna.alinharDireita && "text-right tabular-nums")}>
                      {coluna.celula(linha)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-suave">
        <span aria-live="polite">
          {pagina ? `${total} ${total === 1 ? "registro" : "registros"} · página ${Math.min(params.pagina, paginas)} de ${paginas}` : ""}
        </span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1">
            Por página
            <select
              className="rounded-padrao border border-borda-forte bg-cartao px-1 py-0.5 text-texto"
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
          <Button
            variante="contorno"
            tamanho="pequeno"
            dica="fim"
            motivoDesabilitado={params.pagina <= 1 ? "Você já está na primeira página." : undefined}
            onClick={() => mudarParams((p) => irParaPagina(p, p.pagina - 1, total))}
          >
            Anterior
          </Button>
          <Button
            variante="contorno"
            tamanho="pequeno"
            dica="fim"
            motivoDesabilitado={params.pagina >= paginas ? "Você já está na última página." : undefined}
            onClick={() => mudarParams((p) => irParaPagina(p, p.pagina + 1, total))}
          >
            Próxima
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
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {coluna.titulo}
      </label>
      {coluna.filtro.tipo === "selecao" ? (
        <select id={id} className="h-10 rounded-padrao border border-borda-forte bg-cartao px-2 text-sm text-texto" value={valor} onChange={(e) => aoMudar(e.target.value)}>
          <option value="">Todos</option>
          {coluna.filtro.opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      ) : (
        <Input id={id} value={digitado} onChange={(e) => setDigitado(e.target.value)} className="w-40" />
      )}
    </div>
  );
}
