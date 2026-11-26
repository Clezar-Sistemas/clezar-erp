import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { IconeBusca } from "@/shared/ui/icones";
import { IconeDoItemDeModulo, IconeDoModulo } from "@/app/iconesDeModulo";
import { entradasDeBusca, pesquisar, type EntradaDeBusca } from "@/app/busca";
import type { Modulo } from "@/app/modulos";
import { cn } from "@/shared/lib/utils";

interface Props {
  aberta: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
  modulos: Modulo[];
  aoEscolher: (entrada: EntradaDeBusca) => void;
}

/** Igual ao `duration-300` da largura da pílula. */
const DURACAO_DA_PILULA_MS = 300;
const LARGURA_MINIMA_PX = 320;

/**
 * Junta os resultados por módulo, na ordem em que cada módulo aparece primeiro: o módulo vem antes das telas dele, e as telas ficam
 * recuadas embaixo ("Nova venda" dentro de "Vendas"). As setas seguem essa mesma ordem.
 */
function agruparPorModulo(lista: EntradaDeBusca[]): EntradaDeBusca[] {
  const grupos = new Map<string, EntradaDeBusca[]>();
  for (const entrada of lista) grupos.set(entrada.moduloId, [...(grupos.get(entrada.moduloId) ?? []), entrada]);
  return [...grupos.values()].flatMap((g) => [...g.filter((e) => e.ehModulo), ...g.filter((e) => !e.ehModulo)]);
}

/**
 * Pesquisa de qualquer módulo ou tela do sistema, no menu do topo, logo depois dos módulos. Fechada é só a lupa; aberta
 * (clique ou Ctrl/⌘+K) vira uma pílula que cresce para a esquerda, sobre os módulos, com a lista logo abaixo, sem escurecer nada. Setas escolhem, Enter abre,
 * Esc ou clique fora fecham.
 */
export function BuscaGlobal({ aberta, aoAbrir, aoFechar, modulos, aoEscolher }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState("");
  const [ativo, setAtivo] = useState(0);
  // A caixa de fora (área sem arrasto da barra de título) muda de largura de uma vez, só ao abrir e depois de fechar; quem anima
  // a largura é a pílula de dentro. No Electron, animar a largura de algo dentro de uma área de arrasto (-webkit-app-region)
  // faz o app recalcular essas áreas a cada quadro, e era isso que travava.
  const [larga, setLarga] = useState(aberta);
  useEffect(() => {
    // Tudo o que pesa (largura da caixa, texto digitado e, com ele, a lista) acontece de uma vez só, depois que a animação de
    // fechar acabou: fazer isso no meio dela, ou em dois momentos, aparecia como trava.
    const fim = setTimeout(
      () => {
        setLarga(aberta);
        if (!aberta) setConsulta("");
      },
      aberta ? 0 : DURACAO_DA_PILULA_MS + 40,
    );
    return () => clearTimeout(fim);
  }, [aberta]);
  // Largura da pílula aberta: da lupa até o começo do menu (o grupo em que ela está), medida ao abrir, para a busca ficar no lugar
  // dos módulos; nunca menor que o mínimo legível. Sem medida (testes), um tamanho fixo.
  const [larguraAberta, setLarguraAberta] = useState<number | null>(null);
  useEffect(() => {
    if (!aberta) return;
    const grupo = raiz.current?.parentElement?.getBoundingClientRect().width;
    setLarguraAberta(grupo ? Math.max(LARGURA_MINIMA_PX, grupo) : null);
  }, [aberta]);
  const idLista = useId();
  const entradas = useMemo(() => entradasDeBusca(modulos), [modulos]);
  const resultados = useMemo(() => agruparPorModulo(pesquisar(entradas, consulta, 20)), [entradas, consulta]);
  const escolhiveis = resultados.filter((r) => r.disponivel);
  const ativa = escolhiveis[ativo];
  // O topo se atualiza por outros motivos enquanto a busca está aberta: o efeito de abertura não pode reiniciar (e apagar o texto).
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  // Como no sono-leve: o campo e a lista ficam sempre montados e a animação é só de opacidade/escala. Montar e desmontar a lista
  // (até 20 resultados, com ícones) no começo da animação era o que travava a abertura. O foco espera a pílula sair do lugar, e o
  // texto só é limpo depois que a lista terminou de sumir (senão ela mudaria de conteúdo durante a saída).
  useEffect(() => {
    // Fechada, o campo não pode ficar com o foco (ele só fica transparente, sem sair da tela).
    if (!aberta) {
      campo.current?.blur();
      return;
    }
    setAtivo(0);
    const foco = setTimeout(() => campo.current?.focus(), 60);
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) fechar.current();
    };
    document.addEventListener("mousedown", fora);
    return () => {
      clearTimeout(foco);
      document.removeEventListener("mousedown", fora);
    };
  }, [aberta]);

  useEffect(() => setAtivo(0), [consulta]);

  function escolher(entrada: EntradaDeBusca | undefined) {
    if (!entrada || !entrada.disponivel) return;
    aoFechar();
    aoEscolher(entrada);
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      aoFechar();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (escolhiveis.length > 0) setAtivo((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + escolhiveis.length) % escolhiveis.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      escolher(ativa);
    }
  }

  // O item ativo acompanha as setas mesmo quando a lista rola.
  useEffect(() => {
    if (aberta && ativa) document.getElementById(idOpcao(ativa.rota))?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativa, aberta]);

  const idOpcao = (rota: string) => `${idLista}-${rota.replace(/[^a-z0-9]/gi, "-")}`;

  return (
    // As margens deixam a lupa com a mesma largura de um módulo: o menu fica com espaços iguais e o meio dele cai entre dois ícones.
    <div ref={raiz} className="nao-arrastavel relative z-50 mx-[3px] size-9 shrink-0 xl:mx-[11px]">
      {/* Fechada: só a lupa, na fila de botões da direita. */}
      <button
        type="button"
        className="inline-flex size-9 items-center justify-center rounded-full text-suave hover:bg-realce hover:text-texto"
        aria-label="Pesquisar módulos e operações"
        aria-expanded={aberta}
        title="Pesquisar (Ctrl/⌘+K)"
        onClick={() => (aberta ? campo.current?.focus() : aoAbrir())}
      >
        <IconeBusca width={20} height={20} />
      </button>

      {/* Aberta: a pílula nasce em cima da lupa e cresce para a esquerda, por cima dos módulos e da tela; quem anima a largura (300 ms,
          ease-out, nos dois sentidos) leva junto a lista. */}
      <div className={cn("absolute right-0 top-0", aberta ? "visible" : "invisible transition-[visibility] delay-300")}>
        <div
          style={aberta && larguraAberta != null ? { width: larguraAberta } : undefined}
          className={cn("relative transition-[width] duration-300 ease-out", aberta ? (larguraAberta == null ? "w-[min(34rem,calc(100vw-2rem))]" : "") : "w-9")}
        >
          <div className={cn("flex h-9 items-center overflow-hidden rounded-full border transition-colors duration-300", aberta ? "border-borda bg-cartao shadow-sm" : "border-transparent")}>
            <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center text-suave">
              <IconeBusca width={20} height={20} />
            </span>
            <input
              ref={campo}
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
              onKeyDown={aoTeclar}
              role="combobox"
              aria-label="Pesquisar menus"
              aria-expanded={aberta}
              aria-controls={idLista}
              aria-activedescendant={ativa ? idOpcao(ativa.rota) : undefined}
              aria-autocomplete="list"
              aria-hidden={aberta ? undefined : true}
              tabIndex={aberta ? 0 : -1}
              placeholder="Pesquisar menus..."
              className={cn(
                "min-w-0 flex-1 bg-transparent pr-4 text-sm outline-none transition-opacity duration-200 placeholder:text-suave",
                aberta ? "opacity-100 delay-100" : "pointer-events-none opacity-0",
              )}
            />
          </div>

          <ul
            id={idLista}
            role="listbox"
            aria-label="Resultados"
            aria-hidden={aberta ? undefined : true}
            className={cn(
              "absolute inset-x-0 top-full mt-2 max-h-[60vh] origin-top overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-2xl border border-borda bg-cartao p-1.5 shadow-lg transition-[opacity,transform,visibility] duration-200",
              aberta ? "visible scale-100 opacity-100 delay-150" : "invisible scale-95 opacity-0",
              // Fechada de vez, a lista fica fora do layout e da pintura: a caixa encolher não refaz o texto das 20 linhas.
              !larga && !aberta && "[content-visibility:hidden]",
            )}
          >
            {resultados.length === 0 && <li className="px-3 py-6 text-center text-sm text-suave">Nada encontrado para “{consulta.trim()}”.</li>}
            {resultados.map((r, i) => {
              const selecionada = r === ativa;
              // Telas de um módulo cujo próprio item não está nos resultados ganham o nome do módulo como título do grupo.
              const tituloDoGrupo = !r.ehModulo && resultados[i - 1]?.moduloId !== r.moduloId ? modulos.find((m) => m.id === r.moduloId)?.rotulo : undefined;
              return (
                <Fragment key={r.rota}>
                  {tituloDoGrupo && (
                    <li role="presentation" aria-hidden="true" className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-suave">
                      {tituloDoGrupo}
                    </li>
                  )}
                  <li
                    id={idOpcao(r.rota)}
                    role="option"
                    aria-selected={selecionada}
                    aria-disabled={!r.disponivel}
                    data-modulo={r.moduloId}
                    onMouseEnter={() => r.disponivel && setAtivo(escolhiveis.indexOf(r))}
                    onClick={() => escolher(r)}
                    className={cn(
                      "flex min-h-9 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm",
                      !r.ehModulo && "ml-5",
                      selecionada && "bg-realce",
                      !r.disponivel && "cursor-not-allowed opacity-50",
                    )}
                  >
                    {/* Cada resultado leva o ícone na cor do módulo a que pertence. */}
                    <span aria-hidden="true" className="inline-flex shrink-0 text-tinta [&_svg]:size-5">
                      {r.ehModulo ? <IconeDoModulo id={r.moduloId} /> : <IconeDoItemDeModulo icone={r.icone} />}
                    </span>
                    <span className="font-medium">{r.titulo}</span>
                    {!r.disponivel && <span className="ml-auto truncate pl-3 text-xs text-suave">em breve</span>}
                  </li>
                </Fragment>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
